/**
 * Watch Together Event Constants - Quick Reference
 * Copy these into your frontend/extension for easy use
 */

export const WATCH_TOGETHER = {
  // Rooms
  JOIN_WATCH_ROOM: 'watch-together:join-room',
  ROOM_JOINED: 'watch-together:room-joined',
  USER_JOINED: 'watch-together:user-joined',
  USER_LEFT: 'watch-together:user-left',

  // Ready
  READY: 'watch-together:ready',
  ALL_READY: 'watch-together:all-ready',

  // WebRTC
  OFFER: 'watch-together:offer',
  ANSWER: 'watch-together:answer',
  ICE_CANDIDATE: 'watch-together:ice-candidate',

  // Control
  CONTROL: 'watch-together:control',

  // Permissions
  REQUEST_CONTROL: 'watch-together:request-control',
  GRANT_CONTROL: 'watch-together:grant-control',
  CONTROL_REQUEST_RECEIVED: 'watch-together:control-request-received',
  CONTROL_UPDATED: 'watch-together:control-updated',
};

export const CONTROL = {
  PLAY: 'PLAY',
  PAUSE: 'PAUSE',
  SEEK: 'SEEK',
};
