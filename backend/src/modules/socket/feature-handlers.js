// Relay feature open/close events between room partners
export function registerFeatureHandlers(_io, socket) {
  socket.on('feature:open', (payload) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('feature:open', payload || {});
  });

  socket.on('feature:close', (payload) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('feature:close', payload || {});
  });
}
