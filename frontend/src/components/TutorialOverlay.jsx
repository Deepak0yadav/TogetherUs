import React, { useEffect, useMemo, useState } from "react";
import {
  PixelBadge,
  PixelButton,
  PixelPanel,
} from "./PixelUIComponents";

function getTutorialSlides(isMobile) {
  return [
    isMobile
      ? {
          id: "movement-mobile",
          category: "movement",
          title: "Move With Touch Controls",
          description:
            "Touch anywhere on the map to spawn the transparent joystick under your finger, then drag to move. Double-tap anywhere on the map to make your character walk there automatically.",
          accentClass: "bg-sky/25",
          imageSrc: null,
          fallbackLabel: "Touch, drag, and double-tap",
        }
      : {
          id: "movement",
          category: "movement",
          title: "Move Around Your Space",
          description:
            "Use the arrow keys to move around your shared world. Walk near activity spots and press X when you see a prompt.",
          accentClass: "bg-sky/25",
          imageSrc: null,
          fallbackLabel: "Arrow keys + X",
        },
    {
      id: "garden-call",
      category: "feature",
      title: "Garden Video Call",
      description:
        "Go near the garden sitting area to start a cozy video call together.",
      hintText: isMobile ? "Tap Join Garden Call" : "Press X to Start Garden Video Call",
      imageSrc: "/tutorial/garden-video-call.png",
      fallbackLabel: "Garden call",
      accentClass: "bg-grass/20",
    },
    {
      id: "music",
      category: "feature",
      title: "Listen Together",
      description:
        "Walk into the music room to start listening together in sync.",
      hintText: isMobile ? "Tap Listen Together" : "Press X to Listen Together",
      imageSrc: "/tutorial/listen-together.png",
      fallbackLabel: "Music room",
      accentClass: "bg-action/15",
    },
    {
      id: "watch",
      category: "feature",
      title: "Watch Together",
      description:
        "Go to the TV sofa area to open your shared watch-together setup.",
      hintText: isMobile ? "Tap Watch Together" : "Press X to Watch Together",
      imageSrc: "/tutorial/watch-together.png",
      fallbackLabel: "Movie room",
      accentClass: "bg-[#c7befb]",
    },
    {
      id: "study",
      category: "feature",
      title: "Study Tools",
      description:
        "Go near the study table to open whiteboard, PDF, and focus tools together.",
      hintText: isMobile ? "Tap Open Study Tools" : "Press X to Open Study Tools",
      imageSrc: "/tutorial/study-tools.png",
      fallbackLabel: "Study room",
      accentClass: "bg-[#b7efe6]",
    },
  ];
}

const blockedKeys = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "x",
  "X",
]);

function MobileMovementPreview() {
  return (
    <div className="h-full border-4 border-ink bg-[#bfe7ff] p-2 sm:p-4 overflow-hidden">
      <style>
        {`
          @keyframes tutorial-preview-glow {
            0%, 100% { box-shadow: inset 0 0 0 rgba(255,255,255,0.08); }
            50% { box-shadow: inset 0 0 22px rgba(255,255,255,0.12); }
          }
          @keyframes tutorial-card-float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-2px); }
          }
          @keyframes tutorial-joystick-orb {
            0%, 100% { transform: translate(-50%, -50%) translate(0px, 0px); }
            25% { transform: translate(-50%, -50%) translate(10px, -4px); }
            50% { transform: translate(-50%, -50%) translate(18px, 10px); }
            75% { transform: translate(-50%, -50%) translate(6px, 18px); }
          }
          @keyframes tutorial-drag-trace {
            0%, 100% { opacity: 0.15; transform: scale(0.92); }
            50% { opacity: 0.5; transform: scale(1); }
          }
          @keyframes tutorial-finger-swipe {
            0%, 100% { transform: translate(0px, 0px) scale(1); opacity: 0.82; }
            25% { transform: translate(0px, 0px) scale(1); opacity: 0.9; }
            65% { transform: translate(14px, 12px) scale(0.95); opacity: 0.94; }
            85% { transform: translate(14px, 12px) scale(0.95); opacity: 0; }
          }
          @keyframes tutorial-tap-ping {
            0%, 100% { transform: translate(-50%, -50%) scale(0.55); opacity: 0; }
            18% { transform: translate(-50%, -50%) scale(0.82); opacity: 0.7; }
            42% { transform: translate(-50%, -50%) scale(1.28); opacity: 0; }
          }
          @keyframes tutorial-avatar-walk {
            0%, 24% { transform: translate(0px, 0px); }
            70%, 100% { transform: translate(34px, -22px); }
          }
          @keyframes tutorial-avatar-shadow {
            0%, 30% { transform: scale(1); }
            70%, 100% { transform: scale(0.8); }
          }
          @keyframes tutorial-finger-tap {
            0%, 100% { transform: translate(-50%, -50%) translate(0px, 0px) scale(1); opacity: 0; }
            10% { transform: translate(-50%, -50%) translate(0px, 0px) scale(1); opacity: 0.9; }
            18% { transform: translate(-50%, -50%) translate(0px, 3px) scale(0.9); opacity: 0.95; }
            26% { transform: translate(-50%, -50%) translate(0px, 0px) scale(1); opacity: 0.95; }
            38% { transform: translate(-50%, -50%) translate(0px, 3px) scale(0.9); opacity: 0.95; }
            48% { transform: translate(-50%, -50%) translate(0px, 0px) scale(1); opacity: 0.88; }
            62% { opacity: 0; }
          }
        `}
      </style>

      <div
        className="h-full rounded-[18px] border-4 border-ink bg-[#72cb62] shadow-neo-sm overflow-hidden relative"
        style={{ animation: "tutorial-preview-glow 3s ease-in-out infinite" }}
      >
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.15) 1px, transparent 1px)",
            backgroundSize: "36px 36px",
          }}
        />
        <div className="absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/12 via-white/0 to-transparent" />

        <div className="relative z-10 flex h-full flex-col gap-2 p-2 sm:gap-3 sm:p-3">
          <div className="shrink-0 rounded-[12px] border-4 border-ink bg-[#f7e3b5] px-2 py-2 sm:px-3">
            <div className="font-pixel text-center text-[7px] sm:text-[9px] text-ink leading-snug tracking-[0.08em]">
              TOUCH THE MAP TO MOVE
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-action border border-ink" />
              <span className="font-pixel text-[6px] sm:text-[8px] text-ink/70">
                Drag or double tap
              </span>
            </div>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
            <div
              className="flex min-h-0 flex-col rounded-[14px] border-4 border-ink bg-[rgba(250,248,240,0.94)] p-1.5 sm:p-2"
              style={{ animation: "tutorial-card-float 3.4s ease-in-out infinite" }}
            >
              <div className="shrink-0 text-center font-pixel text-[6px] sm:text-[8px] text-ink/80 tracking-[0.08em]">
                HOLD + DRAG
              </div>
              <div className="relative mt-1 min-h-0 flex-1 overflow-hidden rounded-[10px] border-2 border-ink/60 bg-[linear-gradient(180deg,#86d97a_0%,#74cb6a_100%)]">
                <div
                  className="absolute left-[19%] top-[22%] h-[34%] w-[42%] rounded-full border-2 border-white/35"
                  style={{ animation: "tutorial-drag-trace 2.1s ease-in-out infinite" }}
                />
                <div
                  className="absolute left-[19%] top-[22%] h-[34%] w-[42%] rounded-full border border-white/15"
                  style={{ animation: "tutorial-drag-trace 2.1s ease-in-out infinite 0.18s" }}
                />
                <div className="absolute left-[25%] top-[58%] h-2.5 w-10 rounded-full border-2 border-ink bg-[#5cb8ff]" />

                <div className="absolute left-[41%] top-[60%] h-9 w-9 rounded-full border-2 border-white/45 bg-white/10" />
                <div
                  className="absolute left-[58%] top-[71%] h-6 w-6 rounded-full border border-white/75"
                  style={{
                    background:
                      "radial-gradient(circle at 35% 35%, rgba(255,255,255,0.96), rgba(255,255,255,0.7) 70%, rgba(255,255,255,0.26))",
                    animation: "tutorial-joystick-orb 2.1s ease-in-out infinite",
                  }}
                />
                <div
                  className="absolute left-[47%] top-[56%] h-7 w-7 rounded-full"
                  style={{
                    background: "rgba(255, 228, 196, 0.95)",
                    border: "2px solid rgba(40, 40, 40, 0.9)",
                    borderRadius: "40% 40% 48% 48%",
                    animation: "tutorial-finger-swipe 2.1s ease-in-out infinite",
                  }}
                >
                  <div className="absolute left-1/2 top-[-8px] h-3 w-3 -translate-x-1/2 rounded-full bg-[rgba(255,228,196,0.95)] border-2 border-[rgba(40,40,40,0.9)]" />
                </div>
              </div>
            </div>

            <div
              className="flex min-h-0 flex-col rounded-[14px] border-4 border-ink bg-[rgba(250,248,240,0.94)] p-1.5 sm:p-2"
              style={{ animation: "tutorial-card-float 3.4s ease-in-out infinite 0.18s" }}
            >
              <div className="shrink-0 text-center font-pixel text-[6px] sm:text-[8px] text-ink/80 tracking-[0.08em]">
                DOUBLE TAP
              </div>
              <div className="relative mt-1 min-h-0 flex-1 overflow-hidden rounded-[10px] border-2 border-ink/60 bg-[linear-gradient(180deg,#86d97a_0%,#74cb6a_100%)]">
                <div className="absolute right-[18%] top-[20%] h-2.5 w-10 rounded-full border-2 border-ink bg-[#f6f3ea]" />

                <div className="absolute left-[30%] top-[50%] h-3 w-8 rounded-full bg-black/15" />
                <div
                  className="absolute left-[38%] top-[45%] h-4 w-4 rounded-full bg-action border-2 border-ink"
                  style={{ animation: "tutorial-avatar-walk 1.9s ease-in-out infinite" }}
                />
                <div
                  className="absolute left-[39%] top-[59%] h-1.5 w-4 rounded-full bg-black/20"
                  style={{ animation: "tutorial-avatar-shadow 1.9s ease-in-out infinite" }}
                />
                <div
                  className="absolute left-[28%] top-[39%] h-10 w-10 rounded-full border-4 border-action/30"
                  style={{ animation: "tutorial-tap-ping 1.9s ease-out infinite" }}
                />
                <div
                  className="absolute left-[28%] top-[39%] h-10 w-10 rounded-full border-4 border-action/30"
                  style={{ animation: "tutorial-tap-ping 1.9s ease-out infinite 0.14s" }}
                />
                <div
                  className="absolute left-[47%] top-[52%] h-7 w-7 rounded-full"
                  style={{
                    background: "rgba(255, 228, 196, 0.95)",
                    border: "2px solid rgba(40, 40, 40, 0.9)",
                    borderRadius: "40% 40% 48% 48%",
                    animation: "tutorial-finger-tap 1.9s ease-in-out infinite",
                  }}
                >
                  <div className="absolute left-1/2 top-[-8px] h-3 w-3 -translate-x-1/2 rounded-full bg-[rgba(255,228,196,0.95)] border-2 border-[rgba(40,40,40,0.9)]" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TutorialPreview({ slide, isMobile }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [slide.id]);

  const previewWrapClass = "h-full flex items-center justify-center p-3 sm:p-6";
  const previewFrameClass =
    "w-full max-w-[560px] h-[210px] sm:h-[400px] border-4 border-ink bg-black shadow-neo overflow-hidden";
  const previewBodyClass = "h-full bg-cloud p-2.5 sm:p-5";
  const renderPreviewShell = (content) => (
    <div className={previewWrapClass}>
      <div className={previewFrameClass}>
        <div className="h-5 bg-ink/85 border-b-4 border-ink" />
        <div className={previewBodyClass}>{content}</div>
      </div>
    </div>
  );

  if (slide.category === "movement" && isMobile) {
    return renderPreviewShell(<MobileMovementPreview />);
  }

  if (slide.category === "movement") {
    return renderPreviewShell(
      <div className="h-full border-4 border-ink bg-sky/15 p-4 sm:p-5">
        <div className="h-full flex flex-col justify-center gap-5">
          <div className="flex justify-center">
            <PixelBadge variant="action" className="text-[9px] px-3 py-2">
              WALK WITH ARROW KEYS
            </PixelBadge>
          </div>
          <div className="mx-auto grid grid-cols-3 gap-3 w-fit">
            <KeyCap className="col-start-2">↑</KeyCap>
            <KeyCap>←</KeyCap>
            <KeyCap>↓</KeyCap>
            <KeyCap>→</KeyCap>
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-3 items-center border-4 border-ink bg-sunny/20 p-4 shadow-neo-sm">
            <KeyCap className="min-w-[72px] bg-sunny">X</KeyCap>
            <p className="m-0 font-sans text-sm text-ink/70 leading-relaxed">
              Press <span className="font-semibold text-ink">X</span> when you
              see an in-room action prompt.
            </p>
          </div>
          <div className="border-4 border-ink bg-cloud/90 p-4 shadow-neo-sm">
            <div className="font-pixel text-[9px] text-ink uppercase mb-2">
              Movement guide
            </div>
            <p className="m-0 font-sans text-sm text-ink/70 leading-relaxed">
              Up Arrow = up, Left Arrow = left, Down Arrow = down, and Right Arrow = right.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (slide.imageSrc && !imageFailed) {
    return renderPreviewShell(
      <div className="h-full border-4 border-ink overflow-hidden bg-black">
        <img
          src={slide.imageSrc}
          alt={slide.title}
          className="block w-full h-full object-contain pixelated"
          onError={() => setImageFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className={`${previewWrapClass} ${slide.accentClass}`}>
      <div className={previewFrameClass}>
        <div className="h-5 bg-ink/85 border-b-4 border-ink" />
        <div className={previewBodyClass}>
          <div className="h-full border-4 border-ink bg-cloud p-5 flex flex-col items-center justify-center gap-4">
            <div className="font-pixel text-[10px] text-ink uppercase text-center leading-relaxed">
              {slide.fallbackLabel}
            </div>
            <div className="border-4 border-ink bg-ink text-cloud font-pixel text-[9px] px-4 py-3 text-center leading-relaxed">
              {slide.hintText}
            </div>
          </div>
        </div>
      </div>
      <p className="m-0 text-center font-sans text-xs text-ink/60 max-w-[340px] leading-relaxed">
        Exact walkthrough screenshot will appear here when the matching image
        asset is available.
      </p>
    </div>
  );
}

function KeyCap({ children, className = "" }) {
  return (
    <div
      className={`min-w-[84px] border-4 border-ink bg-cloud px-3 py-4 text-center font-pixel text-[10px] text-ink shadow-neo-sm ${className}`}
    >
      <span className="inline-flex items-center justify-center w-full text-[22px] font-bold leading-none font-sans">
        {children}
      </span>
    </div>
  );
}

export default function TutorialOverlay({
  open,
  onComplete,
  onSkip,
  isMobile = false,
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const tutorialSlides = useMemo(() => getTutorialSlides(isMobile), [isMobile]);

  useEffect(() => {
    setStepIndex(0);
  }, [isMobile, open]);

  useEffect(() => {
    if (!open) return undefined;

    const stopGameInput = (event) => {
      if (!blockedKeys.has(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
    };

    window.addEventListener("keydown", stopGameInput, true);
    return () => window.removeEventListener("keydown", stopGameInput, true);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    const handleKeydown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onSkip?.();
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (stepIndex === tutorialSlides.length - 1) {
          onComplete?.();
          return;
        }
        setStepIndex((current) => Math.min(current + 1, tutorialSlides.length - 1));
      }
    };

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [onComplete, onSkip, open, stepIndex]);

  const slide = tutorialSlides[stepIndex];
  const isLastStep = stepIndex === tutorialSlides.length - 1;
  const progressLabel = useMemo(
    () => `Step ${stepIndex + 1} of ${tutorialSlides.length}`,
    [stepIndex],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center p-4 sm:p-6"
      style={{
        background: "rgba(0, 0, 0, 0.5)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
      }}
    >
      <div
        className="absolute inset-0 opacity-10 pointer-events-none"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.85) 1px, transparent 1px)",
          backgroundSize: "6px 6px",
        }}
      />

      <PixelPanel className="relative z-[1] w-full max-w-[980px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden">
        <div className="border-b-4 border-ink bg-sunny px-3 py-2.5 sm:px-5 sm:py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-1.5 flex flex-wrap gap-2 items-center">
              <PixelBadge variant="action">{progressLabel}</PixelBadge>
              <PixelBadge variant="default">FIRST LOGIN GUIDE</PixelBadge>
            </div>
            <h2 className="m-0 font-pixel text-[11px] sm:text-sm text-ink leading-relaxed">
              {slide.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="bg-cloud border-2 border-ink text-ink cursor-pointer text-sm w-8 h-8 flex items-center justify-center hover:bg-alert hover:text-cloud transition-none shadow-neo-sm active:shadow-none active:translate-y-0.5"
            aria-label="Skip tutorial"
            title="Skip tutorial"
          >
            X
          </button>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)] lg:min-h-[min(680px,calc(100dvh-9rem))]">
          <div className="border-b-4 lg:border-b-0 lg:border-r-4 border-ink bg-[#10131e] min-h-[240px] sm:min-h-[360px]">
            <TutorialPreview slide={slide} isMobile={isMobile} />
          </div>

          <div className="p-3 sm:p-6 bg-cloud flex flex-col min-h-0">
            <div className="mb-3">
              <p className="m-0 font-sans text-[13px] sm:text-base text-ink leading-relaxed">
                {slide.description}
              </p>
            </div>

            {slide.hintText && (
              <div className="border-4 border-ink bg-action/10 px-3 py-3 sm:px-4 sm:py-4 shadow-neo-sm mb-3">
                <div className="font-pixel text-[9px] text-action uppercase mb-2">
                  In-game prompt
                </div>
                <div className="font-pixel text-[9px] sm:text-[10px] text-ink leading-relaxed">
                  {slide.hintText}
                </div>
              </div>
            )}

            <div className="border-4 border-ink bg-sky/10 px-3 py-3 sm:px-4 sm:py-4 shadow-neo-sm">
              <div className="font-pixel text-[9px] text-ink uppercase mb-2">
                Quick note
              </div>
              <p className="m-0 font-sans text-[12px] sm:text-sm text-ink/70 leading-relaxed">
                {slide.category === "movement"
                  ? isMobile
                    ? "Hold and drag to steer with the joystick. A quick double-tap on the map makes your character walk there."
                    : "You can finish this guide first, then start exploring at your own pace."
                  : isMobile
                    ? "When you walk near this place, the mobile action button will appear just above the map."
                    : "Whenever you reach this room in the apartment, the same prompt will guide you in-game."}
              </p>
            </div>

            <div className="mt-auto pt-3 sm:pt-6 flex flex-wrap gap-2 sm:gap-3 justify-between items-center">
              <button
                type="button"
                onClick={onSkip}
                className="font-pixel text-[9px] sm:text-[10px] uppercase text-ink/60 bg-transparent border-none cursor-pointer underline underline-offset-4"
              >
                Skip tutorial
              </button>
              <div className="flex gap-3">
                <PixelButton
                  type="button"
                  variant="secondary"
                  onClick={() => setStepIndex((current) => Math.max(current - 1, 0))}
                  disabled={stepIndex === 0}
                  className="min-w-[90px] sm:min-w-[104px] px-4 py-2.5 sm:px-5 sm:py-3 text-[10px]"
                >
                  Back
                </PixelButton>
                <PixelButton
                  type="button"
                  variant={isLastStep ? "action" : "primary"}
                  onClick={() => {
                    if (isLastStep) {
                      onComplete?.();
                      return;
                    }
                    setStepIndex((current) =>
                      Math.min(current + 1, tutorialSlides.length - 1),
                    );
                  }}
                  className="min-w-[100px] sm:min-w-[120px] px-4 py-2.5 sm:px-5 sm:py-3 text-[10px]"
                >
                  {isLastStep ? "Finish" : "Next"}
                </PixelButton>
              </div>
            </div>
          </div>
        </div>
      </PixelPanel>
    </div>
  );
}
