import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquarePlus, X, Send, Loader2 } from 'lucide-react';
import { sendFeedback } from '../api/client';
import { PixelButton, PixelPanel, PixelTextarea } from './PixelUIComponents';

export default function FeedbackWidget({
  buttonSize = 48,
  iconSize = 20,
  borderWidth = 3,
  compactOffset = false,
  showLabel = false,
  label = "Feedback",
  inline = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState(null); // 'success' | 'error' | null
  const [errorMessage, setErrorMessage] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!text.trim()) return;

    setIsSubmitting(true);
    setStatus(null);
    setErrorMessage('');

    try {
      await sendFeedback(text);
      setStatus('success');
      setTimeout(() => {
        setIsOpen(false);
        setText('');
        setStatus(null);
      }, 2000);
    } catch (error) {
      if (error?.isNetworkError) {
        console.warn('[FeedbackWidget] Feedback service unavailable.');
      } else {
        console.error('[FeedbackWidget] Error sending feedback:', error);
      }
      setStatus('error');

      // Set a more helpful error message
      if (error.response?.error) {
        setErrorMessage(error.response.error);
      } else if (error.message) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Failed to send. Try again!');
      }

      // Log the full error for debugging
      if (error.response && !error?.isNetworkError) {
        console.error('[FeedbackWidget] Response error:', error.response);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <div
        className={inline ? "relative z-[45]" : "fixed z-[45]"}
        style={
          inline
            ? undefined
            : {
                bottom: compactOffset ? 14 : 18,
                right: compactOffset ? 14 : 20,
              }
        }
      >
        <button
          id="hud-feedback"
          aria-label={label}
          onClick={() => setIsOpen(!isOpen)}
          className={
            showLabel
              ? `bg-sunny border-4 border-ink text-ink shadow-neo h-10 px-2 md:px-3 font-pixel text-[10px] uppercase cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all inline-flex items-center justify-center gap-1.5${
                  isOpen ? " active bg-action text-cloud" : ""
                }`
              : `hud-btn${isOpen ? " active" : ""}`
          }
          style={
            showLabel
              ? { position: "relative", minWidth: "40px" }
              : {
                  position: "relative",
                  width: buttonSize,
                  height: buttonSize,
                  borderWidth,
                }
          }
        >
          {!showLabel && <span className="tooltip">{label}</span>}
          <span style={{ fontSize: iconSize, lineHeight: 1 }}>
            <MessageSquarePlus size={iconSize} strokeWidth={2.5} color="currentColor" />
          </span>
          {showLabel && (
            <span className="hidden md:inline leading-none">{label}</span>
          )}
        </button>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed bottom-28 right-5 sm:right-6 z-[99999] w-[calc(100vw-32px)] max-w-[260px] sm:w-[320px] sm:max-w-[320px]"
          >
            <PixelPanel className="flex flex-col w-full !p-0 overflow-hidden">
              <div className="bg-action text-cloud border-b-4 border-ink p-3 flex justify-between items-center">
                <h3 className="font-pixel text-[12px] uppercase tracking-wide flex items-center gap-2 m-0 text-shadow-sm">
                  <MessageSquarePlus size={16} strokeWidth={3} /> Feedback
                </h3>
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-cloud hover:text-sunny transition-colors cursor-pointer"
                >
                  <X size={20} strokeWidth={3} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-4 bg-cloud">
                {status === 'success' ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="py-6 text-center"
                  >
                    <div className="w-12 h-12 bg-grass border-4 border-ink text-ink flex items-center justify-center mx-auto mb-4 shadow-neo-sm">
                      <Send size={24} strokeWidth={2.5} />
                    </div>
                    <p className="font-pixel text-[12px] text-ink uppercase mb-2">Thank you!</p>
                    <p className="font-pixel text-[8px] text-gray-600 uppercase leading-relaxed">
                      Your feedback helps<br/>build a better home.
                    </p>
                  </motion.div>
                ) : (
                  <>
                    <p className="font-pixel text-[9px] text-ink uppercase mb-3 leading-relaxed">
                      Share Your Thoughts
                    </p>
                    <PixelTextarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => e.stopPropagation()}
                      onFocus={() => {
                        const g = window.__phaserGame;
                        const s = g?.scene?.getScene?.("RoomScene");
                        if (s?.input?.keyboard) s.input.keyboard.enabled = false;
                      }}
                      onBlur={() => {
                        const g = window.__phaserGame;
                        const s = g?.scene?.getScene?.("RoomScene");
                        if (s?.input?.keyboard) s.input.keyboard.enabled = true;
                      }}
                      placeholder="Type here..."
                      className="min-h-[100px] mb-3 !text-sm"
                      required
                    />
                    {status === 'error' && (
                      <p className="font-pixel text-[8px] text-alert uppercase mb-3 bg-red-100 p-2 border-2 border-alert leading-relaxed">
                        {errorMessage || 'Failed to send. Try again!'}
                      </p>
                    )}
                    <br />
                    <PixelButton
                      type="submit"
                      disabled={isSubmitting || !text.trim()}
                      className="w-full flex justify-center !py-3"
                      variant="action"
                    >
                      {isSubmitting ? (
                        <span className="flex items-center gap-2">
                          <Loader2 size={16} className="animate-spin" /> SENDING...
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <Send size={16} strokeWidth={3} /> SEND
                        </span>
                      )}
                    </PixelButton>
                  </>
                )}
              </form>
            </PixelPanel>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
