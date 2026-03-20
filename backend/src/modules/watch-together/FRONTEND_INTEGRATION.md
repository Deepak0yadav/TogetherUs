# Watch Together - Frontend Integration Guide

This guide shows how to integrate Watch Together feature into your React frontend.

---

## Setup

### 1. Copy Event Constants

Create `src/api/watch-together-events.js`:

```javascript
export const WATCH_EVENTS = {
  // Rooms
  JOIN_ROOM: 'watch-together:join-room',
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

export const CONTROL_ACTIONS = {
  PLAY: 'PLAY',
  PAUSE: 'PAUSE',
  SEEK: 'SEEK',
};
```

### 2. Create Socket Hook

Use your existing `useSocket` hook or create one:

```javascript
// src/hooks/useSocket.js
import { useContext } from 'react';
import { SocketContext } from '../context/SocketContext';

export function useSocket() {
  const socket = useContext(SocketContext);
  if (!socket) {
    throw new Error('useSocket must be used within SocketProvider');
  }
  return socket;
}
```

---

## Component - MovieRoom

### Full Implementation

```jsx
// src/components/MovieRoom.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useSocket } from '../hooks/useSocket';
import { WATCH_EVENTS, CONTROL_ACTIONS } from '../api/watch-together-events';

export function MovieRoom() {
  const socket = useSocket();
  const { roomId } = useParams();
  const videoRef = useRef(null);

  // State
  const [hasJoined, setHasJoined] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [isController, setIsController] = useState(false);
  const [users, setUsers] = useState([]);
  const [currentController, setCurrentController] = useState(null);
  const [allReady, setAllReady] = useState(false);
  const [error, setError] = useState(null);

  // WebRTC
  const peerConnectionRef = useRef(null);

  // ============================================
  // JOIN ROOM
  // ============================================

  const joinRoom = useCallback(async () => {
    try {
      await new Promise((resolve) => {
        socket.emit(
          WATCH_EVENTS.JOIN_ROOM,
          { roomId },
          (response) => {
            if (response.error) {
              setError(response.error);
              resolve();
              return;
            }

            setIsHost(response.isHost);
            setIsController(response.isController);
            setUsers(response.users);
            setCurrentController(response.controller);
            setHasJoined(true);
            resolve();
          }
        );
      });
    } catch (err) {
      setError(err.message);
    }
  }, [socket, roomId]);

  // ============================================
  // READY SYSTEM
  // ============================================

  const markReady = useCallback(async () => {
    try {
      await new Promise((resolve) => {
        socket.emit(
          WATCH_EVENTS.READY,
          { roomId },
          (response) => {
            if (!response.error && response.allReady) {
              setAllReady(true);
              // Start playback
              videoRef.current?.play();
            }
            resolve();
          }
        );
      });
    } catch (err) {
      console.error('Ready error:', err);
    }
  }, [socket, roomId]);

  // ============================================
  // CONTROL EVENTS
  // ============================================

  const sendControl = useCallback(
    (actionType, time) => {
      if (!isController) {
        console.warn('Not controller - use requestControl instead');
        return;
      }

      const action = { type: actionType };
      if (time !== undefined) action.time = time;

      socket.emit(WATCH_EVENTS.CONTROL, { roomId, action }, (response) => {
        if (response?.error) {
          console.error('Control rejected:', response.error);
        }
      });
    },
    [socket, roomId, isController]
  );

  const handlePlay = useCallback(() => {
    sendControl(CONTROL_ACTIONS.PLAY, videoRef.current?.currentTime);
  }, [sendControl]);

  const handlePause = useCallback(() => {
    sendControl(CONTROL_ACTIONS.PAUSE, videoRef.current?.currentTime);
  }, [sendControl]);

  const handleSeek = useCallback((time) => {
    sendControl(CONTROL_ACTIONS.SEEK, time);
  }, [sendControl]);

  // ============================================
  // PERMISSION MANAGEMENT
  // ============================================

  const requestControl = useCallback(async () => {
    await new Promise((resolve) => {
      socket.emit(WATCH_EVENTS.REQUEST_CONTROL, { roomId }, (response) => {
        if (response?.error) {
          setError(response.error);
        }
        resolve();
      });
    });
  }, [socket, roomId]);

  const grantControl = useCallback(
    (userSocketId) => {
      if (!isHost) {
        console.warn('Only host can grant control');
        return;
      }

      socket.emit(
        WATCH_EVENTS.GRANT_CONTROL,
        { roomId, userSocketId },
        (response) => {
          if (response?.error) {
            setError(response.error);
          }
        }
      );
    },
    [socket, roomId, isHost]
  );

  // ============================================
  // EVENT LISTENERS
  // ============================================

  useEffect(() => {
    if (!socket || !hasJoined) return;

    // User joined
    socket.on(WATCH_EVENTS.USER_JOINED, (data) => {
      setUsers(data.users || []);
      console.log('User joined:', data);
    });

    // All ready - start playback
    socket.on(WATCH_EVENTS.ALL_READY, () => {
      setAllReady(true);
      videoRef.current?.play();
    });

    // Control event received
    socket.on(WATCH_EVENTS.CONTROL, (data) => {
      const { action } = data;
      applyControlAction(action);
    });

    // Control permission updated
    socket.on(WATCH_EVENTS.CONTROL_UPDATED, (data) => {
      setCurrentController(data.controller);
      setIsController(data.controller === socket.id);
      console.log('Controller updated:', data);
    });

    // Control request (host only)
    socket.on(WATCH_EVENTS.CONTROL_REQUEST_RECEIVED, (data) => {
      console.log('Control request from:', data.requestFrom);
      // Show UI to host for accepting/rejecting
      // showControlRequestUI(data.requestFrom);
    });

    // User left
    socket.on(WATCH_EVENTS.USER_LEFT, (data) => {
      setUsers(data.users || []);
      if (data.controller) setCurrentController(data.controller);
      console.log('User left:', data);
    });

    // WebRTC - Offer
    socket.on(WATCH_EVENTS.OFFER, async (data) => {
      await handleWebRTCOffer(data);
    });

    // WebRTC - Answer
    socket.on(WATCH_EVENTS.ANSWER, async (data) => {
      await handleWebRTCAnswer(data);
    });

    // WebRTC - ICE Candidate
    socket.on(WATCH_EVENTS.ICE_CANDIDATE, async (data) => {
      await handleICECandidate(data);
    });

    return () => {
      socket.off(WATCH_EVENTS.USER_JOINED);
      socket.off(WATCH_EVENTS.ALL_READY);
      socket.off(WATCH_EVENTS.CONTROL);
      socket.off(WATCH_EVENTS.CONTROL_UPDATED);
      socket.off(WATCH_EVENTS.CONTROL_REQUEST_RECEIVED);
      socket.off(WATCH_EVENTS.USER_LEFT);
      socket.off(WATCH_EVENTS.OFFER);
      socket.off(WATCH_EVENTS.ANSWER);
      socket.off(WATCH_EVENTS.ICE_CANDIDATE);
    };
  }, [socket, hasJoined]);

  // ============================================
  // PLAYBACK CONTROL
  // ============================================

  const applyControlAction = (action) => {
    if (!videoRef.current) return;

    switch (action.type) {
      case CONTROL_ACTIONS.PLAY:
        videoRef.current.play();
        break;
      case CONTROL_ACTIONS.PAUSE:
        videoRef.current.pause();
        break;
      case CONTROL_ACTIONS.SEEK:
        videoRef.current.currentTime = action.time;
        break;
      default:
        break;
    }
  };

  // ============================================
  // WEBRTC HANDLERS
  // ============================================

  const handleWebRTCOffer = async (data) => {
    try {
      if (!peerConnectionRef.current) {
        initPeerConnection();
      }

      await peerConnectionRef.current.setRemoteDescription(
        new RTCSessionDescription(data.data)
      );

      const answer = await peerConnectionRef.current.createAnswer();
      await peerConnectionRef.current.setLocalDescription(answer);

      socket.emit(WATCH_EVENTS.ANSWER, {
        roomId,
        data: { type: 'answer', sdp: answer.sdp },
      });
    } catch (err) {
      console.error('WebRTC offer error:', err);
    }
  };

  const handleWebRTCAnswer = async (data) => {
    try {
      if (peerConnectionRef.current) {
        await peerConnectionRef.current.setRemoteDescription(
          new RTCSessionDescription(data.data)
        );
      }
    } catch (err) {
      console.error('WebRTC answer error:', err);
    }
  };

  const handleICECandidate = async (data) => {
    try {
      if (peerConnectionRef.current && data.data.candidate) {
        await peerConnectionRef.current.addIceCandidate(
          new RTCIceCandidate(data.data)
        );
      }
    } catch (err) {
      console.error('ICE candidate error:', err);
    }
  };

  const initPeerConnection = () => {
    const config = {
      iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }],
    };

    peerConnectionRef.current = new RTCPeerConnection(config);

    peerConnectionRef.current.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit(WATCH_EVENTS.ICE_CANDIDATE, {
          roomId,
          data: event.candidate,
        });
      }
    };

    peerConnectionRef.current.ontrack = (event) => {
      if (videoRef.current) {
        videoRef.current.srcObject = event.streams[0];
      }
    };
  };

  // ============================================
  // INITIAL SETUP
  // ============================================

  useEffect(() => {
    if (!hasJoined) {
      joinRoom();
    }
  }, [hasJoined, joinRoom]);

  // ============================================
  // RENDER
  // ============================================

  if (error) {
    return <div className="error">{error}</div>;
  }

  if (!hasJoined) {
    return <div className="loading">Joining room...</div>;
  }

  return (
    <div className="movie-room">
      <div className="video-container">
        <video ref={videoRef} controls={false} style={{ width: '100%' }} />
      </div>

      <div className="controls">
        <button onClick={handlePlay} disabled={!isController}>
          Play
        </button>
        <button onClick={handlePause} disabled={!isController}>
          Pause
        </button>

        {!isController && (
          <button onClick={requestControl}>Request Control</button>
        )}

        {isController && (
          <span className="badge">You have control</span>
        )}
      </div>

      <div className="info">
        <p>Host: {isHost ? 'Yes' : 'No'}</p>
        <p>Controller: {currentController === socket?.id ? 'You' : 'Other user'}</p>
        <p>Users: {users.length}/2</p>
        <p>Status: {allReady ? 'Ready' : 'Waiting for all users...'}</p>
        {allReady && !isHost && (
          <button onClick={markReady} style={{ marginTop: '10px' }}>
            Mark Ready
          </button>
        )}
      </div>
    </div>
  );
}
```

### Styling

```css
/* src/styles/MovieRoom.css */
.movie-room {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;
}

.video-container {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #000;
  border-radius: 8px;
  overflow: hidden;
}

.video-container video {
  width: 100%;
  height: 100%;
}

.controls {
  display: flex;
  gap: 10px;
  justify-content: center;
  padding: 10px;
  background: #f5f5f5;
  border-radius: 8px;
}

.controls button {
  padding: 8px 16px;
  border: none;
  border-radius: 4px;
  background: #007bff;
  color: white;
  cursor: pointer;
  font-weight: bold;
  transition: opacity 0.2s;
}

.controls button:hover:not(:disabled) {
  opacity: 0.8;
}

.controls button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.controls .badge {
  padding: 8px 16px;
  background: #28a745;
  color: white;
  border-radius: 4px;
  font-weight: bold;
}

.info {
  padding: 15px;
  background: #f9f9f9;
  border-radius: 8px;
  border-left: 4px solid #007bff;
}

.info p {
  margin: 5px 0;
  font-size: 14px;
  color: #666;
}
```

---

## Integration into Existing Movie Room

If you already have a movie room component, add:

```jsx
import { WATCH_EVENTS } from '../api/watch-together-events';

function MovieRoom() {
  // ... existing code

  // Add this to your useEffect hooks:
  useEffect(() => {
    socket.on(WATCH_EVENTS.CONTROL, (data) => {
      applyControl(data.action);  // Your existing sync function
    });
  }, [socket]);

  // Add buttons for control:
  return (
    <>
      {/* Existing video player */}
      <video ref={videoRef} {...props} />

      {/* Add watch together controls */}
      {isWatchTogetherMode && (
        <div className="watch-together-controls">
          <button onClick={() => sendControl('PLAY')}>
            Play for Others
          </button>
          <button onClick={() => sendControl('PAUSE')}>
            Pause for Others
          </button>
        </div>
      )}
    </>
  );
}
```

---

## Using with Existing Watch Mode

The Watch Together feature works alongside your existing watch mode:

```jsx
// src/components/WatchMode.jsx
import { MovieRoom } from './MovieRoom';
import { WATCH_EVENTS } from '../api/watch-together-events';

export function WatchMode() {
  const [mode, setMode] = useState('normal'); // 'normal' or 'watch-together'

  if (mode === 'watch-together') {
    return <MovieRoom />;
  }

  // ... existing watch mode
}
```

---

## Permission UI (For Host)

```jsx
// src/components/ControlRequestUI.jsx
import { useState } from 'react';
import { useSocket } from '../hooks/useSocket';
import { WATCH_EVENTS } from '../api/watch-together-events';

export function ControlRequestUI({ roomId, requestFrom, onClose }) {
  const socket = useSocket();
  const [handled, setHandled] = useState(false);

  const grant = () => {
    socket.emit(WATCH_EVENTS.GRANT_CONTROL, {
      roomId,
      userSocketId: requestFrom,
    });
    setHandled(true);
    onClose();
  };

  if (handled) return null;

  return (
    <div className="control-request-modal">
      <div className="modal-content">
        <p>User wants to control playback</p>
        <div className="modal-buttons">
          <button className="btn-grant" onClick={grant}>
            Grant
          </button>
          <button className="btn-deny" onClick={onClose}>
            Deny
          </button>
        </div>
      </div>
    </div>
  );
}
```

---

## Environment Setup

Add to `.env`:

```env
REACT_APP_BACKEND_URL=http://localhost:4000
REACT_APP_SOCKET_PATH=/socket.io
```

Use in code:

```javascript
const socket = io(process.env.REACT_APP_BACKEND_URL, {
  path: process.env.REACT_APP_SOCKET_PATH,
});
```

---

## Error Handling

```jsx
const [error, setError] = useState(null);

useEffect(() => {
  socket.on(WATCH_EVENTS.ERROR, (data) => {
    setError(data.message);
    setTimeout(() => setError(null), 3000);
  });
}, [socket]);

if (error) {
  return <div className="error-toast">{error}</div>;
}
```

---

## Testing in React

```jsx
// __tests__/MovieRoom.test.jsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MovieRoom } from '../MovieRoom';
import { io } from 'socket.io-client';

jest.mock('socket.io-client');

describe('MovieRoom', () => {
  let mockSocket;

  beforeEach(() => {
    mockSocket = {
      emit: jest.fn(),
      on: jest.fn(),
      off: jest.fn(),
    };
    io.mockReturnValue(mockSocket);
  });

  it('joins room on mount', () => {
    render(<MovieRoom />);
    expect(mockSocket.emit).toHaveBeenCalledWith('watch-together:join-room', {});
  });

  it('sends control event on button click', async () => {
    render(<MovieRoom />);
    const button = screen.getByText('Play');
    await userEvent.click(button);
    expect(mockSocket.emit).toHaveBeenCalledWith('watch-together:control', {});
  });
});
```

---

## Debugging

Add to your React DevTools:

```javascript
// In browser console
socket.on('watch-together:*', (data) => {
  console.log('[Watch Together]', data);
});
```

---

## Next Steps

1. Copy event constants to frontend
2. Implement MovieRoom component
3. Add to your routing
4. Test with 2 browser windows
5. Integrate Chrome extension
6. Deploy!
