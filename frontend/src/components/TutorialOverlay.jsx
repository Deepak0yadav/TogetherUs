import React, { useEffect, useMemo, useState } from "react";
import {
  PixelBadge,
  PixelButton,
  PixelPanel,
} from "./PixelUIComponents";

const tutorialSlides = [
  {
    id: "movement",
    category: "movement",
    title: "Move Around Your Space",
    description:
      "Use W or Up Arrow to go up, S or Down Arrow to go down, A or Left Arrow to go left, and D or Right Arrow to go right. Walk near activity spots and press X when you see a prompt.",
    accentClass: "bg-sky/25",
    imageSrc: null,
    fallbackLabel: "WASD or arrow keys + X",
  },
  {
    id: "garden-call",
    category: "feature",
    title: "Garden Video Call",
    description:
      "Head to the garden sitting area and press X to start your cozy garden call together.",
    hintText: "Press X to Start Garden Video Call",
    imageSrc: "/tutorial/garden-video-call.png",
    fallbackLabel: "Garden call",
    accentClass: "bg-grass/20",
  },
  {
    id: "music",
    category: "feature",
    title: "Listen Together",
    description:
      "Walk into the music room and press X to start listening together in sync.",
    hintText: "Press X to Listen Together",
    imageSrc: "/tutorial/listen-together.png",
    fallbackLabel: "Music room",
    accentClass: "bg-action/15",
  },
  {
    id: "games",
    category: "feature",
    title: "Play Together",
    description:
      "Visit the games room and press X to jump into a shared play session.",
    hintText: "Press X to Play Together",
    imageSrc: "/tutorial/play-together.png",
    fallbackLabel: "Games room",
    accentClass: "bg-sunny/25",
  },
  {
    id: "watch",
    category: "feature",
    title: "Watch Together",
    description:
      "Go to the movie room and press X to open your shared watch-together setup.",
    hintText: "Press X to Watch Together",
    imageSrc: "/tutorial/watch-together.png",
    fallbackLabel: "Movie room",
    accentClass: "bg-[#c7befb]",
  },
  {
    id: "study",
    category: "feature",
    title: "Study Tools",
    description:
      "Open the study room with X to access whiteboard, PDF, and focus tools.",
    hintText: "Press X to Open Study Tools",
    imageSrc: "/tutorial/study-tools.png",
    fallbackLabel: "Study room",
    accentClass: "bg-[#b7efe6]",
  },
];

const blockedKeys = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "w",
  "W",
  "a",
  "A",
  "s",
  "S",
  "d",
  "D",
  "x",
  "X",
]);

function TutorialPreview({ slide }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [slide.id]);

  const previewWrapClass = "h-full flex items-center justify-center p-5 sm:p-6";
  const previewFrameClass =
    "w-full max-w-[560px] h-[360px] sm:h-[400px] border-4 border-ink bg-black shadow-neo overflow-hidden";
  const previewBodyClass = "h-full bg-cloud p-4 sm:p-5";
  const renderPreviewShell = (content) => (
    <div className={previewWrapClass}>
      <div className={previewFrameClass}>
        <div className="h-5 bg-ink/85 border-b-4 border-ink" />
        <div className={previewBodyClass}>{content}</div>
      </div>
    </div>
  );

  if (slide.category === "movement") {
    return renderPreviewShell(
      <div className="h-full border-4 border-ink bg-sky/15 p-4 sm:p-5">
        <div className="h-full flex flex-col justify-center gap-5">
          <div className="flex justify-center">
            <PixelBadge variant="action" className="text-[9px] px-3 py-2">
              WALK WITH WASD OR ARROW KEYS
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
              Also works with WASD
            </div>
            <p className="m-0 font-sans text-sm text-ink/70 leading-relaxed">
              W or Up Arrow = up, A or Left Arrow = left, S or Down Arrow = down, and D or Right Arrow = right.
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
          className="block w-full h-full object-cover pixelated"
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

export default function TutorialOverlay({ open, onComplete, onSkip }) {
  const [stepIndex, setStepIndex] = useState(0);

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

      <PixelPanel className="relative z-[1] w-full max-w-[980px] overflow-hidden">
        <div className="border-b-4 border-ink bg-sunny px-4 py-3 sm:px-5 sm:py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap gap-2 items-center">
              <PixelBadge variant="action">{progressLabel}</PixelBadge>
              <PixelBadge variant="default">FIRST LOGIN GUIDE</PixelBadge>
            </div>
            <h2 className="m-0 font-pixel text-xs sm:text-sm text-ink leading-relaxed">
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

        <div className="grid lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
          <div className="border-b-4 lg:border-b-0 lg:border-r-4 border-ink bg-[#10131e] min-h-[280px] sm:min-h-[360px]">
            <TutorialPreview slide={slide} />
          </div>

          <div className="p-5 sm:p-6 bg-cloud flex flex-col min-h-[360px] sm:min-h-[400px]">
            <div className="mb-4">
              <p className="m-0 font-sans text-base text-ink leading-relaxed">
                {slide.description}
              </p>
            </div>

            {slide.hintText && (
              <div className="border-4 border-ink bg-action/10 px-4 py-4 shadow-neo-sm mb-4">
                <div className="font-pixel text-[9px] text-action uppercase mb-2">
                  In-game prompt
                </div>
                <div className="font-pixel text-[10px] text-ink leading-relaxed">
                  {slide.hintText}
                </div>
              </div>
            )}

            <div className="border-4 border-ink bg-sky/10 px-4 py-4 shadow-neo-sm">
              <div className="font-pixel text-[9px] text-ink uppercase mb-2">
                Quick note
              </div>
              <p className="m-0 font-sans text-sm text-ink/70 leading-relaxed">
                {slide.category === "movement"
                  ? "You can finish this guide first, then start exploring at your own pace."
                  : "Whenever you reach this room in the apartment, the same prompt will guide you in-game."}
              </p>
            </div>

            <div className="mt-auto pt-6 flex flex-wrap gap-3 justify-between items-center">
              <button
                type="button"
                onClick={onSkip}
                className="font-pixel text-[10px] uppercase text-ink/60 bg-transparent border-none cursor-pointer underline underline-offset-4"
              >
                Skip tutorial
              </button>
              <div className="flex gap-3">
                <PixelButton
                  type="button"
                  variant="secondary"
                  onClick={() => setStepIndex((current) => Math.max(current - 1, 0))}
                  disabled={stepIndex === 0}
                  className="min-w-[104px]"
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
                  className="min-w-[120px]"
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
