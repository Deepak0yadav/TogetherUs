import { useCallback, useEffect, useRef, useState } from 'react';
import { createSession } from '../api/client';
import {
  CONTROL_ACTIONS,
  WATCH_TOGETHER_EVENTS,
  emitControl,
  emitReady,
  grantControl,
  joinWatchTogetherRoom,
  leaveWatchTogetherRoom,
  requestControl,
} from '../api/watchTogether';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const overlayStyle = {
  position: 'fixed',
  inset: 0,
  zIndex: 500,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(0,0,0,0.78)',
  backdropFilter: 'blur(6px)',
};

const panelStyle = {
  background: '#16162a',
  borderRadius: 16,
  padding: 24,
  width: '92%',
  maxWidth: 1080,
  boxShadow: '0 12px 60px rgba(0,0,0,0.7)',
  border: '1px solid rgba(124,58,237,0.28)',
  display: 'grid',
  gap: 18,
};

function getWatchCache(socket) {
  if (!socket) return {};
  if (!socket._watchTogetherCache) {
    socket._watchTogetherCache = {};
  }
  return socket._watchTogetherCache;
}

function formatAction(action) {
  if (!action?.type) return null;
  if (action.type === CONTROL_ACTIONS.SEEK) {
    return `Seek to ${Math.round(action.time || 0)}s`;
  }
  if (action.type === CONTROL_ACTIONS.PLAY) return 'Play';
  if (action.type === CONTROL_ACTIONS.PAUSE) return 'Pause';
  return action.type;
}

function forwardControlToPage(action) {
  if (typeof window === 'undefined' || !action) return;
  window.dispatchEvent(new CustomEvent('together:watch-together-control', { detail: action }));
  window.postMessage(
    {
      source: 'together-watch-together',
      type: 'watch-together:control',
      action,
    },
    '*'
  );
}

function getNetflixWindowFeatures() {
  if (typeof window === 'undefined') {
    return 'popup=yes,width=1280,height=820';
  }

  const width = Math.min(1280, Math.max(960, window.screen.availWidth - 120));
  const height = Math.min(820, Math.max(720, window.screen.availHeight - 120));
  const left = Math.max(40, Math.round((window.screen.availWidth - width) / 2));
  const top = Math.max(40, Math.round((window.screen.availHeight - height) / 2));

  return [
    'popup=yes',
    `width=${width}`,
    `height=${height}`,
    `left=${left}`,
    `top=${top}`,
    'resizable=yes',
    'scrollbars=yes',
  ].join(',');
}

export default function WatchMode({ socket, roomId, onClose }) {
  const watchRoomId = `netflix:${roomId}`;
  const mountedRef = useRef(false);
  const sessionStartedAt = useRef(Date.now());
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingIceCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const hasJoinedRef = useRef(false);

  const [hasJoined, setHasJoined] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [isController, setIsController] = useState(false);
  const [hostId, setHostId] = useState(null);
  const [controllerId, setControllerId] = useState(null);
  const [users, setUsers] = useState([]);
  const [localReady, setLocalReady] = useState(false);
  const [allReady, setAllReady] = useState(false);
  const [pendingControlRequest, setPendingControlRequest] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [seekSeconds, setSeekSeconds] = useState('');
  const [lastActionLabel, setLastActionLabel] = useState(null);
  const [statusMessage, setStatusMessage] = useState('Join the room and open Netflix in a separate window to start watching together.');

  useEffect(() => {
    hasJoinedRef.current = hasJoined;
  }, [hasJoined]);

  const updateCachedRoomState = useCallback(
    (patch) => {
      if (!socket) return;
      const cache = getWatchCache(socket);
      cache[watchRoomId] = {
        ...(cache[watchRoomId] || {}),
        ...patch,
        joined: true,
        socketId: socket.id,
      };
    },
    [socket, watchRoomId]
  );

  const syncRoleState = useCallback(
    (nextHostId, nextControllerId, nextUsers) => {
      setHostId(nextHostId || null);
      setControllerId(nextControllerId || null);
      setUsers(Array.isArray(nextUsers) ? nextUsers : []);
      setIsHost(Boolean(socket?.id && nextHostId === socket.id));
      setIsController(Boolean(socket?.id && nextControllerId === socket.id));
      updateCachedRoomState({
        hostId: nextHostId || null,
        controllerId: nextControllerId || null,
        users: Array.isArray(nextUsers) ? nextUsers : [],
      });
    },
    [socket, updateCachedRoomState]
  );

  const destroyPeerConnection = useCallback((stopLocalStream = false) => {
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;
    pendingIceCandidatesRef.current = [];

    if (stopLocalStream) {
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      setSharing(false);
    }

    setRemoteStream(null);
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
  }, []);

  const flushPendingIceCandidates = useCallback(async () => {
    const pc = peerConnectionRef.current;
    if (!pc || !pc.remoteDescription) return;

    const pending = pendingIceCandidatesRef.current.splice(0);
    for (const candidate of pending) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {
        console.error('[watch-together] queued ice error', error);
      }
    }
  }, []);

  const createPeerConnection = useCallback((receiveOnly = false) => {
    peerConnectionRef.current?.close();

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    if (receiveOnly) {
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket?.emit(WATCH_TOGETHER_EVENTS.ICE_CANDIDATE, {
          roomId: watchRoomId,
          data: event.candidate,
        });
      }
    };
    pc.ontrack = (event) => {
      const [stream] = event.streams || [];
      if (stream) {
        setRemoteStream(stream);
        setStatusMessage('Receiving your partner\'s Netflix stream.');
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setStatusMessage('Watch together stream connected.');
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        setStatusMessage('Stream disconnected. Ask the sharer to start again.');
      }
    };

    peerConnectionRef.current = pc;
    return pc;
  }, [socket, watchRoomId]);

  const offerCurrentShare = useCallback(async () => {
    if (!socket || !localStreamRef.current) return;

    const pc = createPeerConnection(false);
    localStreamRef.current.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current));

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit(WATCH_TOGETHER_EVENTS.OFFER, { roomId: watchRoomId, data: pc.localDescription });
  }, [createPeerConnection, socket, watchRoomId]);

  const hydrateFromCache = useCallback(() => {
    const cached = getWatchCache(socket)[watchRoomId];
    if (!cached || cached.socketId !== socket?.id) return false;

    setHasJoined(Boolean(cached.joined));
    setJoinError(null);
    setHostId(cached.hostId || null);
    setControllerId(cached.controllerId || null);
    setUsers(cached.users || []);
    setIsHost(Boolean(socket?.id && cached.hostId === socket.id));
    setIsController(Boolean(socket?.id && cached.controllerId === socket.id));
    return Boolean(cached.joined);
  }, [socket, watchRoomId]);

  const joinRoom = useCallback(async () => {
    if (!socket || !roomId) return;

    if (hydrateFromCache()) {
      return;
    }

    try {
      const response = await joinWatchTogetherRoom(socket, watchRoomId);
      if (!mountedRef.current) return;

      setHasJoined(true);
      setJoinError(null);
      setLocalReady(false);
      setAllReady(false);
      setStatusMessage(response.isHost
        ? 'You are the host. Share your Netflix browser tab with audio to begin.'
        : 'Joined the Netflix room. Wait for your partner to share the tab.');

      setUsers(response.users || []);
      setHostId(response.isHost ? socket.id : null);
      setControllerId(response.controller || null);
      setIsHost(Boolean(response.isHost));
      setIsController(Boolean(response.isController));
      updateCachedRoomState({
        hostId: response.isHost ? socket.id : null,
        controllerId: response.controller || null,
        users: response.users || [],
      });
    } catch (error) {
      if (!mountedRef.current) return;
      setJoinError(error.message || 'Failed to join Netflix watch room.');
    }
  }, [hydrateFromCache, roomId, socket, syncRoleState, updateCachedRoomState, watchRoomId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!socket || !roomId) return;

    if (socket.connected) {
      joinRoom();
    }

    const handleConnect = () => {
      joinRoom();
    };

    socket.on('connect', handleConnect);
    return () => {
      socket.off('connect', handleConnect);
    };
  }, [joinRoom, roomId, socket]);

  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [sharing]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.play?.().catch(() => {});
    }
  }, [remoteStream]);

  useEffect(() => {
    if (!socket || !hasJoined) return;

    const onRoomJoined = (data) => {
      if (data.roomId !== watchRoomId) return;
      syncRoleState(data.host, data.controller, data.users || []);
      setHasJoined(true);
      setJoinError(null);
      if (localStreamRef.current && socket.id && data.host === socket.id && (data.users || []).length > 1) {
        offerCurrentShare().catch((error) => {
          console.error('[watch-together] re-offer after room join failed', error);
        });
      }
    };

    const onUserJoined = (data) => {
      setUsers((prev) => {
        const next = prev.includes(data.userId) ? prev : [...prev, data.userId];
        updateCachedRoomState({ users: next, controllerId: data.controller || controllerId, hostId: hostId || null });
        return next;
      });
      if (data.controller) {
        setControllerId(data.controller);
        setIsController(Boolean(socket.id && data.controller === socket.id));
      }
      setAllReady(false);
      setLocalReady(false);
      setStatusMessage('Both users are here. Mark ready, then share the Netflix tab.');
      if (localStreamRef.current && isHost) {
        offerCurrentShare().catch((error) => {
          console.error('[watch-together] re-offer after user join failed', error);
        });
      }
    };

    const onUserLeft = (data) => {
      if (data.roomId !== watchRoomId) return;
      const nextUsers = users.filter((userId) => userId !== data.userId);
      syncRoleState(data.host || hostId, data.controller || controllerId, nextUsers);
      setPendingControlRequest((current) =>
        current?.requestFrom === data.userId ? null : current
      );
      setAllReady(false);
      setLocalReady(false);
      setStatusMessage('Your partner left the Netflix watch room.');
    };

    const onAllReady = (data) => {
      if (data.roomId !== watchRoomId) return;
      setAllReady(true);
      setLocalReady(false);
      setStatusMessage('Both users are ready. Start playback on Netflix.');
    };

    const onControl = ({ roomId: eventRoomId, action }) => {
      if (eventRoomId !== watchRoomId) return;
      setLastActionLabel(formatAction(action));
      forwardControlToPage(action);
    };

    const onControlUpdated = (data) => {
      if (data.roomId !== watchRoomId) return;
      setControllerId(data.controller);
      setIsController(Boolean(socket.id && data.controller === socket.id));
      updateCachedRoomState({ controllerId: data.controller });
      setPendingControlRequest(null);
      setStatusMessage(data.controller === socket.id ? 'You now control playback.' : 'Playback control changed.');
    };

    const onControlRequestReceived = (data) => {
      if (data.roomId !== watchRoomId) return;
      setPendingControlRequest(data);
      setStatusMessage('Your partner requested playback control.');
    };

    const onOffer = async ({ data }) => {
      try {
        if (!data?.sdp) return;
        pendingIceCandidatesRef.current = [];
        const pc = createPeerConnection(true);
        await pc.setRemoteDescription(new RTCSessionDescription(data));
        await flushPendingIceCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit(WATCH_TOGETHER_EVENTS.ANSWER, { roomId: watchRoomId, data: pc.localDescription });
      } catch (error) {
        console.error('[watch-together] offer error', error);
        setJoinError('Failed to receive shared Netflix stream.');
      }
    };

    const onAnswer = async ({ data }) => {
      try {
        if (!data?.sdp || !peerConnectionRef.current) return;
        await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(data));
        await flushPendingIceCandidates();
      } catch (error) {
        console.error('[watch-together] answer error', error);
        setJoinError('Failed to connect the shared Netflix stream.');
      }
    };

    const onIceCandidate = async ({ data }) => {
      try {
        if (!data) return;
        if (!peerConnectionRef.current || !peerConnectionRef.current.remoteDescription) {
          pendingIceCandidatesRef.current.push(data);
          return;
        }
        await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(data));
      } catch (error) {
        console.error('[watch-together] ice error', error);
      }
    };

    socket.on(WATCH_TOGETHER_EVENTS.ROOM_JOINED, onRoomJoined);
    socket.on(WATCH_TOGETHER_EVENTS.USER_JOINED, onUserJoined);
    socket.on(WATCH_TOGETHER_EVENTS.USER_LEFT, onUserLeft);
    socket.on(WATCH_TOGETHER_EVENTS.ALL_READY, onAllReady);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL, onControl);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL_UPDATED, onControlUpdated);
    socket.on(WATCH_TOGETHER_EVENTS.CONTROL_REQUEST_RECEIVED, onControlRequestReceived);
    socket.on(WATCH_TOGETHER_EVENTS.OFFER, onOffer);
    socket.on(WATCH_TOGETHER_EVENTS.ANSWER, onAnswer);
    socket.on(WATCH_TOGETHER_EVENTS.ICE_CANDIDATE, onIceCandidate);

    return () => {
      socket.off(WATCH_TOGETHER_EVENTS.ROOM_JOINED, onRoomJoined);
      socket.off(WATCH_TOGETHER_EVENTS.USER_JOINED, onUserJoined);
      socket.off(WATCH_TOGETHER_EVENTS.USER_LEFT, onUserLeft);
      socket.off(WATCH_TOGETHER_EVENTS.ALL_READY, onAllReady);
      socket.off(WATCH_TOGETHER_EVENTS.CONTROL, onControl);
      socket.off(WATCH_TOGETHER_EVENTS.CONTROL_UPDATED, onControlUpdated);
      socket.off(WATCH_TOGETHER_EVENTS.CONTROL_REQUEST_RECEIVED, onControlRequestReceived);
      socket.off(WATCH_TOGETHER_EVENTS.OFFER, onOffer);
      socket.off(WATCH_TOGETHER_EVENTS.ANSWER, onAnswer);
      socket.off(WATCH_TOGETHER_EVENTS.ICE_CANDIDATE, onIceCandidate);
    };
  }, [
    controllerId,
    createPeerConnection,
    flushPendingIceCandidates,
    hasJoined,
    hostId,
    isHost,
    offerCurrentShare,
    socket,
    syncRoleState,
    updateCachedRoomState,
    users,
    watchRoomId,
  ]);

  useEffect(() => () => destroyPeerConnection(true), [destroyPeerConnection]);

  useEffect(() => () => {
    if (socket && hasJoinedRef.current) {
      leaveWatchTogetherRoom(socket, watchRoomId).catch(() => {});
      const cache = getWatchCache(socket);
      delete cache[watchRoomId];
    }
  }, [socket, watchRoomId]);

  const handleReady = useCallback(async () => {
    if (!socket) return;
    const response = await emitReady(socket, watchRoomId);
    if (response?.error) {
      setJoinError(response.error);
      return;
    }
    setLocalReady(true);
    if (response?.allReady) {
      setAllReady(true);
      setLocalReady(false);
    }
  }, [socket, watchRoomId]);

  const startShareFromPicker = useCallback(async () => {
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      } catch {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      }

      destroyPeerConnection(true);
      localStreamRef.current = stream;
      setSharing(true);
      setStatusMessage('Sharing your Netflix tab. Your partner can watch now.');

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      stream.getVideoTracks()[0].onended = () => {
        destroyPeerConnection(true);
        setStatusMessage('Sharing stopped. Start again to resume watch together.');
      };
      await offerCurrentShare();
      return stream;
    } catch (error) {
      console.error('[watch-together] start share error', error);
      setJoinError('Screen sharing was cancelled or blocked.');
      setSharing(false);
      return null;
    }
  }, [destroyPeerConnection, offerCurrentShare]);

  const handleStopSharing = useCallback(() => {
    destroyPeerConnection(true);
    setStatusMessage('Sharing stopped. Start again if you want to continue Netflix together.');
  }, [destroyPeerConnection]);

  const handleOpenNetflixAndShare = useCallback(async () => {
    const netflixWindow = window.open('', 'together-netflix-watch', getNetflixWindowFeatures());
    if (!netflixWindow) {
      setJoinError('Netflix window could not be opened automatically. Allow pop-ups and try again.');
      return;
    }

    try {
      netflixWindow.document.title = 'Opening Netflix...';
      netflixWindow.document.body.style.margin = '0';
      netflixWindow.document.body.style.background = '#141414';
      netflixWindow.document.body.style.color = '#ffffff';
      netflixWindow.document.body.style.fontFamily = 'Arial, sans-serif';
      netflixWindow.document.body.style.display = 'grid';
      netflixWindow.document.body.style.placeItems = 'center';
      netflixWindow.document.body.innerHTML = '<div style="text-align:center;font-size:28px;font-weight:700;line-height:1.5;padding:24px">Go back and share this Netflix tab</div>';
    } catch {
      // Ignore cross-window DOM setup failures and continue with the share flow.
    }

    try {
      netflixWindow.focus();
    } catch {
      // Ignore focus failures.
    }

    setStatusMessage('Choose the separate Netflix window in the share picker. Netflix will load there right after sharing starts.');

    const stream = await startShareFromPicker();
    if (!stream) {
      try {
        netflixWindow.close();
      } catch {
        // Ignore close failures.
      }
      return;
    }

    try {
      netflixWindow.location.replace('https://www.netflix.com/browse');
      netflixWindow.focus();
    } catch {
      setStatusMessage('Share started. If Netflix did not load automatically, open netflix.com in the shared window.');
    }
  }, [startShareFromPicker]);

  const handleRequestControl = useCallback(async () => {
    if (!socket) return;
    const response = await requestControl(socket, watchRoomId);
    if (response?.error) {
      setJoinError(response.error);
      return;
    }
    setStatusMessage('Control request sent to the host.');
  }, [socket, watchRoomId]);

  const handleGrantControl = useCallback(async () => {
    if (!socket || !pendingControlRequest?.requestFrom) return;
    try {
      await grantControl(socket, watchRoomId, pendingControlRequest.requestFrom);
      setPendingControlRequest(null);
    } catch (error) {
      setJoinError(error.message || 'Failed to grant playback control.');
    }
  }, [pendingControlRequest, socket, watchRoomId]);

  const sendAction = useCallback(
    async (type, time) => {
      if (!socket) return;
      try {
        const action = { type };
        if (typeof time === 'number' && Number.isFinite(time)) {
          action.time = time;
        }
        await emitControl(socket, watchRoomId, action);
      } catch (error) {
        setJoinError(error.message || 'Failed to send playback control.');
      }
    },
    [socket, watchRoomId]
  );

  const handleClose = useCallback(() => {
    destroyPeerConnection(true);
    if (socket && hasJoined) {
      leaveWatchTogetherRoom(socket, watchRoomId).catch(() => {});
      const cache = getWatchCache(socket);
      delete cache[watchRoomId];
    }
    if (roomId && hasJoined) {
      const duration = Math.round((Date.now() - sessionStartedAt.current) / 1000);
      createSession(roomId, {
        type: 'watch_together',
        duration,
        metadata: {
          provider: 'netflix',
          room: watchRoomId,
          participantCount: users.length,
        },
      }).catch(() => {});
    }
    onClose?.();
  }, [destroyPeerConnection, hasJoined, onClose, roomId, socket, users.length, watchRoomId]);

  return (
    <div style={overlayStyle} onClick={(event) => event.target === event.currentTarget && handleClose()}>
      <div style={panelStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h3 style={{ color: '#e8e8f0', fontSize: 20, fontWeight: 700, margin: 0 }}>Netflix Watch Together</h3>
            <p style={{ color: '#9ca3af', fontSize: 13, margin: '6px 0 0' }}>
              Share the Netflix tab with audio, then use the controller tools to sync playback.
            </p>
          </div>
          <button
            onClick={handleClose}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              color: '#9ca3af',
              borderRadius: 8,
              width: 34,
              height: 34,
              cursor: 'pointer',
              fontSize: 16,
            }}
          >
            x
          </button>
        </div>

        {joinError && (
          <div style={{
            background: 'rgba(239,68,68,0.12)',
            border: '1px solid rgba(239,68,68,0.28)',
            color: '#f87171',
            borderRadius: 10,
            padding: '10px 14px',
            fontSize: 13,
          }}>
            {joinError}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: 18 }}>
          <div style={{ background: 'rgba(8,10,20,0.92)', borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)', padding: 14 }}>
            <div style={{
              minHeight: 420,
              borderRadius: 12,
              overflow: 'hidden',
              background: '#05070d',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}>
              {sharing ? (
                <video ref={localVideoRef} autoPlay muted playsInline style={{ width: '100%', maxHeight: 520, background: '#000' }} />
              ) : remoteStream ? (
                <video ref={remoteVideoRef} autoPlay playsInline style={{ width: '100%', maxHeight: 520, background: '#000' }} />
              ) : (
                <div style={{ padding: 24, textAlign: 'center' }}>
                  <div style={{ fontSize: 48, marginBottom: 12 }}>N</div>
                    <div style={{ color: '#e8e8f0', fontSize: 16, fontWeight: 600 }}>Netflix room is ready</div>
                    <div style={{ color: '#6b7280', fontSize: 13, marginTop: 8, lineHeight: 1.6 }}>
                      {isHost
                      ? 'Use "Open Netflix And Share" to launch Netflix in a separate window and immediately choose that window in the share picker.'
                      : 'Waiting for the host to share the Netflix window.'}
                    </div>
                  </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
              {isHost && !sharing && (
                <button
                  onClick={handleOpenNetflixAndShare}
                  style={{
                    background: '#7c3aed',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Open Netflix And Share
                </button>
              )}
              {isHost && sharing && (
                <button
                  onClick={handleStopSharing}
                  style={{
                    background: 'rgba(239,68,68,0.2)',
                    color: '#f87171',
                    border: '1px solid rgba(239,68,68,0.3)',
                    borderRadius: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Stop Sharing
                </button>
              )}
              <button
                onClick={handleReady}
                disabled={!hasJoined || users.length < 2 || localReady || allReady}
                style={{
                  background: !hasJoined || users.length < 2 || localReady || allReady ? 'rgba(20,184,166,0.18)' : '#14b8a6',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '10px 16px',
                  cursor: !hasJoined || users.length < 2 || localReady || allReady ? 'not-allowed' : 'pointer',
                  fontWeight: 600,
                }}
              >
                {allReady ? 'Everyone Ready' : localReady ? 'Ready Sent' : 'Mark Ready'}
              </button>
              {!isController && hasJoined && (
                <button
                  onClick={handleRequestControl}
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    color: '#e8e8f0',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 10,
                    padding: '10px 16px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Request Control
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#e8e8f0', fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Room Status</div>
              <div style={{ display: 'grid', gap: 8, color: '#cbd5e1', fontSize: 13 }}>
                <div>Users: {users.length}/2</div>
                <div>Host: {isHost ? 'You' : hostId ? 'Partner' : 'Waiting'}</div>
                <div>Controller: {isController ? 'You' : controllerId ? 'Partner' : 'Waiting'}</div>
                <div>Ready State: {allReady ? 'Synced' : localReady ? 'Your ready sent' : users.length < 2 ? 'Waiting for partner' : 'Waiting for ready'}</div>
              </div>
              <div style={{ marginTop: 12, color: '#9ca3af', fontSize: 12, lineHeight: 1.6 }}>
                {statusMessage}
              </div>
            </div>

            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#e8e8f0', fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Playback Control</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <button
                  onClick={() => sendAction(CONTROL_ACTIONS.PLAY)}
                  disabled={!isController}
                  style={{
                    background: isController ? '#7c3aed' : 'rgba(124,58,237,0.2)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '9px 14px',
                    cursor: isController ? 'pointer' : 'not-allowed',
                    fontWeight: 600,
                  }}
                >
                  Play
                </button>
                <button
                  onClick={() => sendAction(CONTROL_ACTIONS.PAUSE)}
                  disabled={!isController}
                  style={{
                    background: isController ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)',
                    color: '#e8e8f0',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: 10,
                    padding: '9px 14px',
                    cursor: isController ? 'pointer' : 'not-allowed',
                    fontWeight: 600,
                  }}
                >
                  Pause
                </button>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="number"
                  min="0"
                  placeholder="Seek seconds"
                  value={seekSeconds}
                  onChange={(event) => setSeekSeconds(event.target.value)}
                  style={{
                    flex: 1,
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 10,
                    padding: '10px 12px',
                    color: '#e8e8f0',
                    fontSize: 13,
                    outline: 'none',
                  }}
                />
                <button
                  onClick={() => {
                    const seconds = Number(seekSeconds);
                    if (Number.isFinite(seconds) && seconds >= 0) {
                      sendAction(CONTROL_ACTIONS.SEEK, seconds);
                    }
                  }}
                  disabled={!isController || seekSeconds === ''}
                  style={{
                    background: isController && seekSeconds !== '' ? '#14b8a6' : 'rgba(20,184,166,0.2)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 14px',
                    cursor: isController && seekSeconds !== '' ? 'pointer' : 'not-allowed',
                    fontWeight: 600,
                  }}
                >
                  Seek
                </button>
              </div>
              <div style={{ marginTop: 10, color: '#9ca3af', fontSize: 12, lineHeight: 1.6 }}>
                {lastActionLabel ? `Last command: ${lastActionLabel}` : 'Incoming play/pause/seek commands are forwarded to the page for the Netflix automation bridge.'}
              </div>
            </div>

            {isHost && pendingControlRequest && (
              <div style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.24)', borderRadius: 14, padding: 14 }}>
                <div style={{ color: '#fbbf24', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Control Request</div>
                <div style={{ color: '#fde68a', fontSize: 13, marginBottom: 10 }}>
                  Your partner requested playback control.
                </div>
                <button
                  onClick={handleGrantControl}
                  style={{
                    background: '#f59e0b',
                    color: '#111827',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 14px',
                    cursor: 'pointer',
                    fontWeight: 700,
                  }}
                >
                  Grant Control
                </button>
              </div>
            )}

            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#e8e8f0', fontSize: 15, fontWeight: 600, marginBottom: 8 }}>How To Use</div>
              <div style={{ color: '#9ca3af', fontSize: 12, lineHeight: 1.7 }}>
                1. Both users enter the movie zone and open this panel.
                <br />
                2. Host clicks <strong>Open Netflix And Share</strong>.
                <br />
                3. The browser opens Netflix in a separate window and shows the share picker.
                <br />
                4. In the share picker, select the Netflix window and include tab audio.
                <br />
                5. Both users press <strong>Mark Ready</strong>.
                <br />
                6. The current controller uses Play, Pause, and Seek here. Incoming commands are also emitted to the page as <code>together:watch-together-control</code>.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
