const chatHistory = new Map();
const MAX_HISTORY = 100;
const MAX_TEXT_LENGTH = 500;
const MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
const MAX_ATTACHMENT_NAME_LENGTH = 120;
const MAX_MEDIA_URL_LENGTH = 2048;
const ALLOWED_MIME_PREFIXES = ['image/', 'video/', 'audio/'];
const ALLOWED_MEDIA_KINDS = new Set(['gif', 'sticker']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function normalizeText(value) {
  return typeof value === 'string' ? value.trim().slice(0, MAX_TEXT_LENGTH) : '';
}

function inferAttachmentKind(mimeType = '') {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'file';
}

function normalizeAttachment(attachment) {
  if (!attachment || typeof attachment !== 'object') return null;

  const name = typeof attachment.name === 'string'
    ? attachment.name.trim().slice(0, MAX_ATTACHMENT_NAME_LENGTH)
    : '';
  const mimeType = typeof attachment.mimeType === 'string' ? attachment.mimeType.trim().toLowerCase() : '';
  const size = Number.isFinite(attachment.size) ? Math.floor(attachment.size) : 0;
  const dataUrl = typeof attachment.dataUrl === 'string' ? attachment.dataUrl.trim() : '';

  const allowedMime =
    ALLOWED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix)) ||
    ALLOWED_MIME_TYPES.has(mimeType);

  if (!name || !mimeType || !allowedMime || !dataUrl || size <= 0 || size > MAX_ATTACHMENT_BYTES) {
    return null;
  }

  if (!dataUrl.startsWith(`data:${mimeType};base64,`)) {
    return null;
  }

  return {
    name,
    mimeType,
    size,
    dataUrl,
    kind: inferAttachmentKind(mimeType),
  };
}

function normalizeMedia(media) {
  if (!media || typeof media !== 'object') return null;

  const kind = typeof media.kind === 'string' ? media.kind.trim().toLowerCase() : '';
  const url = typeof media.url === 'string' ? media.url.trim().slice(0, MAX_MEDIA_URL_LENGTH) : '';

  if (!ALLOWED_MEDIA_KINDS.has(kind)) return null;
  if (!url || !/^https:\/\//.test(url)) return null;

  return { kind, url };
}

export function registerChatHandlers(io, socket) {
  socket.on('chat:message', (payload = {}, cb) => {
    if (!socket.roomId) {
      console.warn('[chat] message dropped: user not in room', {
        socketId: socket.id,
        userId: socket.user?.id,
      });
      cb?.({ ok: false, error: 'Not in room' });
      return;
    }

    const text = normalizeText(payload.text);
    const attachment = normalizeAttachment(payload.attachment);
    const media = normalizeMedia(payload.media);
    if (!text && !attachment && !media) {
      console.warn('[chat] message dropped: empty payload', {
        socketId: socket.id,
        userId: socket.user?.id,
        roomId: socket.roomId,
      });
      cb?.({ ok: false, error: 'Message is empty or invalid' });
      return;
    }

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: socket.user.id,
      userName: socket.user.name || socket.user.email?.split('@')[0] || 'Anon',
      text,
      attachment,
      media,
      ts: Date.now(),
    };

    if (!chatHistory.has(socket.roomId)) chatHistory.set(socket.roomId, []);
    const history = chatHistory.get(socket.roomId);
    history.push(msg);
    if (history.length > MAX_HISTORY) history.shift();

    console.log('[chat] message sent', {
      socketId: socket.id,
      roomId: socket.roomId,
      userId: socket.user.id,
      messageId: msg.id,
      hasText: Boolean(text),
      hasAttachment: Boolean(attachment),
      hasMedia: Boolean(media),
    });

    io.to(socket.roomId).emit('chat:message', msg);
    cb?.({ ok: true, id: msg.id });
  });

  socket.on('chat:history', (_, cb) => {
    if (typeof cb !== 'function') return;
    const history = chatHistory.get(socket.roomId) || [];
    cb(history.slice(-50));
  });

  socket.on('chat:reaction', ({ emoji }) => {
    if (!socket.roomId || !emoji) return;
    io.to(socket.roomId).emit('chat:reaction', {
      userId: socket.user.id,
      emoji: emoji.slice(0, 4),
    });
  });

  // Screen share signaling relay
  socket.on('screen:offer', ({ offer }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:offer', { offer, from: socket.user.id });
  });
  socket.on('screen:answer', ({ answer }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:answer', { answer, from: socket.user.id });
  });
  socket.on('screen:ice', ({ candidate }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:ice', { candidate, from: socket.user.id });
  });
  socket.on('screen:stop', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('screen:stop', { from: socket.user.id });
  });
}
