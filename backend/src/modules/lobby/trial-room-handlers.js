import { getTrialRoom, markStayLonger, createCoupleFromTrial, endTrialRoom } from './trial-room.service.js';
import { query } from '../../db/client.js';

function getUserId(socket) {
  return socket?.user?.id || null;
}

async function getPublicProfileSnapshot(userId) {
  const { rows } = await query(
    `SELECT display_name, avatar_url, bio, interests, age, city_region, gender
     FROM public_profiles WHERE user_id = $1`,
    [userId]
  );
  return rows[0] || null;
}

export function registerTrialRoomHandlers(io, socket) {
  const userId = getUserId(socket);
  if (!userId) return;

  socket.on('trial:join', async ({ roomId } = {}, cb) => {
    try {
      const room = await getTrialRoom(roomId);
      if (!room) return cb?.({ error: 'Trial room not found or expired' });

      const isParticipant = room.fromUserId === userId || room.toUserId === userId;
      if (!isParticipant) return cb?.({ error: 'Not a participant' });
      if (room.status !== 'active') return cb?.({ error: 'Trial room is not active' });

      const trialSocketRoom = `trial:${roomId}`;
      await socket.join(trialSocketRoom);
      socket.trialRoomId = roomId;
      // Allow WebRTC resolveAuthorizedRoom to route through this trial room
      socket.roomId = trialSocketRoom;

      const otherUserId = room.fromUserId === userId ? room.toUserId : room.fromUserId;
      const [myProfile, theirProfile] = await Promise.all([
        getPublicProfileSnapshot(userId),
        getPublicProfileSnapshot(otherUserId),
      ]);

      // Notify the other person this user joined
      socket.to(trialSocketRoom).emit('trial:partner_joined', {
        userId,
        profile: myProfile,
      });

      const startedAt = room.startedAt || Date.now();
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, 30 * 60 * 1000 - elapsed);

      cb?.({
        ok: true,
        room,
        myProfile,
        partnerProfile: theirProfile,
        remainingMs: remaining,
        startedAt,
      });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('trial:stay_longer', async ({ roomId } = {}, cb) => {
    try {
      const { bothStayed, data } = await markStayLonger(roomId, userId);
      const trialSocketRoom = `trial:${roomId}`;

      socket.to(trialSocketRoom).emit('trial:partner_wants_to_stay', { userId });

      if (bothStayed) {
        const { coupleId, roomId: newRoomId } = await createCoupleFromTrial(
          data.fromUserId,
          data.toUserId,
          roomId
        );

        io.to(trialSocketRoom).emit('trial:connected', {
          coupleId,
          roomId: newRoomId,
          message: 'Chapter 1 begins.',
        });
      }

      cb?.({ ok: true, bothStayed });
    } catch (err) {
      cb?.({ error: err.message });
    }
  });

  socket.on('trial:leave', async ({ roomId } = {}) => {
    try {
      const trialSocketRoom = `trial:${roomId}`;
      socket.to(trialSocketRoom).emit('trial:partner_left', { userId });
      socket.leave(trialSocketRoom);
      socket.trialRoomId = null;
      if (socket.roomId === trialSocketRoom) socket.roomId = null;

      const room = await getTrialRoom(roomId);
      if (room) {
        await endTrialRoom(roomId, room.fromUserId, room.toUserId);
      }
    } catch {
      // best effort
    }
  });

  socket.on('disconnect', async () => {
    const roomId = socket.trialRoomId;
    if (!roomId) return;
    try {
      const trialSocketRoom = `trial:${roomId}`;
      socket.to(trialSocketRoom).emit('trial:partner_left', { userId });
      const room = await getTrialRoom(roomId);
      if (room) {
        await endTrialRoom(roomId, room.fromUserId, room.toUserId);
      }
    } catch {
      // best effort
    }
  });
}
