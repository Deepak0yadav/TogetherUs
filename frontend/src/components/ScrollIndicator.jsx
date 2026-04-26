import React, { useRef, useCallback } from 'react';
import { motion } from 'framer-motion';

const SCROLL_DURATION_MS = 14000; // ~14 seconds for a slow, cinematic descent

const ScrollIndicator = () => {
  const animFrameRef = useRef(null);

  const smoothScrollToBottom = useCallback(() => {
    const scrollContainer = document.querySelector('.page-scroll');
    if (!scrollContainer) return;

    // Cancel any in-progress scroll
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }

    const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
    const startScroll = scrollContainer.scrollTop;
    const distance = maxScroll - startScroll;
    if (distance <= 0) return;

    const startTime = performance.now();

    // Ease-in-out cubic for a natural feel
    const easeInOutCubic = (t) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / SCROLL_DURATION_MS, 1);
      const easedProgress = easeInOutCubic(progress);

      scrollContainer.scrollTop = startScroll + distance * easedProgress;

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  }, []);

  return (
    <div
      onClick={smoothScrollToBottom}
      className="absolute bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 flex flex-col items-center justify-center cursor-pointer z-50 group"
      aria-label="Scroll down to explore"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          smoothScrollToBottom();
        }
      }}
    >
      {/* Glowing pill background */}
      <div className="scroll-indicator-glow rounded-full px-5 py-2.5 flex flex-col items-center gap-1.5">
        <span className="font-pixel text-[8px] md:text-[10px] text-sunny uppercase tracking-widest opacity-95 group-hover:opacity-100 drop-shadow-[2px_2px_0_#000] select-none">
          Scroll Down
        </span>

        {/* Animated double chevron */}
        <motion.div
          animate={{ y: [0, 6, 0] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          className="flex flex-col items-center -space-y-1.5"
        >
          <svg
            width="20"
            height="12"
            viewBox="0 0 20 12"
            fill="none"
            className="opacity-50"
          >
            <path
              d="M2 2L10 9L18 2"
              stroke="#FFD12B"
              strokeWidth="3"
              strokeLinecap="square"
            />
          </svg>
          <svg
            width="20"
            height="12"
            viewBox="0 0 20 12"
            fill="none"
          >
            <path
              d="M2 2L10 9L18 2"
              stroke="#FFD12B"
              strokeWidth="3"
              strokeLinecap="square"
            />
          </svg>
        </motion.div>
      </div>
    </div>
  );
};

export default ScrollIndicator;
