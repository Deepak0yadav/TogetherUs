/**
 * Watch Together Room Manager
 * Handles room state, user management, and permission logic
 */

import { MAX_USERS_PER_ROOM } from './events.js';

class WatchTogetherRoomManager {
  constructor() {
    // Structure: {
    //   [roomId]: {
    //     host: socketId,
    //     controller: socketId,
    //     users: [socketId],
    //     readyUsers: [socketId],
    //     createdAt: timestamp
    //   }
    // }
    this.rooms = {};
  }

  /**
   * Create or join a watch together room
   * @param {string} roomId - The room identifier
   * @param {string} socketId - The socket ID of the joining user
   * @returns {object} Room state and user role
   */
  joinRoom(roomId, socketId) {
    if (!this.rooms[roomId]) {
      // First user becomes host and controller
      this.rooms[roomId] = {
        host: socketId,
        controller: socketId,
        users: [socketId],
        readyUsers: [],
        createdAt: Date.now(),
      };

      return {
        isHost: true,
        isController: true,
        controller: socketId,
        users: [socketId],
      };
    }

    const room = this.rooms[roomId];

    if (room.users.includes(socketId)) {
      return {
        isHost: room.host === socketId,
        isController: room.controller === socketId,
        controller: room.controller,
        users: room.users,
      };
    }

    // Validate room capacity
    if (room.users.length >= MAX_USERS_PER_ROOM) {
      throw new Error(`Room is full (max ${MAX_USERS_PER_ROOM} users)`);
    }

    // Add user to room
    room.users.push(socketId);

    return {
      isHost: false,
      isController: false,
      controller: room.controller,
      users: room.users,
    };
  }

  /**
   * Remove user from room
   * @param {string} roomId - The room identifier
   * @param {string} socketId - The socket ID to remove
   * @returns {object|null} Updated room or null if room deleted
   */
  removeUser(roomId, socketId) {
    if (!this.rooms[roomId]) return null;

    const room = this.rooms[roomId];

    // Remove from users array
    room.users = room.users.filter((id) => id !== socketId);
    room.readyUsers = room.readyUsers.filter((id) => id !== socketId);

    // Handle host disconnection
    if (room.host === socketId) {
      if (room.users.length > 0) {
        // Assign new host (first remaining user)
        room.host = room.users[0];
        console.log(`[Watch Together] New host assigned: ${room.host} in room ${roomId}`);
      }
    }

    // Handle controller disconnection
    if (room.controller === socketId) {
      if (room.users.length > 0) {
        // Assign controller = host
        room.controller = room.host;
        console.log(
          `[Watch Together] Controller reassigned to host: ${room.controller} in room ${roomId}`
        );
      }
    }

    // Delete room if empty
    if (room.users.length === 0) {
      delete this.rooms[roomId];
      console.log(`[Watch Together] Room deleted: ${roomId}`);
      return null;
    }

    return room;
  }

  /**
   * Get room state
   * @param {string} roomId - The room identifier
   * @returns {object|null} Room state or null if not found
   */
  getRoom(roomId) {
    return this.rooms[roomId] || null;
  }

  /**
   * Mark user as ready
   * @param {string} roomId - The room identifier
   * @param {string} socketId - The socket ID
   * @returns {boolean} True if all users are ready
   */
  markReady(roomId, socketId) {
    const room = this.rooms[roomId];
    if (!room) return false;

    if (!room.readyUsers.includes(socketId)) {
      room.readyUsers.push(socketId);
    }

    // Check if all users are ready
    return room.readyUsers.length === room.users.length;
  }

  /**
   * Clear ready state for all users
   * @param {string} roomId - The room identifier
   */
  clearReadyState(roomId) {
    const room = this.rooms[roomId];
    if (room) {
      room.readyUsers = [];
    }
  }

  /**
   * Grant control to a user
   * @param {string} roomId - The room identifier
   * @param {string} requestingSocketId - The host requesting
   * @param {string} userSocketId - The user to grant control to
   * @returns {boolean} True if successful
   */
  grantControl(roomId, requestingSocketId, userSocketId) {
    const room = this.rooms[roomId];
    if (!room) return false;

    // Only host can grant control
    if (room.host !== requestingSocketId) {
      console.warn(
        `[Watch Together] Unauthorized control grant attempt: ${requestingSocketId} in room ${roomId}`
      );
      return false;
    }

    // User must be in room
    if (!room.users.includes(userSocketId)) {
      console.warn(`[Watch Together] User not in room: ${userSocketId} in room ${roomId}`);
      return false;
    }

    room.controller = userSocketId;
    console.log(`[Watch Together] Control granted to ${userSocketId} in room ${roomId}`);
    return true;
  }

  /**
   * Validate if user can send control events
   * @param {string} roomId - The room identifier
   * @param {string} socketId - The socket ID
   * @returns {boolean} True if user is controller
   */
  isController(roomId, socketId) {
    const room = this.rooms[roomId];
    return room && room.controller === socketId;
  }

  /**
   * Validate if user is in room
   * @param {string} roomId - The room identifier
   * @param {string} socketId - The socket ID
   * @returns {boolean} True if user is in room
   */
  isUserInRoom(roomId, socketId) {
    const room = this.rooms[roomId];
    return room && room.users.includes(socketId);
  }

  /**
   * Get all users in a room
   * @param {string} roomId - The room identifier
   * @returns {array} Array of socket IDs
   */
  getRoomUsers(roomId) {
    const room = this.rooms[roomId];
    return room ? [...room.users] : [];
  }

  /**
   * Get other users in a room (excluding current user)
   * @param {string} roomId - The room identifier
   * @param {string} socketId - The current socket ID
   * @returns {array} Array of other socket IDs
   */
  getOtherUsers(roomId, socketId) {
    return this.getRoomUsers(roomId).filter((id) => id !== socketId);
  }

  /**
   * Check if room is full
   * @param {string} roomId - The room identifier
   * @returns {boolean} True if room is at max capacity
   */
  isRoomFull(roomId) {
    const room = this.rooms[roomId];
    return room && room.users.length >= MAX_USERS_PER_ROOM;
  }

  /**
   * Get statistics about all rooms
   * @returns {object} Statistics
   */
  getStats() {
    const totalRooms = Object.keys(this.rooms).length;
    const totalUsers = Object.values(this.rooms).reduce((sum, room) => sum + room.users.length, 0);
    return { totalRooms, totalUsers };
  }
}

// Export singleton instance
export const watchTogetherRoomManager = new WatchTogetherRoomManager();
