import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { LogOut, Send, Loader2 } from 'lucide-react';
import { sendFeedback } from '../api/client';
import { PixelButton, PixelPanel, PixelTextarea } from './PixelUIComponents';

/**
 * ExitFeedbackModal — 16-bit pixel-art styled exit-intent interceptor.
 *
 * Shows a feedback prompt when the user tries to log out or leave a room.
 * "Submit & Exit" fires feedback then completes the exit action.
 * "Skip" or clicking the overlay immediately completes the exit action.
 *
 * Props:
 *   isOpen       — boolean, controls visibility
 *   onConfirmExit — () => void, the original logout/leave action
 *   onClose      — () => void, called to hide the modal (without exiting)
 */
export default function ExitFeedbackModal({ isOpen, onConfirmExit, onClose }) {
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const textareaRef = useRef(null);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setText('');
      setIsSubmitting(false);
    }
  }, [isOpen]);

  // Disable Phaser keyboard when textarea is focused
  function disablePhaserKeys() {
    const g = window.__phaserGame;
    const s = g?.scene?.getScene?.('RoomScene');
    if (s?.input?.keyboard) s.input.keyboard.enabled = false;
  }

  function enablePhaserKeys() {
    const g = window.__phaserGame;
    const s = g?.scene?.getScene?.('RoomScene');
    if (s?.input?.keyboard) s.input.keyboard.enabled = true;
  }

  async function handleSubmitAndExit() {
    if (isSubmitting) return;

    if (text.trim()) {
      setIsSubmitting(true);
      try {
        await sendFeedback(text);
      } catch {
        // Swallow — don't block exit on feedback failure
      }
    }

    enablePhaserKeys();
    onConfirmExit?.();
  }

  function handleSkip() {
    enablePhaserKeys();
    onConfirmExit?.();
  }

  function handleOverlayClick(e) {
    if (e.target === e.currentTarget) {
      handleSkip();
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[100000] flex items-center justify-center"
          style={{ background: 'rgba(24, 24, 27, 0.72)' }}
          onClick={handleOverlayClick}
        >
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.92 }}
            transition={{ type: 'spring', damping: 22, stiffness: 280 }}
            onClick={(e) => e.stopPropagation()}
          >
            <PixelPanel className="w-[calc(100vw-32px)] max-w-[380px] !p-0 overflow-hidden">
              {/* ── Header ── */}
              <div className="bg-sunny text-ink border-b-4 border-ink px-5 py-3 flex items-center gap-3">
                <div className="w-8 h-8 bg-cloud border-2 border-ink flex items-center justify-center flex-shrink-0 shadow-neo-sm">
                  <LogOut size={16} strokeWidth={3} className="text-ink" />
                </div>
                <h3 className="font-pixel text-sm uppercase tracking-wide m-0 text-shadow-sm leading-tight text-ink">
                  Heading Out?
                </h3>
              </div>

              {/* ── Body ── */}
              <div className="p-5 bg-sky/20">
                <p className="font-pixel text-[9px] text-ink uppercase mb-3 leading-relaxed">
                  How was your session?{' '}
                  <span className="text-action">
                    Drop us a quick note!
                  </span>
                </p>

                <PixelTextarea
                  ref={textareaRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      handleSubmitAndExit();
                    }
                  }}
                  onFocus={disablePhaserKeys}
                  onBlur={enablePhaserKeys}
                  placeholder="Loved it? Had issues? Tell us anything..."
                  className="min-h-[80px] mb-4 !text-[10px]"
                />

                {/* ── Buttons ── */}
                <div className="flex gap-3">
                  <PixelButton
                    onClick={handleSkip}
                    variant="secondary"
                    className="flex-[0.7] !py-2 text-[9px]"
                    disabled={isSubmitting}
                  >
                    Skip
                  </PixelButton>
                  <PixelButton
                    onClick={handleSubmitAndExit}
                    variant="action"
                    className="flex-1 !py-2 text-[9px]"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <span className="flex items-center justify-center gap-2">
                        <Loader2 size={12} className="animate-spin" /> Sending…
                      </span>
                    ) : (
                      <span className="flex items-center justify-center gap-2">
                        <Send size={12} strokeWidth={3} /> Submit
                      </span>
                    )}
                  </PixelButton>
                </div>
              </div>
            </PixelPanel>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
