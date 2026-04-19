import * as sessionService from './session.service.js';
import { authenticateTokenValue } from '../auth/auth-middleware.js';

export const joinSession = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const { roomId } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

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
    let authedUser = req.user || null;

    if (token) {
      try {
        authedUser = await authenticateTokenValue(token);
      } catch (err) {
        return res.status(401).json({ error: 'Not authenticated' });
      }
    } else if (!authedUser && !req.isAuthenticated?.()) {
       // fallback for cookies if available
       return res.status(401).json({ error: 'Not authenticated' });
    }

    // If sessionId is missing (possible with unload beacons), close any open sessions for this user.
    if (!sessionId) {
      const closedCount = await sessionService.closeOpenSessionsForUser(authedUser.id);
      return res.status(200).json({ success: true, closedCount });
    }

    const closedCount = await sessionService.updateSessionLeaveTime(sessionId, authedUser?.id || null);
    res.status(200).json({ success: true, closedCount });
  } catch (error) {
    next(error);
  }
};
