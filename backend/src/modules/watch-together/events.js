/**
 * Watch Together Event Constants
 * Centralized event names for consistency
 */

export const EVENTS = {
  // Room Management
  JOIN_WATCH_ROOM: 'watch-together:join-room',
  LEAVE_WATCH_ROOM: 'watch-together:leave-room',
  ROOM_JOINED: 'watch-together:room-joined',
  USER_JOINED: 'watch-together:user-joined',
  USER_LEFT: 'watch-together:user-left',
  
  // Ready System
  READY: 'watch-together:ready',
  ALL_READY: 'watch-together:all-ready',
  
  // WebRTC Signaling
  OFFER: 'watch-together:offer',
  ANSWER: 'watch-together:answer',
  ICE_CANDIDATE: 'watch-together:ice-candidate',
  
  // Control System
  CONTROL: 'watch-together:control',
  CONTROL_UPDATED: 'watch-together:control-updated',
  
  // Permission System
  REQUEST_CONTROL: 'watch-together:request-control',
  GRANT_CONTROL: 'watch-together:grant-control',
  CONTROL_REQUEST_RECEIVED: 'watch-together:control-request-received',
  
  // Disconnect
  DISCONNECT: 'disconnect',
};

export const CONTROL_ACTIONS = {
  PLAY: 'PLAY',
  PAUSE: 'PAUSE',
  SEEK: 'SEEK',
};

export const MAX_USERS_PER_ROOM = 2;
