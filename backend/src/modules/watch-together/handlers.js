/**
 * Watch Together Socket Handlers
 * Manages all Watch Together events including rooms, WebRTC signaling,
 * control permissions, and playback control
 */

import { EVENTS, CONTROL_ACTIONS } from './events.js';
import { watchTogetherRoomManager } from './room-manager.js';

/**
 * Register all Watch Together event handlers
 * @param {Server} io - Socket.io server instance
 * @param {Socket} socket - Individual socket connection
 */
export function registerWatchTogetherHandlers(io, socket) {
  const leaveRoom = (roomId, userId = socket.id) => {
    if (!roomId) return null;

    const updatedRoom = watchTogetherRoomManager.removeUser(roomId, userId);
    socket.leave(`watch-together:${roomId}`);
    if (socket.watchTogetherRoomId === roomId) {
      socket.watchTogetherRoomId = null;
    }

    if (updatedRoom) {
      io.to(`watch-together:${roomId}`).emit(EVENTS.USER_LEFT, {
        userId,
        roomId,
        host: updatedRoom.host,
        controller: updatedRoom.controller,
        userCount: updatedRoom.users.length,
      });
    }

    return updatedRoom;
  };

  // ============================================
  // ROOM MANAGEMENT
  // ============================================

  /**
   * Event: User joins a watch together room
   * Payload: { roomId }
   * Response: { isHost, isController, controller, users }
   */
  socket.on(EVENTS.JOIN_WATCH_ROOM, (data, callback) => {
    try {
      const { roomId } = data;

      if (!roomId) {
        return callback?.({ error: 'Room ID is required' });
      }

      if (socket.watchTogetherRoomId && socket.watchTogetherRoomId !== roomId) {
        leaveRoom(socket.watchTogetherRoomId);
      }

      // Join room
      const roomState = watchTogetherRoomManager.joinRoom(roomId, socket.id);

      // Subscribe socket to room namespace
      socket.join(`watch-together:${roomId}`);
      socket.watchTogetherRoomId = roomId;

      console.log(
        `[Watch Together] User ${socket.id} joined room ${roomId}. Users: ${roomState.users.length}`
      );

      // Respond to joining user
      callback?.({
        ok: true,
        isHost: roomState.isHost,
        isController: roomState.isController,
        controller: roomState.controller,
        users: roomState.users,
      });

      // Notify others in room
      socket.to(`watch-together:${roomId}`).emit(EVENTS.USER_JOINED, {
        userId: socket.id,
        isHost: roomState.isHost,
        controller: roomState.controller,
        userCount: roomState.users.length,
      });

      // Emit room joined event to all in room
      io.to(`watch-together:${roomId}`).emit(EVENTS.ROOM_JOINED, {
        roomId,
        users: roomState.users,
        host: watchTogetherRoomManager.getRoom(roomId).host,
        controller: roomState.controller,
      });
    } catch (error) {
      console.error('[Watch Together] Join room error:', error.message);
      callback?.({ error: error.message });
    }
  });

  socket.on(EVENTS.LEAVE_WATCH_ROOM, (data, callback) => {
    try {
      const roomId = data?.roomId || socket.watchTogetherRoomId;
      if (!roomId || !watchTogetherRoomManager.isUserInRoom(roomId, socket.id)) {
        callback?.({ ok: true });
        return;
      }

      leaveRoom(roomId);
      callback?.({ ok: true });
    } catch (error) {
      console.error('[Watch Together] Leave room error:', error.message);
      callback?.({ error: error.message });
    }
  });

  // ============================================
  // READY SYSTEM (SYNC START)
  // ============================================

  /**
   * Event: User indicates ready status
   * Payload: { roomId }
   * When all users are ready, emit "all-ready" event
   */
  socket.on(EVENTS.READY, (data, callback) => {
    try {
      const { roomId } = data;

      if (!roomId || !watchTogetherRoomManager.isUserInRoom(roomId, socket.id)) {
        return callback?.({ error: 'Invalid room' });
      }

      const allReady = watchTogetherRoomManager.markReady(roomId, socket.id);
      callback?.({ ok: true, allReady });

      // If all users ready, broadcast all-ready event
      if (allReady) {
        io.to(`watch-together:${roomId}`).emit(EVENTS.ALL_READY, {
          roomId,
          timestamp: Date.now(),
        });

        console.log(`[Watch Together] All users ready in room ${roomId}`);

        // Clear ready state for next cycle
        watchTogetherRoomManager.clearReadyState(roomId);
      }
    } catch (error) {
      console.error('[Watch Together] Ready event error:', error.message);
      callback?.({ error: error.message });
    }
  });

  // ============================================
  // WEBRTC SIGNALING
  // ============================================

  /**
   * Event: WebRTC Offer
   * Payload: { roomId, data }
   * Forwards offer to other users in room
   */
  socket.on(EVENTS.OFFER, (data) => {
    try {
      const { roomId, data: offerData } = data;

      if (!roomId || !watchTogetherRoomManager.isUserInRoom(roomId, socket.id)) {
        console.warn('[Watch Together] Invalid offer - user not in room');
        return;
      }

      socket.to(`watch-together:${roomId}`).emit(EVENTS.OFFER, {
        from: socket.id,
        data: offerData,
      });

      console.log(`[Watch Together] Offer forwarded in room ${roomId}`);
    } catch (error) {
      console.error('[Watch Together] Offer error:', error.message);
    }
  });

  /**
   * Event: WebRTC Answer
   * Payload: { roomId, data }
   * Forwards answer to other users in room
   */
  socket.on(EVENTS.ANSWER, (data) => {
    try {
      const { roomId, data: answerData } = data;

      if (!roomId || !watchTogetherRoomManager.isUserInRoom(roomId, socket.id)) {
        console.warn('[Watch Together] Invalid answer - user not in room');
        return;
      }

      socket.to(`watch-together:${roomId}`).emit(EVENTS.ANSWER, {
        from: socket.id,
        data: answerData,
      });

      console.log(`[Watch Together] Answer forwarded in room ${roomId}`);
    } catch (error) {
      console.error('[Watch Together] Answer error:', error.message);
    }
  });

  /**
   * Event: ICE Candidate
   * Payload: { roomId, data }
   * Forwards ICE candidate to other users in room
   */
  socket.on(EVENTS.ICE_CANDIDATE, (data) => {
    try {
      const { roomId, data: candidateData } = data;

      if (!roomId || !watchTogetherRoomManager.isUserInRoom(roomId, socket.id)) {
        console.warn('[Watch Together] Invalid ICE candidate - user not in room');
        return;
      }

      socket.to(`watch-together:${roomId}`).emit(EVENTS.ICE_CANDIDATE, {
        from: socket.id,
        data: candidateData,
      });
    } catch (error) {
      console.error('[Watch Together] ICE candidate error:', error.message);
    }
  });

  // ============================================
  // CONTROL SYSTEM (MAIN FEATURE)
  // ============================================

  /**
   * Event: Playback control (play, pause, seek)
   * Payload: { roomId, action: { type: "PLAY" | "PAUSE" | "SEEK", time?: number } }
   * Only controller can send control events; broadcast to all
   */
  socket.on(EVENTS.CONTROL, (data, callback) => {
    try {
      const { roomId, action } = data;

      // Validate room
      if (!roomId || !watchTogetherRoomManager.isUserInRoom(roomId, socket.id)) {
        return callback?.({ error: 'Invalid room' });
      }

      // Validate action
      if (!action || !action.type) {
        return callback?.({ error: 'Invalid action' });
      }

      // Validate action type
      if (!Object.values(CONTROL_ACTIONS).includes(action.type)) {
        return callback?.({ error: 'Invalid action type' });
      }

      // Validate controller permission
      if (!watchTogetherRoomManager.isController(roomId, socket.id)) {
        console.warn(`[Watch Together] Unauthorized control attempt from ${socket.id}`);
        return callback?.({ error: 'Only controller can send control events' });
      }

      // Add timestamp for sync improvements
      const controlEvent = {
        type: action.type,
        time: action.time || undefined,
        initiatedBy: socket.id,
        timestamp: Date.now(),
      };

      // Broadcast to all in room (including sender and extension)
      io.to(`watch-together:${roomId}`).emit(EVENTS.CONTROL, {
        roomId,
        action: controlEvent,
      });

      callback?.({ ok: true });

      console.log(
        `[Watch Together] Control event ${action.type} in room ${roomId} at ${action.time || 'N/A'}s`
      );
    } catch (error) {
      console.error('[Watch Together] Control error:', error.message);
      callback?.({ error: error.message });
    }
  });

  // ============================================
  // CONTROL PERMISSION SYSTEM
  // ============================================

  /**
   * Event: User requests control
   * Payload: { roomId }
   * Sends request to host; host receives on
   */
  socket.on(EVENTS.REQUEST_CONTROL, (data, callback) => {
    try {
      const { roomId } = data;

      if (!roomId || !watchTogetherRoomManager.isUserInRoom(roomId, socket.id)) {
        return callback?.({ error: 'Invalid room' });
      }

      const room = watchTogetherRoomManager.getRoom(roomId);
      if (!room) {
        return callback?.({ error: 'Room not found' });
      }

      // Send request to host only
      io.to(room.host).emit(EVENTS.CONTROL_REQUEST_RECEIVED, {
        roomId,
        requestFrom: socket.id,
        currentController: room.controller,
      });

      callback?.({ ok: true });

      console.log(
        `[Watch Together] Control request from ${socket.id} to host ${room.host} in room ${roomId}`
      );
    } catch (error) {
      console.error('[Watch Together] Request control error:', error.message);
      callback?.({ error: error.message });
    }
  });

  /**
   * Event: Host grants control to user
   * Payload: { roomId, userSocketId }
   * Only host can grant; broadcast update to all
   */
  socket.on(EVENTS.GRANT_CONTROL, (data, callback) => {
    try {
      const { roomId, userSocketId } = data;

      if (!roomId) {
        return callback?.({ error: 'Room ID required' });
      }

      // Grant control (validates host permission internally)
      const granted = watchTogetherRoomManager.grantControl(roomId, socket.id, userSocketId);

      if (!granted) {
        return callback?.({ error: 'Only host can grant control' });
      }

      // Broadcast update to all in room
      io.to(`watch-together:${roomId}`).emit(EVENTS.CONTROL_UPDATED, {
        roomId,
        controller: userSocketId,
        grantedBy: socket.id,
        timestamp: Date.now(),
      });

      callback?.({ ok: true });

      console.log(`[Watch Together] Control granted to ${userSocketId} in room ${roomId}`);
    } catch (error) {
      console.error('[Watch Together] Grant control error:', error.message);
      callback?.({ error: error.message });
    }
  });

  // ============================================
  // DISCONNECT HANDLING
  // ============================================

  socket.on(EVENTS.DISCONNECT, () => {
    try {
      if (socket.watchTogetherRoomId) {
        const roomId = socket.watchTogetherRoomId;
        const userId = socket.id;
        const updatedRoom = leaveRoom(roomId, userId);
        if (updatedRoom) {
          console.log(
            `[Watch Together] User ${userId} left room ${roomId}. Remaining: ${updatedRoom.users.length}`
          );
        } else {
          console.log(`[Watch Together] Room ${roomId} deleted (no users remaining)`);
        }
      }
    } catch (error) {
      console.error('[Watch Together] Disconnect error:', error.message);
    }
  });
}
