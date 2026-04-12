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
      "Head to the garden sitting area and press X to start your cozy garden call together.",
    hintText: "Press X to Start Garden Video Call",
    imageSrc: "/tutorial/garden-video-call.png",
    mobileImageSrc: "/tutorial/mobile-garden-video-call.png",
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
    mobileImageSrc: "/tutorial/mobile-listen-together.png",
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
    mobileImageSrc: "/tutorial/mobile-play-together.png",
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
    mobileImageSrc: "/tutorial/mobile-watch-together.png",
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
    mobileImageSrc: "/tutorial/mobile-study-together.png",
    fallbackLabel: "Study room",
    accentClass: "bg-[#b7efe6]",
  },
];

const blockedKeys = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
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

function MobileJoystickDemo({ compact = false }) {
  return (
    <div className="w-full h-full flex items-center justify-center border-4 border-ink bg-[#c9f0ff] p-1.5">
      <div
        className="w-full border-4 border-ink bg-cloud p-1 shadow-neo-sm"
        style={{ maxWidth: compact ? 168 : 196 }}>
        <div
          className="w-full border-4 border-ink bg-[#86df71]"
          style={{ padding: compact ? 4 : 6 }}>
          <div style={{ height: compact ? 84 : 96 }}>
            <MobileGestureCard
              variant="drag"
              compact={compact}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function MobileGestureCard({ variant, compact = false }) {
  return (
    <div
      className="w-full h-full border-4 border-ink bg-cloud flex flex-col"
      style={{ padding: compact ? 4 : 6, gap: compact ? 4 : 6 }}>
      <div className="relative flex-1 min-h-0 border-4 border-ink bg-[#82dc6a] overflow-hidden">
        {variant === "drag" ? <JoystickDragAnimation compact={compact} /> : null}
      </div>
      <div
        className="text-center font-pixel uppercase text-ink leading-relaxed"
        style={{ fontSize: compact ? 6.5 : 7 }}>
        Hold and drag on map
      </div>
    </div>
  );
}

function JoystickDragAnimation({ compact = false }) {
  return (
    <div className="absolute inset-0">
      <div
        className="absolute rounded-full border-4 border-white/35 bg-white/10"
        style={{
          left: compact ? "24%" : "22%",
          top: compact ? "52%" : "50%",
          width: compact ? 34 : 40,
          height: compact ? 34 : 40,
        }}
      />
      <div
        className="absolute rounded-full border-4 border-[#2d4d7a] bg-[#79b9ff] animate-[mobileJoystickPulse_1.6s_ease-in-out_infinite]"
        style={{
          left: compact ? "29%" : "28%",
          top: compact ? "43%" : "40%",
          width: compact ? 28 : 32,
          height: compact ? 28 : 32,
        }}
      />
      <div
        className="absolute rounded-full border-4 border-[#a87c58] bg-[#f1ddc1] animate-[mobileHandDrag_1.6s_ease-in-out_infinite]"
        style={{
          left: compact ? "25%" : "24%",
          top: compact ? "46%" : "45%",
          width: compact ? 30 : 36,
          height: compact ? 30 : 36,
        }}
      />
    </div>
  );
}

function MobileTutorialPreview({ slide, compact = false }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [slide.id]);

  if (slide.category === "movement") {
    return (
      <div
        className="w-full h-full border-4 border-ink bg-[#0c0d14]"
        style={{ padding: compact ? 4 : 6 }}>
        <div
          className="w-full h-full border-x-4 border-cloud bg-ink"
          style={{ padding: compact ? 3 : 4 }}>
          <div
            className="w-full h-full border-4 border-ink bg-cloud"
            style={{ padding: compact ? 3 : 4 }}>
            <MobileJoystickDemo compact={compact} />
          </div>
        </div>
      </div>
    );
  }

  if ((slide.mobileImageSrc || slide.imageSrc) && !imageFailed) {
    return (
      <div className="w-full h-full border-4 border-ink bg-[#0c0d14] p-2">
        <div className="w-full h-full border-x-4 border-cloud bg-ink p-1.5">
          <div className="w-full h-full border-4 border-ink overflow-hidden bg-black">
            <img
              src={slide.mobileImageSrc || slide.imageSrc}
              alt={slide.title}
              className="block w-full h-full object-contain object-center pixelated md:scale-110 lg:scale-100"
              onError={() => setImageFailed(true)}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full border-4 border-ink bg-[#0c0d14] p-2">
      <div className="w-full h-full border-x-4 border-cloud bg-ink p-1.5">
        <div className="w-full h-full border-4 border-ink bg-cloud p-5 flex items-center justify-center">
          <div className="font-pixel text-[10px] text-ink uppercase text-center leading-relaxed">
            {slide.fallbackLabel}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TutorialOverlay({ open, onComplete, onSkip }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [isMobileDevice, setIsMobileDevice] = useState(false);
  const [mobileViewport, setMobileViewport] = useState({ width: 390, height: 844 });

  useEffect(() => {
    const detectMobile = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const compactViewport = width < 768;
      const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches;
      setIsMobileDevice(Boolean(compactViewport || coarsePointer));
      setMobileViewport({ width, height });
    };

    detectMobile();
    window.addEventListener("resize", detectMobile);
    return () => window.removeEventListener("resize", detectMobile);
  }, []);

  const currentSlides = useMemo(() => tutorialSlides, []);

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
        if (stepIndex === currentSlides.length - 1) {
          onComplete?.();
          return;
        }
        setStepIndex((current) => Math.min(current + 1, currentSlides.length - 1));
      }
    };

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [currentSlides.length, onComplete, onSkip, open, stepIndex]);

  useEffect(() => {
    setStepIndex((current) => Math.min(current, currentSlides.length - 1));
  }, [currentSlides.length]);

  const slide = currentSlides[stepIndex];
  const isLastStep = stepIndex === currentSlides.length - 1;
  const progressLabel = useMemo(
    () => `Step ${stepIndex + 1} of ${currentSlides.length}`,
    [currentSlides.length, stepIndex],
  );
  const mobileHintText = useMemo(() => {
    if (slide.id === "garden-call") return "Tap Join Garden Call";
    if (slide.id === "music") return "Tap Listen Together";
    if (slide.id === "games") return "Tap Play Together";
    if (slide.id === "watch") return "Tap Watch Together";
    if (slide.id === "study") return "Tap Study Together";
    return slide.hintText;
  }, [slide]);
  const isNarrowMobile = mobileViewport.width <= 360;
  const isShortMobile = mobileViewport.height <= 740;
  const isVeryShortMobile = mobileViewport.height <= 680;
  const compactMobileLayout = isNarrowMobile || isShortMobile;

  if (!open) return null;

  if (isMobileDevice) {
    return (
      <div
        className="fixed inset-0 z-[1200] flex items-center justify-center p-4"
        style={{
          background: "rgba(8, 12, 18, 0.36)",
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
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

        <div
          className="relative z-[1] w-full border-4 border-ink bg-cloud shadow-neo overflow-hidden flex flex-col"
          style={{
            width: `min(${isNarrowMobile ? "92vw" : "88vw"}, ${window.innerWidth >= 1024 ? "560px" : window.innerWidth >= 768 ? "460px" : isNarrowMobile ? "360px" : "390px"})`,
            height: `min(calc(100dvh - ${isVeryShortMobile ? "32px" : "48px"}), ${window.innerWidth >= 1024 ? "760px" : window.innerWidth >= 768 ? "640px" : isShortMobile ? "520px" : "560px"})`,
            maxHeight: `min(calc(100dvh - ${isVeryShortMobile ? "32px" : "48px"}), ${window.innerWidth >= 1024 ? "760px" : window.innerWidth >= 768 ? "640px" : isShortMobile ? "520px" : "560px"})`,
          }}>
          <style>{`
            @keyframes mobileJoystickPulse {
              0%, 100% { transform: translate(0, 0) scale(1); opacity: 0.95; }
              50% { transform: translate(10px, -8px) scale(1.02); opacity: 1; }
            }
            @keyframes mobileHandDrag {
              0%, 100% { transform: translate(0, 0) rotate(0deg); }
              50% { transform: translate(16px, -10px) rotate(-8deg); }
            }
          `}</style>

          <div
            className="border-b-4 border-ink bg-sunny"
            style={{ padding: compactMobileLayout ? "8px 10px" : "10px 12px" }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  className="m-0 font-pixel text-ink leading-relaxed"
                  style={{ fontSize: compactMobileLayout ? 10 : 11 }}>
                  {slide.id === "movement"
                    ? "Move With Touch Controls"
                    : slide.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onSkip}
                className="bg-cloud border-4 border-ink text-ink cursor-pointer text-sm flex items-center justify-center shadow-neo-sm active:translate-y-0.5 active:shadow-none shrink-0"
                style={{
                  width: compactMobileLayout ? 34 : 36,
                  height: compactMobileLayout ? 34 : 36,
                }}
                aria-label="Skip tutorial"
                title="Skip tutorial"
              >
                X
              </button>
            </div>
          </div>

          <div
            className="border-b-4 border-ink bg-[#0c0d14] shrink-0"
            style={{
              height: window.innerWidth >= 1024
                ? "clamp(280px, 40vh, 360px)"
                : window.innerWidth >= 768
                ? "clamp(220px, 32vh, 300px)"
                : `clamp(${isVeryShortMobile ? "118px" : "132px"}, ${isVeryShortMobile ? "22vh" : "24vh"}, ${isShortMobile ? "176px" : "200px"})`,
            }}>
            <MobileTutorialPreview
              slide={slide}
              compact={compactMobileLayout}
            />
          </div>

          <div
            className="bg-cloud flex-1 flex flex-col min-h-0"
            style={{ padding: compactMobileLayout ? 10 : 12 }}>
            <p
              className="m-0 font-sans text-ink"
              style={{
                fontSize: compactMobileLayout ? 11 : 12,
                lineHeight: compactMobileLayout ? 1.4 : 1.5,
              }}>
              {slide.category === "movement"
                ? "Touch anywhere on the map to spawn the transparent joystick under your finger, then drag to move."
                : slide.id === "garden-call"
                  ? "Go near the garden sitting area to start a cozy video call together."
                  : slide.id === "music"
                    ? "Go near the music room setup to start listening together."
                    : slide.id === "games"
                      ? "Go near the games setup to open play together."
                      : slide.id === "watch"
                        ? "Go near the sofa area to open watch together."
                        : "Go near the study table to open your study tools."}
            </p>

            {slide.hintText && (
              <div
                className="border-4 border-ink bg-action/10 shadow-neo-sm"
                style={{
                  marginTop: compactMobileLayout ? 6 : 8,
                  padding: compactMobileLayout ? "8px" : "10px",
                }}>
                <div
                  className="font-pixel text-action uppercase"
                  style={{
                    fontSize: compactMobileLayout ? 6.5 : 7,
                    marginBottom: compactMobileLayout ? 3 : 4,
                  }}>
                  In-game prompt
                </div>
                <div
                  className="font-pixel text-ink leading-relaxed"
                  style={{ fontSize: compactMobileLayout ? 7.5 : 8 }}>
                  {mobileHintText}
                </div>
              </div>
            )}

            <div
              className="border-4 border-ink bg-sky/10 shadow-neo-sm"
              style={{
                marginTop: compactMobileLayout ? 6 : 8,
                padding: compactMobileLayout ? "8px" : "10px",
              }}>
              <div
                className="font-pixel text-ink uppercase"
                style={{
                  fontSize: compactMobileLayout ? 6.5 : 7,
                  marginBottom: compactMobileLayout ? 3 : 4,
                }}>
                Quick note
              </div>
              <p
                className="m-0 font-sans text-ink/70 leading-relaxed"
                style={{ fontSize: compactMobileLayout ? 10.5 : 11 }}>
                {slide.category === "movement"
                  ? "Hold and drag to steer with the joystick."
                  : "When you walk near this place, the mobile action button will appear just above the map."}
              </p>
            </div>

            <div
              className="mt-auto flex flex-col"
              style={{
                paddingTop: compactMobileLayout ? 6 : 8,
                gap: compactMobileLayout ? 6 : 8,
              }}>
              <button
                type="button"
                onClick={onSkip}
                className="self-start font-pixel uppercase text-ink/60 bg-transparent border-none cursor-pointer underline underline-offset-4 p-0 shrink-0"
                style={{ fontSize: compactMobileLayout ? 7.5 : 8 }}
              >
                Skip tutorial
              </button>
              <div
                className="grid grid-cols-2 w-full"
                style={{ gap: compactMobileLayout ? 6 : 8 }}>
                <PixelButton
                  type="button"
                  variant="secondary"
                  onClick={() => setStepIndex((current) => Math.max(current - 1, 0))}
                  disabled={stepIndex === 0}
                  className="w-full min-w-0 px-0"
                  style={{ fontSize: compactMobileLayout ? 8.5 : 9 }}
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
                      Math.min(current + 1, currentSlides.length - 1),
                    );
                  }}
                  className="w-full min-w-0 px-0"
                  style={{ fontSize: compactMobileLayout ? 8.5 : 9 }}
                >
                  {isLastStep ? "Finish" : "Next"}
                </PixelButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
