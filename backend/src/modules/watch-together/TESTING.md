# Watch Together - Testing Guide

This guide helps you test the Watch Together feature during development.

---

## Prerequisites

- Backend running: `npm run dev` in `backend/` folder
- Socket.io connection working
- Authentication configured

---

## Test Scenarios

### Test 1: Basic Room Join

**Goal:** Verify first user becomes host and controller

**Steps:**
1. Open DevTools console in browser 1
2. Connect to backend and emit:
   ```javascript
   socket.emit('watch-together:join-room', 
     { roomId: 'test-room-1' }, 
     (response) => console.log('Response:', response)
   );
   ```
3. Expected response:
   ```javascript
   {
     ok: true,
     isHost: true,
     isController: true,
     controller: "socket-id-1",
     users: ["socket-id-1"]
   }
   ```

**Pass Criteria:** Response shows `isHost: true` and `isController: true`

---

### Test 2: Second User Joins

**Goal:** Verify second user joins as viewer, role assignment

**Steps:**
1. From Test 1, keep browser 1 connected
2. Open DevTools in browser 2 and emit same event with same roomId
3. Browser 2 should receive:
   ```javascript
   {
     ok: true,
     isHost: false,
     isController: false,
     controller: "socket-id-1",
     users: ["socket-id-1", "socket-id-2"]
   }
   ```
4. Browser 1 should receive user-joined event:
   ```javascript
   socket.on('watch-together:user-joined', (data) => {
     console.log('User joined:', data);
     // Output:
     // {
     //   userId: "socket-id-2",
     //   isHost: false,
     //   controller: "socket-id-1",
     //   userCount: 2
     // }
   });
   ```

**Pass Criteria:**
- Browser 2 gets `isController: false`
- Browser 1 gets `user-joined` event
- Both see 2 users in room

---

### Test 3: Room Full (3rd User Rejected)

**Goal:** Verify max 2 users enforced

**Steps:**
1. Have browsers 1 & 2 in same room (from Test 2)
2. Open browser 3 and try to join same roomId
3. Browser 3 should receive error:
   ```javascript
   {
     error: "Room is full (max 2 users)"
   }
   ```

**Pass Criteria:** Browser 3 rejected with capacity error

---

### Test 4: Ready System

**Goal:** Verify synchronized ready signal

**Steps:**
1. Have browsers 1 & 2 in room
2. Both browsers emit ready:
   ```javascript
   socket.emit('watch-together:ready', { roomId: 'test-room-1' }, (cb) => {
     console.log('Ready response:', cb);
   });
   ```
3. Final emitter should get `allReady: true`
4. Both should receive broadcast:
   ```javascript
   socket.on('watch-together:all-ready', (data) => {
     console.log('All ready!', data);  // { roomId, timestamp }
   });
   ```

**Pass Criteria:**
- Ready responses received
- Both get `all-ready` event
- Event has timestamp

---

### Test 5: Playback Control (PLAY)

**Goal:** Verify only controller can send control

**Browser 1 (Controller):**
```javascript
socket.emit('watch-together:control', {
  roomId: 'test-room-1',
  action: { type: 'PLAY' }
}, (response) => {
  console.log('Control response:', response);  // Should be { ok: true }
});
```

**Browser 2 (Non-Controller) - should receive:**
```javascript
socket.on('watch-together:control', (data) => {
  console.log('Control received:', data);
  // {
  //   roomId: 'test-room-1',
  //   action: {
  //     type: 'PLAY',
  //     initiatedBy: 'socket-id-1',
  //     timestamp: 1234567890
  //   }
  // }
});
```

**Pass Criteria:**
- Controller gets `ok: true`
- Non-controller receives broadcast
- Event includes timestamp and initiator

---

### Test 6: Control Rejection (Non-Controller)

**Goal:** Verify non-controller cannot send control

**Browser 2 (Non-Controller) - send:**
```javascript
socket.emit('watch-together:control', {
  roomId: 'test-room-1',
  action: { type: 'PAUSE' }
}, (response) => {
  console.log('Response:', response);
  // Expected: { error: "Only controller can send control events" }
});
```

**Pass Criteria:** Non-controller rejected with permission error

---

### Test 7: SEEK Action with Time

**Goal:** Verify SEEK action includes time data

**Browser 1 (Controller):**
```javascript
socket.emit('watch-together:control', {
  roomId: 'test-room-1',
  action: { type: 'SEEK', time: 45.5 }
}, (response) => {
  console.log('Seek sent:', response);
});

// Listen for own broadcast
socket.on('watch-together:control', (data) => {
  console.log('Seek broadcast:', data);
  // {
  //   roomId: 'test-room-1',
  //   action: {
  //     type: 'SEEK',
  //     time: 45.5,
  //     initiatedBy: 'socket-id-1',
  //     timestamp: 1234567890
  //   }
  // }
});
```

**Pass Criteria:**
- Action received with exact time value
- Time preserved in broadcast

---

### Test 8: Control Request

**Goal:** Verify permission request flow

**Browser 2 (Non-Controller):**
```javascript
socket.emit('watch-together:request-control', 
  { roomId: 'test-room-1' }, 
  (response) => {
    console.log('Request sent:', response);  // { ok: true }
  }
);
```

**Browser 1 (Host) - should receive:**
```javascript
socket.on('watch-together:control-request-received', (data) => {
  console.log('Control request:', data);
  // {
  //   roomId: 'test-room-1',
  //   requestFrom: 'socket-id-2',
  //   currentController: 'socket-id-1'
  // }
});
```

**Pass Criteria:**
- Browser 2 gets `ok: true`
- Browser 1 (host) receives request
- Request includes requester ID and current controller

---

### Test 9: Grant Control

**Goal:** Verify host can grant control and broadcast update

**Browser 1 (Host) - send:**
```javascript
socket.emit('watch-together:grant-control', {
  roomId: 'test-room-1',
  userSocketId: 'socket-id-2'  // Grant to Browser 2
}, (response) => {
  console.log('Grant response:', response);  // { ok: true }
});
```

**Both browsers - should receive:**
```javascript
socket.on('watch-together:control-updated', (data) => {
  console.log('Control updated:', data);
  // {
  //   roomId: 'test-room-1',
  //   controller: 'socket-id-2',
  //   grantedBy: 'socket-id-1',
  //   timestamp: 1234567890
  // }
});
```

**Verification:**
- Try sending control from Browser 2 (should work now)
- Try sending control from Browser 1 (should be rejected)

**Pass Criteria:**
- Grant succeeds with `ok: true`
- Both get control-updated event
- New controller can send control events

---

### Test 10: Non-Host Cannot Grant

**Goal:** Verify only host can grant control

**Browser 2 (Non-Host) - send:**
```javascript
socket.emit('watch-together:grant-control', {
  roomId: 'test-room-1',
  userSocketId: 'socket-id-1'
}, (response) => {
  console.log('Response:', response);
  // Expected: { error: "Only host can grant control" }
});
```

**Pass Criteria:** Non-host rejected with permission error

---

### Test 11: Host Disconnection

**Goal:** Verify new host assigned when original host leaves

**Setup:**
- Browser 1 (host) & Browser 2 (user) in room

**Steps:**
1. Browser 1: `socket.disconnect()`
2. Browser 2 should receive:
   ```javascript
   socket.on('watch-together:user-left', (data) => {
     console.log('User left:', data);
     // {
     //   userId: 'socket-id-1',
     //   roomId: 'test-room-1',
     //   host: 'socket-id-2',  // NEW HOST!
     //   controller: 'socket-id-2',
     //   userCount: 1
     // }
   });
   ```

**Pass Criteria:**
- Browser 2 becomes new host
- Controller reassigned to new host
- Browser 2 can now grant control

---

### Test 12: Controller Disconnection

**Goal:** Verify controller role reassigned to host on disconnect

**Setup:**
- Browser 1 (host) & Browser 2 (controller)

**Steps:**
1. Browser 2: `socket.disconnect()`
2. Browser 1 should receive:
   ```javascript
   socket.on('watch-together:user-left', (data) => {
     console.log('User left:', data);
     // controller is reassigned to host
     // {
     //   userId: 'socket-id-2',
     //   roomId: 'test-room-1',
     //   controller: 'socket-id-1',  // Host
     //   host: 'socket-id-1',
     //   userCount: 1
     // }
   });
   ```

**Pass Criteria:**
- Controller role returned to host
- Host can send control again

---

### Test 13: WebRTC Offer/Answer Relay

**Goal:** Verify signaling messages relayed correctly

**Browser 1 - send offer:**
```javascript
socket.emit('watch-together:offer', {
  roomId: 'test-room-1',
  data: { type: 'offer', sdp: 'v=0\r\n...' }
});
```

**Browser 2 - should receive:**
```javascript
socket.on('watch-together:offer', (data) => {
  console.log('Offer received:', data);
  // {
  //   from: 'socket-id-1',
  //   data: { type: 'offer', sdp: '...' }
  // }
});
```

**Browser 2 - send answer:**
```javascript
socket.emit('watch-together:answer', {
  roomId: 'test-room-1',
  data: { type: 'answer', sdp: 'v=0\r\n...' }
});
```

**Browser 1 - should receive:**
```javascript
socket.on('watch-together:answer', (data) => {
  console.log('Answer received:', data);
  // { from: 'socket-id-2', data: { type: 'answer', ... } }
});
```

**Pass Criteria:**
- Offer relayed with sender ID
- Answer relayed with sender ID
- SDP data preserved

---

### Test 14: ICE Candidates

**Goal:** Verify ICE candidates relayed

**Browser 1 - emit candidates:**
```javascript
socket.emit('watch-together:ice-candidate', {
  roomId: 'test-room-1',
  data: {
    candidate: 'candidate:...',
    sdpMLineIndex: 0,
    sdpMid: 'video'
  }
});
```

**Browser 2 - receive:**
```javascript
socket.on('watch-together:ice-candidate', (data) => {
  console.log('ICE candidate:', data);
  // { from: 'socket-id-1', data: { candidate, sdpMLineIndex, sdpMid } }
});
```

**Pass Criteria:** Candidate data preserved and forwarded

---

### Test 15: Empty Room Deletion

**Goal:** Verify room deleted when empty

**Setup:**
- Browser 1 alone in room

**Steps:**
1. Browser 1: `socket.disconnect()`
2. Check backend logs - should see:
   ```
   [Watch Together] Room test-room-1 deleted (no users remaining)
   ```
3. Try to join same room again
4. New user becomes host (not rejoining old room)

**Pass Criteria:**
- Backend logs deletion
- New user is host (not previous roles)

---

## Console Testing Script

Copy-paste into browser console to test automatically:

```javascript
const TEST_ROOM = 'test-auto-' + Date.now();

async function testJoinRoom() {
  return new Promise((resolve) => {
    socket.emit('watch-together:join-room', 
      { roomId: TEST_ROOM }, 
      (resp) => {
        console.log('✓ Join room:', resp.ok ? 'PASS' : 'FAIL');
        resolve(resp);
      }
    );
  });
}

async function testReady() {
  return new Promise((resolve) => {
    socket.emit('watch-together:ready', 
      { roomId: TEST_ROOM }, 
      (resp) => {
        console.log('✓ Ready:', resp.ok ? 'PASS' : 'FAIL');
        resolve(resp);
      }
    );
  });
}

async function testControl() {
  return new Promise((resolve) => {
    socket.emit('watch-together:control', 
      { roomId: TEST_ROOM, action: { type: 'PLAY' } }, 
      (resp) => {
        console.log('✓ Control:', resp.ok ? 'PASS' : 'FAIL');
        resolve(resp);
      }
    );
  });
}

async function runTests() {
  console.log('Starting Watch Together tests...\n');
  await testJoinRoom();
  await testReady();
  await testControl();
  console.log('\nTests complete!');
}

runTests();
```

---

## Backend Logging

Watch for these logs in backend console:

```
[Watch Together] User [socketId] joined room [roomId]. Users: 1
[Watch Together] All users ready in room [roomId]
[Watch Together] Control event PLAY in room [roomId]
[Watch Together] Control granted to [socketId] in room [roomId]
[Watch Together] User [socketId] left room [roomId]. Remaining: 0
[Watch Together] Room [roomId] deleted (no users remaining)
```

If you see these, feature is working!

---

## Common Issues

### Issue: "Invalid room" error on emit

**Cause:** Not in room yet
**Fix:** Call `join-room` first

### Issue: Non-controller can send control

**Cause:** Controller validation not working
**Fix:** Check `isController()` in room manager

### Issue: Events not received

**Cause:** Socket not in correct namespace
**Fix:** Verify using `socket.to(`watch-together:${roomId}`)`

### Issue: Room not deleted after disconnect

**Cause:** User cleanup not called
**Fix:** Check socket disconnect handler registered

---

## Postman/Insomnia Testing

If using Mock WebSocket plugin:

```javascript
// Event name
watch-together:join-room

// Payload
{
  "roomId": "test-room-123"
}

// Expect response
{
  "ok": true,
  "isHost": true,
  "users": ["socket-id"]
}
```

---

## Production Testing Checklist

- [ ] 2+ users can join same room
- [ ] Controls sync across clients
- [ ] Non-controller rejected
- [ ] Host can grant control
- [ ] Host reassigned on disconnect
- [ ] Room deleted when empty
- [ ] WebRTC signaling works
- [ ] Chrome extension can join room
- [ ] All control actions (PLAY, PAUSE, SEEK) broadcast
- [ ] No memory leaks after 100+ room joins/leaves
