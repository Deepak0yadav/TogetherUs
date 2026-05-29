import { useMemo } from 'react';
import { Heart } from 'lucide-react';

/**
 * <FloatingHearts count={20} />
 * Renders randomly positioned, rising heart particles as a background layer.
 * Uses design system colors (alert red / sunny gold hearts).
 */
export default function FloatingHearts({ count = 18 }) {
    const hearts = useMemo(() =>
        Array.from({ length: count }, (_, i) => ({
            id: i,
            left: Math.random() * 100,
            size: Math.random() * 14 + 10,
            delay: Math.random() * 8,
            duration: Math.random() * 6 + 5,
            opacity: Math.random() * 0.3 + 0.1,
            // Alternate between alert (red) and sunny (gold) hearts
            color: Math.random() > 0.5 ? '#FF3B3B' : '#FFD12B',
        })),
        [count]);

    return (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 0 }}>
            {hearts.map((h) => (
                <span
                    key={h.id}
                    style={{
                        position: 'absolute',
                        left: `${h.left}%`,
                        bottom: '-30px',
                        fontSize: h.size,
                        opacity: 0,
                        animation: `float-heart ${h.duration}s ${h.delay}s ease-in infinite`,
                        color: h.color,
                    }}
                >
                    <Heart size="1em" fill="currentColor" strokeWidth={0} />
                </span>
            ))}
        </div>
    );
}
