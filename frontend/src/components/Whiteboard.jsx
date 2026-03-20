import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const panelStyle = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 520,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'rgba(0,0,0,0.72)',
  backdropFilter: 'blur(6px)',
};

const boardShellStyle = {
  width: '92vw',
  maxWidth: 1100,
  background: '#16162a',
  border: '1px solid rgba(124,58,237,0.28)',
  borderRadius: 16,
  boxShadow: '0 14px 60px rgba(0,0,0,0.72)',
  overflow: 'hidden',
};

const toolbarStyle = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '12px 14px',
  borderBottom: '1px solid rgba(255,255,255,0.08)',
  background: 'rgba(255,255,255,0.03)',
};

function drawLine(ctx, { x0, y0, x1, y1, color, size }) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.closePath();
}

function throttle(fn, delay = 16) {
  let timeoutId = null;
  let lastArgs = null;

  return (...args) => {
    lastArgs = args;
    if (timeoutId) return;

    timeoutId = setTimeout(() => {
      timeoutId = null;
      if (lastArgs) {
        fn(...lastArgs);
        lastArgs = null;
      }
    }, delay);
  };
}

function pointerPosition(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
  };
}

export default function Whiteboard({ socket, roomId, onClose, boardKey = 'whiteboard', title = 'Shared Whiteboard' }) {
  const canvasRef = useRef(null);
  const wrapperRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef({ x: 0, y: 0 });
  const [color, setColor] = useState('#ff4d6d');
  const [size, setSize] = useState(4);

  const emitDrawThrottled = useMemo(() => {
    return throttle((payload) => {
      socket?.emit('draw', {
        roomId,
        board: boardKey,
        data: payload,
      });
    }, 16);
  }, [socket, roomId, boardKey]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const width = Math.floor(wrapper.clientWidth);
    const height = Math.floor(wrapper.clientHeight);
    if (canvas.width === width && canvas.height === height) return;

    const oldCanvas = document.createElement('canvas');
    oldCanvas.width = canvas.width;
    oldCanvas.height = canvas.height;
    const oldCtx = oldCanvas.getContext('2d');
    oldCtx.drawImage(canvas, 0, 0);

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(oldCanvas, 0, 0);
  }, []);

  useEffect(() => {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  useEffect(() => {
    if (!socket || !roomId) return;

    const onDraw = (payload = {}) => {
      if (payload.roomId !== roomId || payload.board !== boardKey || !payload.data) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      drawLine(ctx, payload.data);
    };

    const onLoadBoard = (payload = {}) => {
      if (payload.roomId !== roomId || payload.board !== boardKey) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const strokes = Array.isArray(payload.strokes) ? payload.strokes : [];
      for (const stroke of strokes) {
        drawLine(ctx, stroke);
      }
    };

    const onClear = (payload = {}) => {
      if (payload.roomId !== roomId || payload.board !== boardKey) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    socket.on('draw', onDraw);
    socket.on('load-board', onLoadBoard);
    socket.on('clear-board', onClear);
    socket.emit('load-board', { roomId, board: boardKey });

    return () => {
      socket.off('draw', onDraw);
      socket.off('load-board', onLoadBoard);
      socket.off('clear-board', onClear);
    };
  }, [socket, roomId, boardKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  const onPointerDown = useCallback((event) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    drawingRef.current = true;
    const point = pointerPosition(event, canvas);
    lastPointRef.current = point;
  }, []);

  const onPointerMove = useCallback((event) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const current = pointerPosition(event, canvas);
    const previous = lastPointRef.current;
    const stroke = {
      x0: previous.x,
      y0: previous.y,
      x1: current.x,
      y1: current.y,
      color,
      size,
    };

    const ctx = canvas.getContext('2d');
    drawLine(ctx, stroke);
    emitDrawThrottled(stroke);
    lastPointRef.current = current;
  }, [color, size, emitDrawThrottled]);

  const onPointerUp = useCallback(() => {
    drawingRef.current = false;
  }, []);

  const clearBoard = useCallback(() => {
    socket?.emit('clear-board', { roomId, board: boardKey });
  }, [socket, roomId, boardKey]);

  return (
    <div style={panelStyle} onClick={(event) => event.target === event.currentTarget && onClose?.()}>
      <div style={boardShellStyle}>
        <div style={toolbarStyle}>
          <strong style={{ color: '#e8e8f0', fontSize: 15 }}>{title}</strong>

          <label style={{ color: '#9aa4c3', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8, marginLeft: 16 }}>
            Color
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              style={{ width: 34, height: 26, padding: 0, border: 'none', background: 'transparent' }}
            />
          </label>

          <label style={{ color: '#9aa4c3', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
            Brush
            <input
              type="range"
              min={1}
              max={20}
              value={size}
              onChange={(event) => setSize(Number(event.target.value))}
            />
            <span style={{ minWidth: 20, textAlign: 'right' }}>{size}</span>
          </label>

          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button
              onClick={clearBoard}
              style={{
                background: 'rgba(239,68,68,0.18)',
                color: '#f87171',
                border: '1px solid rgba(239,68,68,0.4)',
                borderRadius: 8,
                padding: '8px 12px',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Clear Board
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'rgba(255,255,255,0.08)',
                color: '#d1d5db',
                border: '1px solid rgba(255,255,255,0.18)',
                borderRadius: 8,
                padding: '8px 12px',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Close
            </button>
          </div>
        </div>

        <div
          ref={wrapperRef}
          style={{
            height: '70vh',
            minHeight: 400,
            background: '#ffffff',
            touchAction: 'none',
          }}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={onPointerUp}
            style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair' }}
          />
        </div>
      </div>
    </div>
  );
}
