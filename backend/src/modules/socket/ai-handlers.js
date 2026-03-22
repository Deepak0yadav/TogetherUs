const aiHistoryByRoom = new Map();
const aiRoomLastPromptAt = new Map();
const MAX_ROOM_MESSAGES = 100;
const MAX_PROMPT_LENGTH = 2000;
const CONTEXT_MESSAGES = 14;
const ROOM_PROMPT_COOLDOWN_MS = Number(process.env.AI_ROOM_COOLDOWN_MS || 1200);
const RETRY_ATTEMPTS = Number(process.env.AI_RETRY_ATTEMPTS || 2);
const RETRY_BASE_DELAY_MS = Number(process.env.AI_RETRY_BASE_DELAY_MS || 1200);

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

function waitFor(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetry(error) {
  const status = Number(error?.status || 0);
  return status === 429 || status === 408 || status === 502 || status === 503 || status === 504;
}

function shouldTryNextModel(error) {
  const status = Number(error?.status || 0);
  if (status === 404) return true;
  const msg = String(error?.message || '').toLowerCase();
  return msg.includes('not found') || msg.includes('unavailable');
}

function getFallbackModels(provider, primaryModel) {
  const generic = (process.env.AI_FALLBACK_MODELS || '')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  const providerSpecific = (
    provider === 'gemini'
      ? process.env.GEMINI_FALLBACK_MODELS
      : provider === 'openrouter'
        ? process.env.OPENROUTER_FALLBACK_MODELS
        : process.env.OPENAI_FALLBACK_MODELS
  ) || '';

  const specific = providerSpecific
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);

  return [primaryModel, ...specific, ...generic].filter((model, idx, arr) => model && arr.indexOf(model) === idx);
}

async function streamOpenAIChat({ model, apiKey, messages, onDelta }) {
  const provider = (process.env.AI_PROVIDER || (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'openai')).toLowerCase();
  const baseUrl =
    process.env.AI_BASE_URL ||
    (provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : 'https://api.openai.com/v1');

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };

  if (provider === 'openrouter') {
    const referer = process.env.OPENROUTER_REFERER || process.env.FRONTEND_URL;
    const title = process.env.OPENROUTER_TITLE || 'TogetherUs Study AI';
    if (referer) headers['HTTP-Referer'] = referer;
    headers['X-Title'] = title;
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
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

function mapMessagesToGemini(messages = []) {
  const systemMessages = [];
  const contents = [];

  for (const msg of messages) {
    if (!msg?.content) continue;
    if (msg.role === 'system') {
      systemMessages.push(msg.content);
      continue;
    }

    const role = msg.role === 'assistant' ? 'model' : 'user';
    contents.push({
      role,
      parts: [{ text: String(msg.content) }],
    });
  }

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Hello' }] });
  }

  return {
    systemInstruction: systemMessages.length
      ? { parts: [{ text: systemMessages.join('\n\n') }] }
      : undefined,
    contents,
  };
}

function extractGeminiText(responseJson) {
  const parts = responseJson?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .trim();
}

async function streamGeminiChat({ model, apiKey, messages, onDelta }) {
  const geminiBase = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';
  const { contents, systemInstruction } = mapMessagesToGemini(messages);

  const response = await fetch(`${geminiBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      systemInstruction,
      contents,
      generationConfig: {
        temperature: 0.7,
      },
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

    const upstreamCode = parsed?.error?.status || parsed?.error?.code || null;
    const upstreamMessage = parsed?.error?.message || errorText || 'Unknown Gemini API error.';
    const err = new Error(upstreamMessage.slice(0, 500));
    err.status = response.status;
    err.upstreamCode = upstreamCode;
    throw err;
  }

  const json = await response.json();
  const finalText = extractGeminiText(json);
  if (finalText) onDelta(finalText);
  return finalText;
}

async function streamProviderChat({ provider, model, apiKey, messages, onDelta }) {
  if (provider === 'gemini') {
    return streamGeminiChat({ model, apiKey, messages, onDelta });
  }
  return streamOpenAIChat({ model, apiKey, messages, onDelta });
}

async function streamProviderChatWithRecovery({ provider, model, apiKey, messages, onDelta }) {
  const modelCandidates = getFallbackModels(provider, model);
  let lastError = null;

  for (const candidateModel of modelCandidates) {
    for (let attempt = 0; attempt <= RETRY_ATTEMPTS; attempt++) {
      try {
        return await streamProviderChat({
          provider,
          model: candidateModel,
          apiKey,
          messages,
          onDelta,
        });
      } catch (error) {
        lastError = error;

        const canRetry = shouldRetry(error) && attempt < RETRY_ATTEMPTS;
        if (canRetry) {
          const waitMs = RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
          await waitFor(waitMs);
          continue;
        }

        const tryNextModel = shouldTryNextModel(error);
        if (tryNextModel) {
          break;
        }

        throw error;
      }
    }
  }

  throw lastError || new Error('AI provider request failed.');
}

export function registerAiHandlers(io, socket) {
  const provider = (process.env.AI_PROVIDER || (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'openai')).toLowerCase();
  const model =
    provider === 'gemini'
      ? (process.env.GEMINI_MODEL || 'gemini-1.5-flash')
      : (process.env.OPENROUTER_MODEL || process.env.OPENAI_MODEL || 'openai/gpt-4o-mini');

  function toClientErrorMessage(error) {
    const status = error?.status;
    const code = error?.upstreamCode;

    if (status === 429 && (code === 'insufficient_quota' || code === 'billing_hard_limit_reached')) {
      return 'AI provider quota exceeded. Please add billing/credits to your account.';
    }

    if (status === 401) {
      return 'AI API key is invalid or expired. Please update GEMINI_API_KEY / OPENROUTER_API_KEY / OPENAI_API_KEY.';
    }

    if (status === 403) {
      return 'AI provider access denied for this project or model.';
    }

    if (status === 404) {
      return `AI model not found or unavailable (${model}).`;
    }

    if (status === 429) {
      return 'AI provider rate limit reached. Please retry after a short wait.';
    }

    if (status >= 500) {
      return 'AI provider service is temporarily unavailable. Please try again shortly.';
    }

    return `AI request failed: ${error?.message || 'Unknown error.'}`;
  }

  socket.on('ai:open', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('ai:open');
  });

  socket.on('ai:close', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('ai:close');
  });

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

    const nowMs = Date.now();
    const lastPromptAt = aiRoomLastPromptAt.get(roomId) || 0;
    const deltaMs = nowMs - lastPromptAt;
    if (deltaMs < ROOM_PROMPT_COOLDOWN_MS) {
      const waitLeft = Math.ceil((ROOM_PROMPT_COOLDOWN_MS - deltaMs) / 1000);
      return cb?.({ error: `Please wait ${waitLeft}s before sending another AI prompt.` });
    }
    aiRoomLastPromptAt.set(roomId, nowMs);

    const apiKey =
      provider === 'gemini'
        ? process.env.GEMINI_API_KEY
        : (process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY);
    if (!apiKey) {
      if (provider === 'gemini') {
        return cb?.({ error: 'GEMINI_API_KEY is not configured on the backend.' });
      }
      return cb?.({ error: 'OPENROUTER_API_KEY (or OPENAI_API_KEY) is not configured on the backend.' });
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

      const finalText = await streamProviderChatWithRecovery({
        provider,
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
