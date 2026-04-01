import { authenticateTokenValue } from './auth-middleware.js';

export async function socketAuth(socket, next) {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  if (!token) {
    return next(new Error('Authentication required'));
  }
  try {
    const user = await authenticateTokenValue(token);
    if (!user) {
      return next(new Error('User not found'));
    }
    socket.user = user;
    socket.data.userId = user.id;
    socket.data.email = user.email;
    socket.data.name = user.name;
    next();
  } catch (error) {
    next(new Error('Invalid token'));
  }
}
