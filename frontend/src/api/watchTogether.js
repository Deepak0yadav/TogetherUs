export const WATCH_TOGETHER_EVENTS = {
  JOIN_WATCH_ROOM: 'watch-together:join-room',
  LEAVE_WATCH_ROOM: 'watch-together:leave-room',
  ROOM_JOINED: 'watch-together:room-joined',
  USER_JOINED: 'watch-together:user-joined',
  USER_LEFT: 'watch-together:user-left',
  READY: 'watch-together:ready',
  ALL_READY: 'watch-together:all-ready',
  OFFER: 'watch-together:offer',
  ANSWER: 'watch-together:answer',
  ICE_CANDIDATE: 'watch-together:ice-candidate',
  CONTROL: 'watch-together:control',
  REQUEST_CONTROL: 'watch-together:request-control',
  GRANT_CONTROL: 'watch-together:grant-control',
  CONTROL_REQUEST_RECEIVED: 'watch-together:control-request-received',
  CONTROL_UPDATED: 'watch-together:control-updated',
};

export const CONTROL_ACTIONS = {
  PLAY: 'PLAY',
  PAUSE: 'PAUSE',
  SEEK: 'SEEK',
};

export function joinWatchTogetherRoom(socket, roomId) {
  return new Promise((resolve, reject) => {
    socket.emit(WATCH_TOGETHER_EVENTS.JOIN_WATCH_ROOM, { roomId }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response || {});
    });
  });
}

export function emitReady(socket, roomId) {
  return new Promise((resolve) => {
    socket.emit(WATCH_TOGETHER_EVENTS.READY, { roomId }, (response) => {
      resolve(response || {});
    });
  });
}

export function leaveWatchTogetherRoom(socket, roomId) {
  return new Promise((resolve) => {
    socket.emit(WATCH_TOGETHER_EVENTS.LEAVE_WATCH_ROOM, { roomId }, (response) => {
      resolve(response || {});
    });
  });
}

export function emitControl(socket, roomId, action) {
  return new Promise((resolve, reject) => {
    socket.emit(WATCH_TOGETHER_EVENTS.CONTROL, { roomId, action }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response || {});
    });
  });
}

export function requestControl(socket, roomId) {
  return new Promise((resolve) => {
    socket.emit(WATCH_TOGETHER_EVENTS.REQUEST_CONTROL, { roomId }, (response) => {
      resolve(response || {});
    });
  });
}

export function grantControl(socket, roomId, userSocketId) {
  return new Promise((resolve, reject) => {
    socket.emit(WATCH_TOGETHER_EVENTS.GRANT_CONTROL, { roomId, userSocketId }, (response) => {
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response || {});
    });
  });
}
