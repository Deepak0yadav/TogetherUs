import * as sessionService from './session.service.js';
import { authenticateTokenValue } from '../auth/auth-middleware.js';

export const joinSession = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const { roomId } = req.body;

    if (!roomId) {
      return res.status(400).json({ error: 'roomId is required' });
    }

    const sessionId = await sessionService.createSession({ userId, roomId });
    res.status(201).json({ sessionId });
  } catch (error) {
    next(error);
  }
};

export const leaveSession = async (req, res, next) => {
  try {
    const { sessionId, token } = req.body;

    if (!sessionId) {
      return res.status(400).json({ error: 'sessionId is required' });
    }

    if (token) {
      try {
        await authenticateTokenValue(token);
      } catch (err) {
        return res.status(401).json({ error: 'Not authenticated' });
      }
    } else if (!req.user && !req.isAuthenticated?.()) {
       // fallback for cookies if available
       return res.status(401).json({ error: 'Not authenticated' });
    }

    await sessionService.updateSessionLeaveTime(sessionId);
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
};
