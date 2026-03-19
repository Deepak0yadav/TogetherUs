# Watch Together Feature - Backend Documentation

## Overview

The Watch Together feature enables couples to watch content together in real-time with synchronized playback control. One user (host) shares their screen, and another user watches the stream. Both can control playback (Play, Pause, Seek) through their respective clients.

**Key Components:**
- **Room Management**: Handle user sessions and roles
- **WebRTC Signaling**: Facilitate P2P screen sharing
- **Control System**: Manage playback actions across clients
- **Permission System**: Host manages who can control playback
- **Chrome Extension Support**: Enable Netflix player automation

---

## Architecture

### Room System

Each watch together session operates in an isolated room:

```
Room Structure:
{
  [roomId]: {
    host: socketId,           // First user to join
    controller: socketId,      // Current user with control
    users: [socketId],         // All users in room
    readyUsers: [socketId],    // Users marked as ready
    createdAt: timestamp
  }
}
```

**Rules:**
- Maximum 2 users per room
- First joiner becomes host and controller
- Only controller can send control commands
- Host can grant/revoke control

---

## Event Flow

### 1. Joining a Watch Together Room

**Client sends:**
```javascript
socket.emit('watch-together:join-room', { roomId }, (response) => {
  // response: { ok, isHost, isController, controller, users }
});
```

**Backend broadcasts:**
- To joining user: Emits confirmation with role info
- To room: Emits `watch-together:user-joined` event
- To room: Emits `watch-together:room-joined` with full room state

**Implementation:**
```javascript
// File: modules/watch-together/handlers.js
socket.on('watch-together:join-room', (data, callback) => {
  const { roomId } = data;
  const roomState = watchTogetherRoomManager.joinRoom(roomId, socket.id);
  socket.join(`watch-together:${roomId}`);
  socket.watchTogetherRoomId = roomId;
  
  callback?.({ ok: true, isHost: roomState.isHost, ... });
  socket.to(`watch-together:${roomId}`).emit('watch-together:user-joined', {...});
});
```

---

### 2. Ready System (Synchronized Start)

Before playback begins, users signal readiness to ensure synchronized start.

**Client sends:**
```javascript
socket.emit('watch-together:ready', { roomId }, (response) => {
  // response: { ok, allReady }
});
```

**Backend logic:**
- Tracks which users have marked ready
- When all users ready: Emits `watch-together:all-ready` to entire room
- Clears ready state for next sync cycle

**Example:**
```javascript
socket.on('watch-together:ready', (data, callback) => {
  const allReady = watchTogetherRoomManager.markReady(roomId, socket.id);
  if (allReady) {
    io.to(`watch-together:${roomId}`).emit('watch-together:all-ready', {...});
  }
});
```

---

### 3. WebRTC Signaling

Backend acts as relay for WebRTC connection establishment.

**Signaling Events:**

#### Offer
```javascript
socket.emit('watch-together:offer', {
  roomId,
  data: { sdp, ... }
});
```
Backend forwards to other users.

#### Answer
```javascript
socket.emit('watch-together:answer', {
  roomId,
  data: { sdp, ... }
});
```
Backend forwards to other users.

#### ICE Candidate
```javascript
socket.emit('watch-together:ice-candidate', {
  roomId,
  data: { candidate, sdpMLineIndex, sdpMid }
});
```
Backend forwards to other users (can be batched).

**Backend Implementation:**
```javascript
socket.on('watch-together:offer', (data) => {
  const { roomId, data: offerData } = data;
  socket.to(`watch-together:${roomId}`).emit('watch-together:offer', {
    from: socket.id,
    data: offerData,
  });
});
```

---

### 4. Control System (Main Feature)

The core feature enabling synchronized playback control.

**Available Actions:**
- `PLAY`: Start playback
- `PAUSE`: Pause playback
- `SEEK`: Jump to specific time

**Client sends:**
```javascript
socket.emit('watch-together:control', {
  roomId,
  action: {
    type: 'PLAY' | 'PAUSE' | 'SEEK',
    time: 123.45  // Optional, for SEEK and tracking
  }
}, (response) => {
  // response: { ok } or { error }
});
```

**Backend validation:**
1. User must be in room
2. User must have controller role
3. Action must be valid type

**Broadcast:**
If valid, emits to all in room (including extension):
```javascript
io.to(`watch-together:${roomId}`).emit('watch-together:control', {
  roomId,
  action: {
    type: 'PLAY',
    initiatedBy: userId,
    timestamp: Date.now(),
    time: 123.45
  }
});
```

**Implementation:**
```javascript
socket.on('watch-together:control', (data, callback) => {
  const { roomId, action } = data;
  
  // Validation
  if (!watchTogetherRoomManager.isController(roomId, socket.id)) {
    return callback?.({ error: 'Only controller can send control events' });
  }
  
  // Broadcast to room
  io.to(`watch-together:${roomId}`).emit('watch-together:control', {
    roomId,
    action: { ...action, initiatedBy: socket.id, timestamp: Date.now() }
  });
  
  callback?.({ ok: true });
});
```

---

### 5. Permission System

Host manages control permissions.

#### Request Control
```javascript
socket.emit('watch-together:request-control', { roomId }, (response) => {
  // response: { ok } or { error }
});
```

Backend sends to host only:
```javascript
io.to(room.host).emit('watch-together:control-request-received', {
  roomId,
  requestFrom: userId,
  currentController: room.controller
});
```

#### Grant Control
```javascript
socket.emit('watch-together:grant-control', {
  roomId,
  userSocketId: targetUserId
}, (response) => {
  // response: { ok } or { error }
});
```

**Validation:**
- Requester must be host
- Target user must be in room

**Broadcast update to entire room:**
```javascript
io.to(`watch-together:${roomId}`).emit('watch-together:control-updated', {
  roomId,
  controller: userSocketId,
  grantedBy: socket.id,
  timestamp: Date.now()
});
```

---

### 6. Disconnection Handling

When user disconnects or leaves room:

**Logic:**
1. Remove user from room's users array
2. Remove user from ready users array
3. If user is host and others exist:
   - Assign new host (first remaining user)
4. If user is controller:
   - Assign controller = host
5. If room empty → delete room

**Broadcast to remaining users:**
```javascript
io.to(`watch-together:${roomId}`).emit('watch-together:user-left', {
  userId,
  roomId,
  host: updatedRoom.host,
  controller: updatedRoom.controller,
  userCount: updatedRoom.users.length
});
```

---

## Module Structure

### Directory: `backend/src/modules/watch-together/`

```
watch-together/
├── index.js           # Module exports
├── events.js          # Event constants and control actions
├── room-manager.js    # Room state and permission logic
└── handlers.js        # Socket event handlers
```

### File Details

#### `events.js`
Centralized event names and constants:
```javascript
export const EVENTS = {
  JOIN_WATCH_ROOM: 'watch-together:join-room',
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
  CONTROL_UPDATED: 'watch-together:control-updated',
  DISCONNECT: 'disconnect'
};

export const CONTROL_ACTIONS = {
  PLAY: 'PLAY',
  PAUSE: 'PAUSE',
  SEEK: 'SEEK'
};

export const MAX_USERS_PER_ROOM = 2;
```

#### `room-manager.js`
Singleton class managing room state with methods:
- `joinRoom(roomId, socketId)` - Add user to room
- `removeUser(roomId, socketId)` - Remove user, cleanup, reassign roles
- `getRoom(roomId)` - Get room state
- `markReady(roomId, socketId)` - Track ready users
- `grantControl(roomId, hostId, userId)` - Host grants control
- `isController(roomId, socketId)` - Check control permission
- `isUserInRoom(roomId, socketId)` - Check membership
- `getStats()` - Get statistics

#### `handlers.js`
Socket event handlers implementing all features:
- Room join/leave
- Ready system
- WebRTC signaling relay
- Control command validation and broadcast
- Permission management
- Disconnect handling with cleanup

---

## Integration with Existing Codebase

### Socket Initialization
The handlers are registered in `backend/src/socket.js`:

```javascript
import { registerWatchTogetherHandlers } from './modules/watch-together/index.js';

io.on('connection', (socket) => {
  // ... other handlers
  registerWatchTogetherHandlers(io, socket);
});
```

### Authentication
Watch Together handlers receive authenticated socket connections via existing middleware:
```javascript
io.use(socketAuth);  // Existing auth middleware
```

---

## Frontend Integration

### React Component Example
```jsx
import { useSocket } from './hooks/useSocket';
import { EVENTS } from './api/watch-together-events';

export function MovieRoom() {
  const socket = useSocket();
  const [roomId] = useParams();
  
  const joinRoom = () => {
    socket.emit(EVENTS.JOIN_WATCH_ROOM, { roomId }, (response) => {
      if (response.ok) {
        setIsHost(response.isHost);
        setIsController(response.isController);
      }
    });
  };
  
  const sendControl = (action) => {
    socket.emit(EVENTS.CONTROL, {
      roomId,
      action: { type: 'PLAY', time: currentTime }
    });
  };
  
  useEffect(() => {
    socket.on(EVENTS.CONTROL, (data) => {
      const { action } = data;
      executePlaybackAction(action);  // Update video player
    });
  }, []);
  
  return (
    <div>
      <video ref={videoRef} />
      <button onClick={() => sendControl('PLAY')}>Play</button>
      <button onClick={() => sendControl('PAUSE')}>Pause</button>
    </div>
  );
}
```

---

## Chrome Extension Integration

The extension connects as a normal Socket.io client:

```javascript
// extension/background.js
const socket = io('http://localhost:4000', {
  auth: {
    token: chromeStorageToken
  }
});

// Join same room as browser
socket.emit('watch-together:join-room', { roomId }, (response) => {
  console.log('Extension joined room', response);
});

// Listen for control events
socket.on('watch-together:control', (data) => {
  const { action } = data;
  
  // Execute on Netflix player
  if (action.type === 'PLAY') {
    sendMessageToContentScript({ action: 'play' });
  } else if (action.type === 'PAUSE') {
    sendMessageToContentScript({ action: 'pause' });
  } else if (action.type === 'SEEK') {
    sendMessageToContentScript({ action: 'seek', time: action.time });
  }
});
```

---

## Error Handling

### Validation Errors
- Room not found
- Invalid action type
- Unauthorized controller action
- Room at capacity
- User not in room

All errors returned via callback:
```javascript
socket.emit('watch-together:control', data, (response) => {
  if (response.error) {
    console.error('Control failed:', response.error);
  }
});
```

### Logging
All key events logged to console:
```
[Watch Together] User abc123 joined room room-456. Users: 1
[Watch Together] All users ready in room room-456
[Watch Together] Control event PLAY in room room-456
[Watch Together] User abc123 left room room-456. Remaining: 0
[Watch Together] Room room-456 deleted (no users remaining)
```

---

## Testing Workflow

### Test Scenario 1: Basic Join and Ready
1. User A joins room: `roomId="test-room"`
2. Receives: `isHost: true, isController: true`
3. User B joins same room
4. User A receives `user-joined` event
5. Both emit `ready` event
6. Both receive `all-ready` event

### Test Scenario 2: Control Permission
1. Both users ready
2. Controller sends `play` action
3. Both receive `control` event with action
4. Non-controller sends `pause` → gets error

### Test Scenario 3: Permission Transfer
1. Controller requests via `request-control`
2. Host receives `control-request-received` event
3. Host emits `grant-control` with new user
4. All receive `control-updated` event

### Test Scenario 4: Disconnection
1. Host disconnects
2. Other user becomes new host
3. All receive `user-left` event with new host info

---

## Performance Considerations

**Current Limits:**
- 2 users per room (configurable via `MAX_USERS_PER_ROOM`)
- In-memory storage (no persistence)
- No rate limiting on control events

**Scalability:**
For many concurrent rooms, consider:
- Redis for room state persistence
- PostgreSQL for room history
- Rate limiting on control events
- Message queuing for large-scale deployments

---

## Future Enhancements

1. **Timestamps for Sync:** Already included in control events
2. **Room History:** Store past rooms in database
3. **Multiple Streams:** Support >2 users per room
4. **Quality Adaptation:** Bitrate control based on network
5. **Analytics:** Track play/pause/seek events
6. **Persistence:** Save room state across server restarts
7. **Notification System:** Activities like "User requested control"

---

## Configuration

### Room Capacity
Edit `watch-together/events.js`:
```javascript
export const MAX_USERS_PER_ROOM = 2;  // Change to 3, 4, etc.
```

### Event Names
All event names in `watch-together/events.js`:
```javascript
export const EVENTS = {
  JOIN_WATCH_ROOM: 'watch-together:join-room',
  // ... customize as needed
};
```

---

## Troubleshooting

### User can't join room
- Check room capacity (max 2)
- Verify authentication token valid
- Check socket connection status

### Controls not working
- Verify socket is connected
- Check user is controller (request control if needed)
- Verify action type is valid

### WebRTC not connecting
- Check ICE candidates being exchanged
- Verify offer/answer events received
- Check browser console for errors

---

## Security Notes

- All actions validated on backend (no trusting client)
- Only authenticated users can connect (existing auth middleware)
- Only controller can send control commands
- Only host can grant control
- No sensitive data in order/answer/ICE payloads (they pass through other client)

---

## Support

For issues or questions:
1. Check console logs for `[Watch Together]` messages
2. Verify room exists: check RoomManager stats
3. Verify user authenticated
4. Check event names match constants
