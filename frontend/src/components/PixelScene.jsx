import { useMemo } from 'react';
import { Heart } from 'lucide-react';

/**
 * <PixelScene />
 * A self-contained romantic scene using the window-scene background:
 *  - Daytime window background with the couple
 *  - Floating hearts animating up above them
 */
export default function PixelScene({
    className = '',
    style = {},
    backgroundSize = '100% 100%',
}) {
    const sceneHearts = useMemo(() =>
        Array.from({ length: 9 }, (_, i) => ({
            id: i,
            left: 35 + Math.random() * 30, // Hearts spawn horizontally centered
            delay: Math.random() * 3,
            duration: 3 + Math.random() * 2,
            size: 14 + Math.random() * 12,
        })),
        []);

    return (
        <div className={className} style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            backgroundImage: 'url("/window-scene.png")',
            backgroundPosition: 'center center',
            backgroundSize,
            backgroundRepeat: 'no-repeat',
            overflow: 'hidden',
            borderRadius: 'inherit',
            boxShadow: 'inset 0 0 20px rgba(0,0,0,0.2)', // add slight inner shadow for depth
            ...style,
        }}>
            {/* Floating hearts above the characters */}
            {sceneHearts.map(h => (
                <span key={h.id} style={{
                    position: 'absolute',
                    left: `${h.left}%`,
                    bottom: '30%',
                    fontSize: h.size,
                    color: '#FF4D6D',
                    opacity: 0,
                    animation: `float-heart ${h.duration}s ${h.delay}s ease-out infinite`,
                    filter: 'drop-shadow(0 0 4px rgba(255,77,109,0.8))',
                    zIndex: 10,
                }}>
                    <Heart size="1em" fill="currentColor" strokeWidth={0} />
                </span>
            ))}
            
            {/* Warm ambient glow for a magical touch over the scene */}
            <div style={{
                position: 'absolute',
                bottom: '15%', left: '20%', right: '20%',
                height: 150,
                background: 'radial-gradient(ellipse, rgba(255,255,255,0.15) 0%, transparent 70%)',
                animation: 'glow-pulse 4s ease-in-out infinite',
                pointerEvents: 'none',
                zIndex: 5,
            }} />
        </div>
    );
}

