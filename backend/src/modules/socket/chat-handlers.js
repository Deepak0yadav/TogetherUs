const chatHistory = new Map();
const MAX_HISTORY = 100;

export function registerChatHandlers(io, socket) {
  socket.on('chat:message', (payload) => {
    if (!socket.roomId) return;

    const type = payload?.type || 'text';
    const text = payload?.text?.trim()?.slice(0, 500) || '';

    // Validate based on type
    if (type === 'text' && !text) return;
    if (type === 'gif' && !payload?.url) return;
    if (type === 'file' && !payload?.dataUrl) return;

    // Cap encoded data URL at ~3MB
    if (type === 'file' && payload.dataUrl?.length > 3 * 1024 * 1024) return;

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: socket.user.id,
      userName: socket.user.name || socket.user.email?.split('@')[0] || 'Anon',
      type,
      text: text || (type === 'gif' ? '[GIF]' : `[File: ${payload.fileName || 'attachment'}]`),
      ts: Date.now(),
    };

    // Attach media fields
    if (type === 'gif') {
      msg.url = payload.url.slice(0, 2048);
    }
    if (type === 'file') {
      msg.fileName = (payload.fileName || 'file').slice(0, 255);
      msg.fileType = (payload.fileType || '').slice(0, 100);
      msg.dataUrl = payload.dataUrl;
    }

    if (!chatHistory.has(socket.roomId)) chatHistory.set(socket.roomId, []);
    const history = chatHistory.get(socket.roomId);
    history.push(msg);
    if (history.length > MAX_HISTORY) history.shift();

    io.to(socket.roomId).emit('chat:message', msg);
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
