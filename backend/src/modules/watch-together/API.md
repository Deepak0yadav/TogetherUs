/**
 * Watch Together - API Reference for Frontend & Extension
 * 
 * This file documents all Socket.io events and expected payloads
 * for connecting to the Watch Together backend.
 * 
 * Use these event names and payloads to integrate with your client.
 */

// ============================================
// EVENT CONSTANTS (Use these in your code)
// ============================================

export const WATCH_TOGETHER_EVENTS = {
  // Room Management
  JOIN_WATCH_ROOM: 'watch-together:join-room',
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
  
  // Permission System
  REQUEST_CONTROL: 'watch-together:request-control',
  GRANT_CONTROL: 'watch-together:grant-control',
  CONTROL_REQUEST_RECEIVED: 'watch-together:control-request-received',
  CONTROL_UPDATED: 'watch-together:control-updated',
};

export const CONTROL_ACTION_TYPES = {
  PLAY: 'PLAY',
  PAUSE: 'PAUSE',
  SEEK: 'SEEK',
};

// ============================================
// ROOM MANAGEMENT EVENTS
// ============================================

/**
 * EVENT: Join Watch Together Room
 * 
 * Client sends this to join a room. First user becomes host & controller.
 * Max 2 users per room.
 * 
 * SEND:
 * socket.emit('watch-together:join-room', {
 *   roomId: string
 * }, (response) => {
 *   // Handle response
 * });
 * 
 * RESPONSE:
 * {
 *   ok: boolean,
 *   isHost: boolean,                          // True if this user is host
 *   isController: boolean,                    // True if this user has control
 *   controller: string,                       // Socket ID of current controller
 *   users: [string]                           // Array of socket IDs in room
 * }
 * 
 * OR ERROR:
 * {
 *   error: string  // "Room is full" or other error message
 * }
 */
export const joinWatchRoom = (socket, roomId) => {
  return new Promise((resolve) => {
    socket.emit(WATCH_TOGETHER_EVENTS.JOIN_WATCH_ROOM, { roomId }, (response) => {
      if (response.error) {
        throw new Error(response.error);
      }
      resolve(response);
    });
  });
};

/**
 * EVENT: Listen for User Joined
 * 
 * Emitted to other users when someone joins the room.
 * 
 * LISTEN:
 * socket.on('watch-together:user-joined', (data) => {
 *   console.log('New user joined:', data);
 * });
 * 
 * PAYLOAD:
 * {
 *   userId: string,                           // Socket ID of joining user
 *   isHost: boolean,
 *   controller: string,                       // Socket ID of current controller
 *   userCount: number                         // Total users now in room
 * }
 */

/**
 * EVENT: Listen for Room Joined
 * 
 * Emitted to all users (including joiner) with full room state.
 * 
 * LISTEN:
 * socket.on('watch-together:room-joined', (data) => {
 *   console.log('Room state:', data);
 * });
 * 
 * PAYLOAD:
 * {
 *   roomId: string,
 *   users: [string],                          // All socket IDs in room
 *   host: string,                             // Host socket ID
 *   controller: string                        // Controller socket ID
 * }
 */

/**
 * EVENT: Listen for User Left
 * 
 * Emitted when user disconnects or leaves room.
 * Roles may be reassigned (see host/controller fields).
 * 
 * LISTEN:
 * socket.on('watch-together:user-left', (data) => {
 *   console.log('User left:', data);
 * });
 * 
 * PAYLOAD:
 * {
 *   userId: string,                           // Socket ID of leaving user
 *   roomId: string,
 *   host: string,                             // New host (if changed)
 *   controller: string,                       // New controller (if changed)
 *   userCount: number                         // Remaining users
 * }
 */

// ============================================
// READY SYSTEM (SYNCHRONIZED START)
// ============================================

/**
 * EVENT: Send Ready Signal
 * 
 * User indicates they're ready for playback to start.
 * When all users emit ready, 'all-ready' event is broadcast.
 * 
 * SEND:
 * socket.emit('watch-together:ready', {
 *   roomId: string
 * }, (response) => {
 *   if (response.allReady) {
 *     // All users ready - start playback
 *   }
 * });
 * 
 * RESPONSE:
 * {
 *   ok: boolean,
 *   allReady: boolean                         // True if all users ready
 * }
 */
export const emitReady = (socket, roomId) => {
  return new Promise((resolve) => {
    socket.emit(WATCH_TOGETHER_EVENTS.READY, { roomId }, (response) => {
      resolve(response);
    });
  });
};

/**
 * EVENT: Listen for All Ready
 * 
 * Broadcast to all users when everyone is ready.
 * Use this signal to start synchronized playback.
 * 
 * LISTEN:
 * socket.on('watch-together:all-ready', (data) => {
 *   console.log('All users ready - start playback!');
 *   video.play();
 * });
 * 
 * PAYLOAD:
 * {
 *   roomId: string,
 *   timestamp: number                         // Server timestamp
 * }
 */

// ============================================
// WEBRTC SIGNALING
// ============================================

/**
 * EVENT: Send WebRTC Offer
 * 
 * Send SDP offer for establishing P2P connection.
 * Offer is relayed to other users in room.
 * 
 * SEND:
 * socket.emit('watch-together:offer', {
 *   roomId: string,
 *   data: {
 *     sdp: string,                            // SDP offer string
 *     type: 'offer'
 *   }
 * });
 * 
 * NO CALLBACK - fire and forget
 */
export const emitOffer = (socket, roomId, sdpOffer) => {
  socket.emit(WATCH_TOGETHER_EVENTS.OFFER, {
    roomId,
    data: { type: 'offer', sdp: sdpOffer },
  });
};

/**
 * EVENT: Listen for Offer
 * 
 * Receive SDP offer from other user.
 * 
 * LISTEN:
 * socket.on('watch-together:offer', (data) => {
 *   const peerConnection = new RTCPeerConnection();
 *   peerConnection.setRemoteDescription(new RTCSessionDescription(data.data));
 * });
 * 
 * PAYLOAD:
 * {
 *   from: string,                             // Socket ID of sender
 *   data: {
 *     type: 'offer',
 *     sdp: string                             // SDP offer
 *   }
 * }
 */

/**
 * EVENT: Send WebRTC Answer
 * 
 * Send SDP answer in response to received offer.
 * Answer is relayed to other users in room.
 * 
 * SEND:
 * socket.emit('watch-together:answer', {
 *   roomId: string,
 *   data: {
 *     sdp: string,                            // SDP answer string
 *     type: 'answer'
 *   }
 * });
 * 
 * NO CALLBACK - fire and forget
 */
export const emitAnswer = (socket, roomId, sdpAnswer) => {
  socket.emit(WATCH_TOGETHER_EVENTS.ANSWER, {
    roomId,
    data: { type: 'answer', sdp: sdpAnswer },
  });
};

/**
 * EVENT: Listen for Answer
 * 
 * Receive SDP answer from other user.
 * 
 * LISTEN:
 * socket.on('watch-together:answer', (data) => {
 *   peerConnection.setRemoteDescription(new RTCSessionDescription(data.data));
 * });
 * 
 * PAYLOAD:
 * {
 *   from: string,                             // Socket ID of sender
 *   data: {
 *     type: 'answer',
 *     sdp: string                             // SDP answer
 *   }
 * }
 */

/**
 * EVENT: Send ICE Candidate
 * 
 * Send ICE candidate for NAT traversal.
 * Can batch multiple candidates to reduce messages.
 * 
 * SEND:
 * socket.emit('watch-together:ice-candidate', {
 *   roomId: string,
 *   data: {
 *     candidate: string,                      // ICE candidate
 *     sdpMLineIndex: number,
 *     sdpMid: string
 *   }
 * });
 * 
 * NO CALLBACK - fire and forget
 */
export const emitIceCandidate = (socket, roomId, candidate) => {
  socket.emit(WATCH_TOGETHER_EVENTS.ICE_CANDIDATE, {
    roomId,
    data: candidate,
  });
};

/**
 * EVENT: Listen for ICE Candidate
 * 
 * Receive ICE candidate from other user.
 * 
 * LISTEN:
 * socket.on('watch-together:ice-candidate', (data) => {
 *   peerConnection.addIceCandidate(new RTCIceCandidate(data.data));
 * });
 * 
 * PAYLOAD:
 * {
 *   from: string,                             // Socket ID of sender
 *   data: {
 *     candidate: string,
 *     sdpMLineIndex: number,
 *     sdpMid: string
 *   }
 * }
 */

// ============================================
// CONTROL SYSTEM (MAIN FEATURE)
// ============================================

/**
 * EVENT: Send Playback Control
 * 
 * Only the current controller can send control events.
 * Non-controller attempts will be rejected.
 * 
 * Actions: PLAY, PAUSE, SEEK
 * 
 * SEND:
 * socket.emit('watch-together:control', {
 *   roomId: string,
 *   action: {
 *     type: 'PLAY' | 'PAUSE' | 'SEEK',
 *     time: number                            // Required for SEEK, optional for others
 *   }
 * }, (response) => {
 *   if (response.error) {
 *     console.error('Control rejected:', response.error);
 *   }
 * });
 * 
 * RESPONSE:
 * { ok: true }
 * 
 * OR ERROR:
 * { error: "Only controller can send control events" }
 */
export const emitControl = (socket, roomId, actionType, time) => {
  const action = { type: actionType };
  if (time !== undefined) {
    action.time = time;
  }
  
  return new Promise((resolve, reject) => {
    socket.emit(WATCH_TOGETHER_EVENTS.CONTROL, {
      roomId,
      action,
    }, (response) => {
      if (response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
};

// Convenience methods
export const emitPlay = (socket, roomId) => emitControl(socket, roomId, 'PLAY');
export const emitPause = (socket, roomId) => emitControl(socket, roomId, 'PAUSE');
export const emitSeek = (socket, roomId, time) => emitControl(socket, roomId, 'SEEK', time);

/**
 * EVENT: Listen for Playback Control
 * 
 * Receive control events from other users (or your own sent via broadcast).
 * This includes host's extension.
 * 
 * LISTEN:
 * socket.on('watch-together:control', (data) => {
 *   const { action } = data;
 *   if (action.type === 'PLAY') {
 *     video.play();
 *   } else if (action.type === 'PAUSE') {
 *     video.pause();
 *   } else if (action.type === 'SEEK') {
 *     video.currentTime = action.time;
 *   }
 * });
 * 
 * PAYLOAD:
 * {
 *   roomId: string,
 *   action: {
 *     type: 'PLAY' | 'PAUSE' | 'SEEK',
 *     time: number,                           // Precise playback time
 *     initiatedBy: string,                    // Socket ID of controller
 *     timestamp: number                       // Server timestamp (when issued)
 *   }
 * }
 */

// ============================================
// PERMISSION SYSTEM
// ============================================

/**
 * EVENT: Request Control
 * 
 * Send request to host asking for control permission.
 * Host receives 'control-request-received' event.
 * 
 * SEND:
 * socket.emit('watch-together:request-control', {
 *   roomId: string
 * }, (response) => {
 *   if (response.ok) {
 *     console.log('Request sent to host');
 *   }
 * });
 * 
 * RESPONSE:
 * { ok: true }
 */
export const emitRequestControl = (socket, roomId) => {
  return new Promise((resolve) => {
    socket.emit(WATCH_TOGETHER_EVENTS.REQUEST_CONTROL, { roomId }, (response) => {
      resolve(response);
    });
  });
};

/**
 * EVENT: Listen for Control Request (Host Only)
 * 
 * Only hosts receive this event when user requests control.
 * 
 * LISTEN:
 * socket.on('watch-together:control-request-received', (data) => {
 *   console.log(`User ${data.requestFrom} wants control`);
 *   // Show UI to grant or deny
 * });
 * 
 * PAYLOAD:
 * {
 *   roomId: string,
 *   requestFrom: string,                      // Socket ID requesting control
 *   currentController: string                 // Current controller socket ID
 * }
 */

/**
 * EVENT: Grant Control (Host Only)
 * 
 * Host grants control to a user.
 * Only host can send this.
 * 
 * SEND:
 * socket.emit('watch-together:grant-control', {
 *   roomId: string,
 *   userSocketId: string                      // Socket ID to grant control to
 * }, (response) => {
 *   if (response.error) {
 *     console.error('Grant failed:', response.error);
 *   }
 * });
 * 
 * RESPONSE:
 * { ok: true }
 * 
 * OR ERROR:
 * { error: "Only host can grant control" }
 */
export const emitGrantControl = (socket, roomId, userSocketId) => {
  return new Promise((resolve, reject) => {
    socket.emit(WATCH_TOGETHER_EVENTS.GRANT_CONTROL, {
      roomId,
      userSocketId,
    }, (response) => {
      if (response.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
};

/**
 * EVENT: Listen for Control Update (Broadcast)
 * 
 * All users notified when control is transferred.
 * 
 * LISTEN:
 * socket.on('watch-together:control-updated', (data) => {
 *   if (data.controller === socket.id) {
 *     console.log('You now have control!');
 *   } else {
 *     console.log(`User ${data.controller} now has control`);
 *   }
 * });
 * 
 * PAYLOAD:
 * {
 *   roomId: string,
 *   controller: string,                       // New controller socket ID
 *   grantedBy: string,                        // Host socket ID
 *   timestamp: number                         // When change occurred
 * }
 */

// ============================================
// DISCONNECTION EVENTS
// ============================================

/**
 * NOTE: When user disconnects:
 * 1. Backend calls removeUser()
 * 2. Handler reassigns host/controller if needed
 * 3. All users get 'user-left' event
 * 4. Empty room is deleted
 * 
 * No special handling needed - backend handles cleanup.
 */

// ============================================
// INTEGRATION EXAMPLES
// ============================================

/**
 * EXAMPLE: React Hook for Watch Together
 * 
 * import { useSocket } from './hooks/useSocket';
 * import * as WatchTogether from './api/watch-together-api';
 * 
 * export function WatchTogetherRoom() {
 *   const socket = useSocket();
 *   const [roomId] = useParams();
 *   const [isController, setIsController] = useState(false);
 *   
 *   useEffect(() => {
 *     // Join room
 *     WatchTogether.joinWatchRoom(socket, roomId)
 *       .then((resp) => {
 *         setIsController(resp.isController);
 *       });
 *     
 *     // Listen for control events
 *     socket.on('watch-together:control', (data) => {
 *       applyControlAction(data.action);
 *     });
 *     
 *     return () => {
 *       socket.disconnect();
 *     };
 *   }, []);
 *   
 *   const handlePlayClick = async () => {
 *     try {
 *       if (isController) {
 *         await WatchTogether.emitPlay(socket, roomId);
 *       } else {
 *         await WatchTogether.emitRequestControl(socket, roomId);
 *       }
 *     } catch (err) {
 *       console.error('Play failed:', err);
 *     }
 *   };
 *   
 *   return (
 *     <div>
 *       <video ref={videoRef} />
 *       <button onClick={handlePlayClick}>Play</button>
 *     </div>
 *   );
 * }
 */

/**
 * EXAMPLE: Chrome Extension Integration
 * 
 * // extension/background.js
 * import * as WatchTogether from './api/watch-together-api';
 * 
 * const socket = io('http://localhost:4000', {
 *   auth: { token: extensionToken }
 * });
 * 
 * chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
 *   if (message.type === 'roomId') {
 *     WatchTogether.joinWatchRoom(socket, message.roomId);
 *   }
 * });
 * 
 * socket.on('watch-together:control', (data) => {
 *   chrome.tabs.query({ active: true }, (tabs) => {
 *     chrome.tabs.sendMessage(tabs[0].id, {
 *       type: 'executeControl',
 *       action: data.action
 *     });
 *   });
 * });
 * 
 * // extension/content-script.js
 * chrome.runtime.onMessage.addListener((message) => {
 *   if (message.type === 'executeControl') {
 *     const { action } = message;
 *     const player = document.querySelector('video');
 *     
 *     if (action.type === 'PLAY') player.play();
 *     if (action.type === 'PAUSE') player.pause();
 *     if (action.type === 'SEEK') player.currentTime = action.time;
 *   }
 * });
 */

export default {
  WATCH_TOGETHER_EVENTS,
  CONTROL_ACTION_TYPES,
  joinWatchRoom,
  emitReady,
  emitOffer,
  emitAnswer,
  emitIceCandidate,
  emitControl,
  emitPlay,
  emitPause,
  emitSeek,
  emitRequestControl,
  emitGrantControl,
};
