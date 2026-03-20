const aiHistoryByRoom = new Map();
const MAX_ROOM_MESSAGES = 100;
const MAX_PROMPT_LENGTH = 2000;
const CONTEXT_MESSAGES = 14;

function getRoomHistory(roomId) {
  if (!aiHistoryByRoom.has(roomId)) {
    aiHistoryByRoom.set(roomId, []);
  }
  return aiHistoryByRoom.get(roomId);
}

function appendRoomMessage(roomId, message) {
  const history = getRoomHistory(roomId);
  history.push(message);
  if (history.length > MAX_ROOM_MESSAGES) {
    history.shift();
  }
}

function buildUserName(user = {}) {
  return user.name || user.email?.split('@')[0] || 'User';
}

function normalizePrompt(text) {
  if (typeof text !== 'string') return '';
  return text.trim().slice(0, MAX_PROMPT_LENGTH);
}

async function streamOpenAIChat({ model, apiKey, messages, onDelta }) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    let parsed;
    try {
      parsed = JSON.parse(errorText);
    } catch {
      parsed = null;
    }

    const upstreamCode = parsed?.error?.code || parsed?.error?.type || null;
    const upstreamMessage = parsed?.error?.message || errorText || 'Unknown OpenAI API error.';
    const err = new Error(upstreamMessage.slice(0, 500));
    err.status = response.status;
    err.upstreamCode = upstreamCode;
    throw err;
  }

  if (!response.body) {
    throw new Error('OpenAI response stream is not available.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;

      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;

      let json;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }

      const delta = json?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta.length > 0) {
        fullText += delta;
        onDelta(delta);
      }
    }
  }

  return fullText.trim();
}

export function registerAiHandlers(io, socket) {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  function toClientErrorMessage(error) {
    const status = error?.status;
    const code = error?.upstreamCode;

    if (status === 429 && (code === 'insufficient_quota' || code === 'billing_hard_limit_reached')) {
      return 'OpenAI quota exceeded. Please add billing/credits to your OpenAI account.';
    }

    if (status === 401) {
      return 'OpenAI API key is invalid or expired. Please update OPENAI_API_KEY.';
    }

    if (status === 403) {
      return 'OpenAI access denied for this project or model.';
    }

    if (status === 404) {
      return `OpenAI model not found or unavailable (${model}).`;
    }

    if (status === 429) {
      return 'OpenAI rate limit reached. Please retry after a short wait.';
    }

    if (status >= 500) {
      return 'OpenAI service is temporarily unavailable. Please try again shortly.';
    }

    return `ChatGPT request failed: ${error?.message || 'Unknown error.'}`;
  }

  socket.on('ai:history', (payload = {}, cb) => {
    payload = payload || {};
    const roomId = payload.roomId || socket.roomId;
    if (!roomId || socket.roomId !== roomId) {
      return cb?.({ error: 'Not in room' });
    }

    const history = getRoomHistory(roomId)
      .filter((item) => item.type === 'user' || item.type === 'assistant')
      .slice(-50);

    cb?.({ ok: true, messages: history });
  });

  socket.on('ai:prompt', async (payload = {}, cb) => {
    payload = payload || {};
    const roomId = payload.roomId || socket.roomId;
    if (!roomId || socket.roomId !== roomId) {
      return cb?.({ error: 'Not in room' });
    }

    const prompt = normalizePrompt(payload.text);
    if (!prompt) {
      return cb?.({ error: 'Prompt is required.' });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return cb?.({ error: 'OPENAI_API_KEY is not configured on the backend.' });
    }

    const userMessageId = `ai-user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const assistantMessageId = `ai-assistant-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();

    const userMessage = {
      id: userMessageId,
      type: 'user',
      userId: socket.user.id,
      userName: buildUserName(socket.user),
      text: prompt,
      ts: now,
    };

    appendRoomMessage(roomId, userMessage);
    io.to(roomId).emit('ai:user-message', userMessage);
    io.to(roomId).emit('ai:assistant-start', {
      id: assistantMessageId,
      replyToId: userMessageId,
      ts: Date.now(),
    });

    cb?.({ ok: true, userMessageId, assistantMessageId });

    try {
      const roomHistory = getRoomHistory(roomId)
        .filter((item) => item.type === 'user' || item.type === 'assistant')
        .slice(-CONTEXT_MESSAGES)
        .map((item) => ({ role: item.type, content: item.text }));

      const promptMessages = [
        {
          role: 'system',
          content: 'You are ChatGPT helping two users collaborate in a virtual room. Keep responses concise, practical, and friendly.',
        },
        ...roomHistory,
      ];

      const finalText = await streamOpenAIChat({
        model,
        apiKey,
        messages: promptMessages,
        onDelta: (delta) => {
          io.to(roomId).emit('ai:assistant-chunk', {
            id: assistantMessageId,
            delta,
          });
        },
      });

      const assistantText = finalText || 'I could not generate a response this time.';
      const assistantMessage = {
        id: assistantMessageId,
        type: 'assistant',
        text: assistantText,
        ts: Date.now(),
      };

      appendRoomMessage(roomId, assistantMessage);
      io.to(roomId).emit('ai:assistant-done', assistantMessage);
    } catch (error) {
      console.error('[ai:prompt] failed', {
        roomId,
        userId: socket.user?.id,
        status: error?.status,
        upstreamCode: error?.upstreamCode,
        message: error.message,
      });

      io.to(roomId).emit('ai:error', {
        replyToId: userMessageId,
        message: toClientErrorMessage(error),
      });
    }
  });
}
