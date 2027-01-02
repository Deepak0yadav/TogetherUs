import { useEffect, useRef, useState } from "react";
import { Armchair, BookOpen, Clapperboard, Flower2, Gamepad2, Headphones, X } from "lucide-react";
import { getTogetherMapData } from "../game/tiledMapData";

const stops = [
  ["move", Armchair, "Your room", "Start in a bedroom. Walk through the opening below your bed to reach the shared space."],
  ["garden-call", Flower2, "Garden call", "Meet at the outdoor table on the right for a video date."],
  ["music", Headphones, "Listen together", "Find the music setup in the middle of the apartment and take turns picking songs."],
  ["games", Gamepad2, "Play together", "Head to the game station on the left. Shared games are available on desktop."],
  ["watch", Clapperboard, "Movie night", "Take a seat by the screen in the bottom-left room to watch videos together."],
  ["study", BookOpen, "Study together", "Visit the desk in the bottom-right room for a shared whiteboard, PDFs and focus tools."],
];

// The plan uses the same tile coordinates as the playable scene.
const zones = getTogetherMapData().featureZones;
function markerStyle(feature) {
  const bounds = zones.find(zone => zone.feature === feature)?.tileBounds;
  const x = bounds ? (bounds.x1 + bounds.x2 + 1) / 2 : 23;
  const y = bounds ? (bounds.y1 + bounds.y2 + 1) / 2 : 12;
  return { left: (x - 11) / 35 * 100 + "%", top: (y - 5) / 38 * 100 + "%" };
}

export default function TutorialOverlay({ open, onComplete, onSkip }) {
  const dialog = useRef(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, [open]);

  if (!open) return null;
  const [, , title, details] = stops[step];
  return (
    <dialog className="room-guide" aria-labelledby="guide-title" ref={dialog} onCancel={onSkip}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "ArrowRight") setStep(i => Math.min(stops.length - 1, i + 1));
        if (event.key === "ArrowLeft") setStep(i => Math.max(0, i - 1));
      }}>
      <header>
        <h2 id="guide-title">Explore your room</h2>
        <button aria-label="Skip tutorial" onClick={onSkip}><X size={20} /></button>
      </header>
      <div className="guide-layout">
        <div className="guide-map">
          <svg viewBox="11 5 35 38" aria-hidden="true">
            <rect x="13" y="7" width="31" height="34" rx="1.4" fill="#ffe1d6" />
            <path fill="#c8dfca" d="M34 7H44V16H34zM31 21h7v6h-7z" />
            <path fill="#efbdc6" d="M14 8h9v8h-9zm10 0h9v8h-9z" />
            <path stroke="#a86874" strokeWidth=".65" fill="none" d="M14 16h5m3 0h2m3 0h17M23.5 7v9M34 7v9M13 30h13v7m6 0v-7h12" />
          </svg>
          {stops.map(([feature, Icon, name], i) => (
            <button key={feature} style={markerStyle(feature)} aria-label={name}
              aria-pressed={step === i} onClick={() => setStep(i)}><Icon size={19} /></button>
          ))}
        </div>
        <div className="guide-details" aria-live="polite">
          <small>{step + 1} / {stops.length}</small>
          <h3>{title}</h3>
          <p>{details}</p>
          <p className="guide-tip">
            <span className="guide-keys">Use the arrow keys to walk. Press <kbd>X</kbd> near an activity to start.</span>
            <span className="guide-touch">Drag to walk, then tap the activity button when it appears.</span>
          </p>
        </div>
      </div>
      <footer>
        <button onClick={step ? () => setStep(step - 1) : onSkip}>{step ? "Back" : "Skip tour"}</button>
        <button className="room-primary" onClick={step === stops.length - 1 ? onComplete : () => setStep(step + 1)}>
          {step === stops.length - 1 ? "Enter room" : "Next"}
        </button>
      </footer>
    </dialog>
  );
}
