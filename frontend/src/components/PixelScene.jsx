import { useMemo } from 'react';

/**
 * <PixelScene />
 * A self-contained CSS pixel-art romantic scene:
 *  - Night sky with twinkling stars
 *  - Glowing moon
 *  - Pixel boy and girl characters with idle animation
 *  - Floating hearts between them
 */
export default function PixelScene({ className = '', style = {} }) {
    const stars = useMemo(() =>
        Array.from({ length: 50 }, (_, i) => ({
            id: i,
            left: Math.random() * 100,
            top: Math.random() * 60,
            size: Math.random() * 2.5 + 1,
            delay: Math.random() * 4,
            duration: 2 + Math.random() * 3,
        })),
        []);

    const sceneHearts = useMemo(() =>
        Array.from({ length: 6 }, (_, i) => ({
            id: i,
            left: 40 + Math.random() * 20,
            delay: i * 1.2,
            duration: 3 + Math.random() * 2,
            size: 12 + Math.random() * 8,
        })),
        []);

    return (
        <div className={className} style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            minHeight: 340,
            background: 'linear-gradient(180deg, #0d0618 0%, #1a0f2e 40%, #2a1536 75%, #3a1a3f 100%)',
            overflow: 'hidden',
            borderRadius: 'inherit',
            ...style,
        }}>
            {/* Stars */}
            {stars.map(s => (
                <div key={s.id} style={{
                    position: 'absolute',
                    left: `${s.left}%`,
                    top: `${s.top}%`,
                    width: s.size,
                    height: s.size,
                    borderRadius: '50%',
                    background: s.id % 5 === 0 ? '#FFC2D1' : s.id % 3 === 0 ? '#fffde7' : '#fff',
                    animation: `star-twinkle ${s.duration}s ${s.delay}s infinite alternate`,
                }} />
            ))}

            {/* Moon */}
            <div style={{
                position: 'absolute',
                top: '12%', right: '15%',
                width: 54, height: 54,
                borderRadius: '50%',
                background: 'radial-gradient(circle at 35% 35%, #fffde7 0%, #fdd835 60%, #f9a825 100%)',
                boxShadow: '0 0 40px 10px rgba(255, 249, 196, 0.3)',
                animation: 'moon-glow 4s ease-in-out infinite',
            }}>
                {/* Moon crater */}
                <div style={{
                    position: 'absolute', top: 14, left: 18,
                    width: 8, height: 8, borderRadius: '50%',
                    background: 'rgba(249, 168, 37, 0.5)',
                }} />
                <div style={{
                    position: 'absolute', top: 28, left: 30,
                    width: 5, height: 5, borderRadius: '50%',
                    background: 'rgba(249, 168, 37, 0.4)',
                }} />
            </div>

            {/* Ground */}
            <div style={{
                position: 'absolute',
                bottom: 0, left: 0, right: 0,
                height: '25%',
                background: 'linear-gradient(180deg, rgba(42,21,54,0) 0%, #1a0f2e 30%)',
            }}>
                {/* Grass tufts */}
                {[10, 25, 45, 60, 75, 90].map((l, i) => (
                    <div key={i} style={{
                        position: 'absolute',
                        bottom: 0, left: `${l}%`,
                        width: 6, height: 12 + (i % 3) * 4,
                        background: '#2d5a2d',
                        borderRadius: '50% 50% 0 0',
                        opacity: 0.6,
                        animation: `sway ${2 + i * 0.3}s ease-in-out infinite`,
                        transformOrigin: 'bottom center',
                    }} />
                ))}
            </div>

            {/* ── PIXEL BOY (left) ── */}
            <div style={{
                position: 'absolute',
                bottom: '18%', left: '28%',
                animation: 'float-up 3.5s ease-in-out infinite',
            }}>
                {/* Head */}
                <div style={{
                    width: 28, height: 28,
                    background: '#ffcc99',
                    borderRadius: 6,
                    position: 'relative',
                    margin: '0 auto',
                    boxShadow: '0 0 10px rgba(255,77,109,0.3)',
                }}>
                    {/* Hair */}
                    <div style={{ position: 'absolute', top: -4, left: 0, right: 0, height: 10, background: '#5d4037', borderRadius: '6px 6px 0 0' }} />
                    {/* Eyes */}
                    <div style={{ position: 'absolute', top: 12, left: 6, width: 4, height: 4, background: '#333', borderRadius: 1 }} />
                    <div style={{ position: 'absolute', top: 12, left: 18, width: 4, height: 4, background: '#333', borderRadius: 1 }} />
                    {/* Mouth */}
                    <div style={{ position: 'absolute', top: 19, left: 10, width: 8, height: 2, background: '#e57373', borderRadius: 1 }} />
                </div>
                {/* Body */}
                <div style={{ width: 24, height: 22, background: '#42a5f5', borderRadius: '0 0 4px 4px', margin: '0 auto' }} />
                {/* Legs */}
                <div style={{ display: 'flex', justifyContent: 'center', gap: 4 }}>
                    <div style={{ width: 8, height: 14, background: '#1e88e5', borderRadius: '0 0 2px 2px' }} />
                    <div style={{ width: 8, height: 14, background: '#1e88e5', borderRadius: '0 0 2px 2px' }} />
                </div>
            </div>

            {/* ── PIXEL GIRL (right) ── */}
            <div style={{
                position: 'absolute',
                bottom: '18%', right: '28%',
                animation: 'float-up 3.5s 0.8s ease-in-out infinite',
            }}>
                {/* Head */}
                <div style={{
                    width: 28, height: 28,
                    background: '#ffe0bd',
                    borderRadius: 6,
                    position: 'relative',
                    margin: '0 auto',
                    boxShadow: '0 0 10px rgba(255,77,109,0.3)',
                }}>
                    {/* Hair */}
                    <div style={{ position: 'absolute', top: -6, left: -4, right: -4, height: 16, background: '#e65100', borderRadius: '8px 8px 0 0' }} />
                    {/* Hair sides */}
                    <div style={{ position: 'absolute', top: 6, left: -6, width: 6, height: 22, background: '#e65100', borderRadius: '4px 0 0 4px' }} />
                    <div style={{ position: 'absolute', top: 6, right: -6, width: 6, height: 22, background: '#e65100', borderRadius: '0 4px 4px 0' }} />
                    {/* Eyes */}
                    <div style={{ position: 'absolute', top: 12, left: 6, width: 4, height: 4, background: '#333', borderRadius: 1 }} />
                    <div style={{ position: 'absolute', top: 12, left: 18, width: 4, height: 4, background: '#333', borderRadius: 1 }} />
                    {/* Blush */}
                    <div style={{ position: 'absolute', top: 16, left: 2, width: 6, height: 3, background: 'rgba(255,77,109,0.5)', borderRadius: 2 }} />
                    <div style={{ position: 'absolute', top: 16, right: 2, width: 6, height: 3, background: 'rgba(255,77,109,0.5)', borderRadius: 2 }} />
                    {/* Mouth */}
                    <div style={{ position: 'absolute', top: 19, left: 10, width: 8, height: 2, background: '#FF4D6D', borderRadius: 1 }} />
                </div>
                {/* Dress */}
                <div style={{
                    width: 28, height: 26,
                    background: 'linear-gradient(180deg, #FF4D6D, #FF8FA3)',
                    borderRadius: '0 0 8px 8px',
                    margin: '0 auto',
                    clipPath: 'polygon(10% 0, 90% 0, 100% 100%, 0 100%)',
                }} />
                {/* Legs */}
                <div style={{ display: 'flex', justifyContent: 'center', gap: 4, marginTop: -2 }}>
                    <div style={{ width: 8, height: 12, background: '#ffe0bd', borderRadius: '0 0 2px 2px' }} />
                    <div style={{ width: 8, height: 12, background: '#ffe0bd', borderRadius: '0 0 2px 2px' }} />
                </div>
            </div>

            {/* Floating hearts between characters */}
            {sceneHearts.map(h => (
                <span key={h.id} style={{
                    position: 'absolute',
                    left: `${h.left}%`,
                    bottom: '28%',
                    fontSize: h.size,
                    color: '#FF4D6D',
                    opacity: 0,
                    animation: `float-heart ${h.duration}s ${h.delay}s ease-out infinite`,
                    filter: 'drop-shadow(0 0 4px rgba(255,77,109,0.6))',
                }}>
                    ❤
                </span>
            ))}

            {/* Pink ambient glow at characters level */}
            <div style={{
                position: 'absolute',
                bottom: '10%', left: '30%', right: '30%',
                height: 100,
                background: 'radial-gradient(ellipse, rgba(255,77,109,0.15) 0%, transparent 70%)',
                animation: 'glow-pulse 3s ease-in-out infinite',
                pointerEvents: 'none',
            }} />
        </div>
    );
}
