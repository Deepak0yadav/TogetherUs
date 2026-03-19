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
  scene: [RoomScene],
  physics: { default: 'arcade' },
};

export default function Game({ roomId, layoutJson, socket, character }) {
  const gameRef = useRef(null);
  const containerRef = useRef(null);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (!containerRef.current || !roomId || !user?.id) return;
    console.log('[Game] boot', { roomId, userId: user.id, hasSocket: Boolean(socket), socketConnected: Boolean(socket?.connected) });
    const game = new Phaser.Game({
      ...config,
      callbacks: {
        postBoot: (gameInstance) => {
          const sceneData = {
            layout: layoutJson || { furniture: [], theme: 'day' },
            socket: socket || null,
            roomId,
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
          startScene({});
          let fallbackId;
          const joinRoom = () => {
            console.log('[Game] room:join emit', { roomId, socketId: socket?.id, connected: socket?.connected });
            socket.emit('room:join', roomId, onJoin);
          };
          const onJoin = (res) => {
            if (fallbackId) clearTimeout(fallbackId);
            if (res?.error) console.error('[Game] room:join error', { roomId, socketId: socket?.id, error: res.error });
            else {
              console.log('[Game] room:join ack', {
                roomId,
                socketId: socket?.id,
                positionEntries: Object.keys(res?.positions || {}).length,
              });
            }
            if (!started) {
              startScene(res?.positions ?? {});
            } else {
              const scene = gameInstance.scene.getScene('RoomScene');
              if (scene?.sceneData) {
                scene.sceneData.socket = socket;
                scene.sceneData.roomId = roomId;
              }
              scene.bindSocketEvents?.();
              scene.restorePositions?.(res?.positions ?? {}, { applySelf: true, source: 'join' });
              // Ensure server broadcasts our latest position after successful room join.
              scene.emitMovementState?.(Date.now(), true);
            }
          };
          if (socket) {
            socket.on('connect', joinRoom);
            socket.on('disconnect', (reason) => {
              console.warn('[Game] socket disconnected', { roomId, socketId: socket?.id, reason });
            });
            if (socket.connected) {
              joinRoom();
            }
          }
          fallbackId = setTimeout(() => {
            if (!started) startScene({});
          }, 2500);
          gameInstance.events.once('shutdown', () => {
            if (fallbackId) clearTimeout(fallbackId);
            if (socket) {
              socket.off('connect', joinRoom);
            }
          });
        },
      },
    });
    gameRef.current = game;
    window.__phaserGame = game;
    return () => {
      console.log('[Game] destroy', { roomId, userId: user?.id });
      game.destroy(true);
      gameRef.current = null;
      window.__phaserGame = null;
    };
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
    />
  );
}
