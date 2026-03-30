import { authenticateTokenValue } from './auth-middleware.js';

export async function socketAuth(socket, next) {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) {
    console.warn('[socket-auth] missing token', {
      socketId: socket.id,
      hasAuthToken: Boolean(socket.handshake.auth?.token),
      hasQueryToken: Boolean(socket.handshake.query?.token),
    });
    return next(new Error('Authentication required'));
  }
  try {
    const user = await authenticateTokenValue(token);
    if (!user) {
      console.warn('[socket-auth] user not found', { socketId: socket.id });
      return next(new Error('User not found'));
    }
    socket.user = user;
    socket.data.userId = user.id;
    socket.data.email = user.email;
    socket.data.name = user.name;
    console.log('[socket-auth] authenticated', { socketId: socket.id, userId: user.id, email: user.email });
    next();
  } catch (error) {
    console.warn('[socket-auth] invalid token', { socketId: socket.id, message: error?.message });
    next(new Error('Invalid token'));
  }
}
