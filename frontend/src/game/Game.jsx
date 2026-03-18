import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import RoomScene from './scenes/RoomScene';
import { useAuthStore } from '../store/authStore';

const GAME_W = 1216;  // 38 tiles × 32px
const GAME_H = 768;   // 24 tiles × 32px
const config = {
  type: Phaser.AUTO,
  parent: 'phaser-container',
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#1a1d28',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_W,
    height: GAME_H,
  },
  scene: [],
  physics: { default: 'arcade' },
};

export default function Game({ roomId, layoutJson, socket, character }) {
  const gameRef = useRef(null);
  const containerRef = useRef(null);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (!containerRef.current || !roomId || !user?.id || !socket) return;
    const game = new Phaser.Game({
      ...config,
      callbacks: {
        postBoot: (gameInstance) => {
          gameInstance.scene.add('RoomScene', RoomScene, false);
          const sceneData = {
            layout: layoutJson || { furniture: [], theme: 'day' },
            socket: socket || null,
            myUserId: user.id,
            myUserName: user.name || user.email || 'You',
            positions: {},
            character: character || { gender: 'male', palette: 'amber' },
          };
          let started = false;
          const startScene = (positions = {}) => {
            if (started) return;
            started = true;
            gameInstance.scene.start('RoomScene', { ...sceneData, positions });
          };
          let fallbackId;
          const onJoin = (res) => {
            if (fallbackId) clearTimeout(fallbackId);
            console.log(
              `[game][room:join:ack] roomId=${roomId} myUserId=${user.id} error=${res?.error ?? 'none'} positionUserIds=${Object.keys(res?.positions ?? {}).join(',') || 'none'}`
            );
            if (res?.error) console.error('room:join', res.error);
            if (!started) {
              startScene(res?.positions ?? {});
              return;
            }
            const scene = gameInstance.scene.getScene('RoomScene');
            scene.restorePositions?.(res?.positions ?? {});
            scene.onRoomJoined?.();
          };
          const joinRoom = () => {
            console.log(
              `[game][room:join:emit] roomId=${roomId} myUserId=${user.id} socketId=${socket.id ?? 'none'}`
            );
            socket.emit('room:join', { roomId, character: sceneData.character }, onJoin);
          };
          const handleConnect = () => {
            console.log('[game][socket:connect]', {
              roomId,
              myUserId: user.id,
              socketId: socket.id ?? null,
            });
            joinRoom();
          };
          const handleDisconnect = (reason) => {
            console.log('[game][socket:disconnect]', {
              roomId,
              myUserId: user.id,
              reason,
            });
          };
          if (socket.connected) {
            joinRoom();
          }
          socket.on('connect', handleConnect);
          socket.on('disconnect', handleDisconnect);
          gameInstance.events.once('shutdown', () => {
            socket.off('connect', handleConnect);
            socket.off('disconnect', handleDisconnect);
          });
          fallbackId = setTimeout(() => {
            if (!started) startScene({});
          }, 2500);
          gameInstance.events.once('shutdown', () => { if (fallbackId) clearTimeout(fallbackId); });
        },
      },
    });
    gameRef.current = game;
    return () => { game.destroy(true); gameRef.current = null; };
  }, [roomId, user?.id, socket]);

  return (
    <div
      id="phaser-container"
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        minHeight: 300,
        background: '#1a1d28',
        position: 'absolute',
        inset: 0,
      }}
    >
      {!socket && (
        <div style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#9ca3af',
          fontSize: 14,
          background: '#1a1d28',
        }}>
          Connecting...
        </div>
      )}
    </div>
  );
}
