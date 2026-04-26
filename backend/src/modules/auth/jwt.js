import pkg from 'jsonwebtoken';
const { sign } = pkg;

const SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || 'togetheros-secret';
const EXPIRY = '7d';

export function createToken(userId) {
  if (typeof userId === 'object' && userId !== null) {
    const tokenVersion = Number.isInteger(userId.token_version) ? userId.token_version : 0;
    const payload = { userId: userId.id, tokenVersion };
    if (userId.isAdmin) {
      payload.isAdmin = true;
      payload.email = userId.email;
    }
    return sign(payload, SECRET, { expiresIn: EXPIRY });
  }
  return sign({ userId, tokenVersion: 0 }, SECRET, { expiresIn: EXPIRY });
}
