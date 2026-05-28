import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FaStar } from "react-icons/fa";
import { PixelPanel, PixelDivider } from "./PixelUIComponents";

const SECTIONS = [
  {
    heading: "GET STARTED",
    items: [
      "Move with arrow keys or WASD",
      "Walk near players to see their profiles",
      "Click a player to open their profile card",
      "Press E near someone to open interaction options",
    ],
  },
  {
    heading: "LOBBY ACTIONS",
    items: [
      "Proximity audio activates when you're nearby",
      "Mute yourself from the controls bar anytime",
      "Click your avatar to edit your display name",
      "Leave the lobby from the top-right menu",
    ],
  },
  {
    heading: "INVITES & REQUESTS",
    items: [
      "Send a date request from any player's profile card",
      "The other player gets a popup to accept or decline",
      "Accepted invite opens a shared private room",
      "Declined requests disappear quietly — no awkwardness",
    ],
  },
  {
    heading: "SAFETY & PRIVACY",
    items: [
      "Block or report any player from their profile card",
      "Blocked players can no longer contact you",
      "Your position resets each time you enter the lobby",
    ],
  },
];

export default function LobbyInfoModal({ open, onClose }) {
  const panelRef = useRef(null);
  const closeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);

  // Focus management
  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement;
      // Wait for animation frame so the panel is mounted
      requestAnimationFrame(() => closeButtonRef.current?.focus());
    } else if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [open]);

  // ESC to close
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // Dispatch Phaser focus events (same pattern as other lobby modals)
  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent("inviteModalOpen"));
    return () => window.dispatchEvent(new CustomEvent("inviteModalClose"));
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop — blocks Phaser clicks */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[9998]"
            style={{ background: "rgba(0,0,0,0.55)", pointerEvents: "all" }}
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Centering shell — keeps framer-motion y-animation from fighting CSS translate */}
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
            style={{ pointerEvents: "none" }}>
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-label="How to Use the Lobby"
              initial={{ opacity: 0, y: -18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.97 }}
              transition={{ type: "spring", damping: 22, stiffness: 320 }}
              className="w-full max-w-[560px]"
              style={{ pointerEvents: "all" }}
              onClick={(e) => e.stopPropagation()}>
              <PixelPanel className="overflow-hidden max-h-[calc(100dvh-80px)] flex flex-col bg-cloud">
                <div className="bg-sunny border-b-4 border-ink px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-pixel text-[9px] sm:text-[10px] uppercase tracking-wide text-ink truncate">
                      ★ How to Use the Lobby
                      </div>
                    <div className="mt-1 font-pixel text-[6px] text-ink/70 uppercase">
                      Quick guide for movement, social actions, and safety
                    </div>
                  </div>

                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={onClose}
                    aria-label="Close info"
                    className="flex-shrink-0 border-2 border-ink bg-cloud px-2 py-1 font-pixel text-[8px] uppercase text-ink shadow-neo-sm hover:bg-alert hover:text-cloud transition-colors">
                    ✕
                  </button>
                </div>

                <div
                  className="overflow-y-auto flex-1 px-4 py-4 bg-cloud"
                  style={{ scrollbarWidth: "thin" }}>
                  <PixelDivider
                    label="Get Started"
                    className="mt-0 mb-4"
                  />

                  <div className="space-y-4">
                    {SECTIONS.map((section) => (
                      <section
                        key={section.heading}
                        className="border-4 border-ink bg-sky/10 p-3 shadow-neo-sm">
                        <div className="mb-3 inline-flex items-center gap-2 border-2 border-ink bg-sunny px-2 py-1 font-pixel text-[7px] uppercase text-ink">
                          <FaStar size={8} />
                          {section.heading}
                        </div>

                        <ul className="m-0 flex flex-col gap-2 p-0 list-none">
                          {section.items.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-2">
                              <span className="mt-[2px] flex-shrink-0 font-pixel text-[8px] text-ink">
                                ▸
                              </span>
                              <span className="font-sans text-[11px] leading-6 text-ink/80">
                                {item}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>

                  <div className="mt-4 border-4 border-ink bg-cloud px-3 py-2 text-center shadow-neo-sm">
                    <p className="m-0 font-pixel text-[8px] uppercase text-ink/70 leading-relaxed">
                      💬 Need help? Use the main menu or contact support
                      anytime.
                    </p>
                  </div>
                </div>
              </PixelPanel>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}