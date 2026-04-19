import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  FiMaximize,
  FiMinimize,
  FiPause,
  FiPlay,
  FiSquare,
  FiVolume2,
  FiVolumeX,
  FiZoomIn,
  FiZoomOut,
} from "react-icons/fi";
import { Hourglass } from "lucide-react";
import { uploadPdf } from "../api/client";

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const TIMES_UP_SOUND_SRC = "/audio/together-us-times-up-sound.mp3";
const TIMER_MUSIC_SRC = "/audio/together-us-music.mp3";
const FULLSCREEN_MIN_ZOOM = 0.1;
const FULLSCREEN_MAX_ZOOM = 4;
const FULLSCREEN_ZOOM_STEP = 0.25;
const MAX_PDF_UPLOAD_BYTES = 15 * 1024 * 1024;
const PRESS_ANIM_CLASS =
  "hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all";
const PRESS_ANIM_SUBTLE_CLASS =
  "active:translate-y-px active:translate-x-px transition-transform";

const overlayStyle = {
  position: "fixed",
  top: 48,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: 50,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  background: "rgba(0,0,0,0.84)",
  backdropFilter: "blur(8px)",
};

const panelStyle = {
  width: "min(96%, 980px)",
  height: "min(88vh, 850px)",
  display: "flex",
  flexDirection: "column",
  border: "4px solid #000",
  background: "#fff",
  boxShadow: "8px 8px 0 rgba(0,0,0,1)",
  padding: "2px 10px 10px",
  color: "#000",
};

const compactPanelStyle = {
  width: "min(94%, 520px)",
  display: "flex",
  flexDirection: "column",
  border: "4px solid #000",
  background: "#fff",
  boxShadow: "8px 8px 0 rgba(0,0,0,1)",
  padding: "2px 10px 10px",
  color: "#000",
};

function toSafePage(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.floor(parsed));
}

function normalizeRoomId(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function formatTime(seconds) {
  const safe = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function clampFullscreenZoom(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(FULLSCREEN_MAX_ZOOM, Math.max(FULLSCREEN_MIN_ZOOM, parsed));
}

function isPdfRenderCancellation(error) {
  const name = typeof error?.name === "string" ? error.name : "";
  const message = typeof error?.message === "string" ? error.message : "";
  return (
    name === "RenderingCancelledException" ||
    message.includes("Rendering cancelled") ||
    message.includes("Cannot use the same canvas during multiple render() operations")
  );
}

export default function PDFStudyPanel({
  socket,
  roomId,
  initialSharedPdf,
  onClose,
  isFullscreen = false,
}) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [pendingFileName, setPendingFileName] = useState("");
  const [pdfUrl, setPdfUrl] = useState(null);
  const [mode, setMode] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [numPages, setNumPages] = useState(0);
  const [focusDurationMin, setFocusDurationMin] = useState("25");
  const [focusDurationHours, setFocusDurationHours] = useState("0");
  const [focusDurationMinutes, setFocusDurationMinutes] = useState("25");
  const [focusRemaining, setFocusRemaining] = useState(25 * 60);
  const [focusTotal, setFocusTotal] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusStarted, setFocusStarted] = useState(false);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [showExitFocusConfirm, setShowExitFocusConfirm] = useState(false);
  const [showSharedStopConfirm, setShowSharedStopConfirm] = useState(false);
  const [focusNotice, setFocusNotice] = useState("");
  const [alarmActive, setAlarmActive] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const [pdfFullscreen, setPdfFullscreen] = useState(false);
  const [fsZoom, setFsZoom] = useState(1);
  const [fsFitZoom, setFsFitZoom] = useState(1);
  const [isFsZoomAuto, setIsFsZoomAuto] = useState(true);

  const normalScrollContainerRef = useRef(null);
  const pageCanvasRefsRef = useRef(new Map());
  const pageContainerRefsRef = useRef(new Map());
  const pageViewportCoverageRef = useRef(new Map());
  const pageRef = useRef(1);
  const skipAutoScrollToPageRef = useRef(false);
  const fsCanvasRef = useRef(null);
  const fsContainerRef = useRef(null);
  const fsDragRef = useRef({ isDragging: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const pdfDocRef = useRef(null);
  const pageRenderTasksRef = useRef(new Map());
  const fsCanvasRenderTaskRef = useRef(null);
  const suppressSyncRef = useRef(false);
  const lastSharedRevisionRef = useRef(0);
  const lastRemotePageRef = useRef(1);
  const lastRemoteUrlRef = useRef("");
  const privateTimerRef = useRef(null);
  const localPauseIntentRef = useRef(false);
  const localStopIntentRef = useRef(false);
  const noticeTimeoutRef = useRef(null);
  const pauseIntentTimeoutRef = useRef(null);
  const timesUpAudioRef = useRef(null);
  const musicAudioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const localMuteIntentRef = useRef(false);

  const normalizeFocusDuration = useCallback((value) => {
    const numeric = Number(value);
    return Math.min(Math.max(Number.isFinite(numeric) ? numeric : 25, 1), 720);
  }, []);

  const normalizeDurationParts = useCallback((hoursValue, minutesValue) => {
    const parsedHours = Number(hoursValue);
    const parsedMinutes = Number(minutesValue);
    const safeHours = Math.min(12, Math.max(0, Number.isFinite(parsedHours) ? Math.floor(parsedHours) : 0));
    const safeMinutes = Math.min(59, Math.max(0, Number.isFinite(parsedMinutes) ? Math.floor(parsedMinutes) : 0));
    const totalMinutes = normalizeFocusDuration(safeHours * 60 + safeMinutes);
    const normalizedHours = Math.floor(totalMinutes / 60);
    const normalizedMinutes = totalMinutes % 60;

    return {
      hours: normalizedHours,
      minutes: normalizedMinutes,
      totalMinutes,
    };
  }, [normalizeFocusDuration]);

  const syncDurationInputsFromTotalMinutes = useCallback((value) => {
    const safeMinutes = normalizeFocusDuration(value);
    const hours = Math.floor(safeMinutes / 60);
    const minutes = safeMinutes % 60;
    setFocusDurationHours(String(hours));
    setFocusDurationMinutes(String(minutes).padStart(2, "0"));
  }, [normalizeFocusDuration]);

  const commitDurationInputs = useCallback(() => {
    const normalized = normalizeDurationParts(focusDurationHours, focusDurationMinutes);
    setFocusDurationHours(String(normalized.hours));
    setFocusDurationMinutes(String(normalized.minutes).padStart(2, "0"));
    setFocusDurationMin(String(normalized.totalMinutes));
  }, [focusDurationHours, focusDurationMinutes, normalizeDurationParts]);

  const isSharedMode = mode === "shared";
  const hasActiveFocusTimer = focusRunning || (focusStarted && focusRemaining > 0);

  useEffect(() => {
    const updateViewport = () => {
      setIsCompactViewport(window.innerWidth < 640);
    };

    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => {
      window.removeEventListener("resize", updateViewport);
    };
  }, []);

  const clearPrivateTimer = useCallback(() => {
    if (privateTimerRef.current) {
      clearInterval(privateTimerRef.current);
      privateTimerRef.current = null;
    }
  }, []);

  const stopPrivateFocus = useCallback(() => {
    clearPrivateTimer();
    setFocusRunning(false);
    setFocusStarted(false);
    const duration = Math.max(1, Number(focusDurationMin) || 25) * 60;
    setFocusTotal(duration);
    setFocusRemaining(duration);
  }, [clearPrivateTimer, focusDurationMin]);

  const showTransientNotice = useCallback((message) => {
    if (!message) return;
    setFocusNotice(message);
    if (noticeTimeoutRef.current) {
      clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = setTimeout(() => {
      setFocusNotice("");
      noticeTimeoutRef.current = null;
    }, 2200);
  }, []);

  const ensureTimesUpAudio = useCallback(() => {
    if (timesUpAudioRef.current) return timesUpAudioRef.current;
    const audio = new Audio(TIMES_UP_SOUND_SRC);
    audio.preload = "auto";
    audio.volume = 1;
    audio.loop = true;
    timesUpAudioRef.current = audio;
    return audio;
  }, []);

  const ensureAudioReady = useCallback(async () => {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return true;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new Ctx();
    }

    if (audioCtxRef.current.state === "suspended") {
      try {
        await audioCtxRef.current.resume();
      } catch {
        return false;
      }
    }

    return audioCtxRef.current.state === "running";
  }, []);

  const playCompletionSound = useCallback(async () => {
    const ready = await ensureAudioReady();
    if (!ready) return;
    const audio = ensureTimesUpAudio();
    try {
      audio.pause();
      audio.currentTime = 0;
      setAlarmActive(true);
      await audio.play();
    } catch {
      // No-op: browser autoplay policies can block sound before user interaction.
    }
  }, [ensureAudioReady, ensureTimesUpAudio]);

  const stopCompletionSound = useCallback(() => {
    const audio = timesUpAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setAlarmActive(false);
  }, []);

  const ensureMusicAudio = useCallback(() => {
    if (musicAudioRef.current) return musicAudioRef.current;
    const audio = new Audio(TIMER_MUSIC_SRC);
    audio.loop = true;
    audio.volume = 0.25;
    audio.preload = "auto";
    musicAudioRef.current = audio;
    return audio;
  }, []);

  const startBackgroundMusic = useCallback(async () => {
    if (!musicEnabled) return;
    const ready = await ensureAudioReady();
    if (!ready) return;
    const audio = ensureMusicAudio();
    try {
      await audio.play();
    } catch {
      // No-op: browser autoplay policies can block sound before user interaction.
    }
  }, [ensureAudioReady, ensureMusicAudio, musicEnabled]);

  const stopBackgroundMusic = useCallback((reset = false) => {
    const audio = musicAudioRef.current;
    if (!audio) return;
    audio.pause();
    if (reset) audio.currentTime = 0;
  }, []);

  useEffect(() => {
    const unlock = () => {
      ensureAudioReady();
    };

    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchstart", unlock);

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
  }, [ensureAudioReady]);

  useEffect(() => {
    if (focusStarted && focusRunning && focusRemaining > 0 && musicEnabled) {
      startBackgroundMusic();
      return;
    }
    stopBackgroundMusic(false);
  }, [focusRemaining, focusRunning, focusStarted, musicEnabled, startBackgroundMusic, stopBackgroundMusic]);

  useEffect(() => {
    const localRoomId = normalizeRoomId(roomId);
    const incomingRoomId = normalizeRoomId(initialSharedPdf?.roomId);
    const incomingOpen = Boolean(initialSharedPdf?.open);
    const incomingUrl =
      typeof initialSharedPdf?.url === "string" ? initialSharedPdf.url.trim() : "";
    const incomingPage = toSafePage(initialSharedPdf?.page || 1);
    const incomingRevision = Number(initialSharedPdf?.revision || 0);

    if (!localRoomId || incomingRoomId !== localRoomId) return;
    if (!incomingOpen) return;
    if (Number.isFinite(incomingRevision) && incomingRevision > 0) {
      if (incomingRevision <= lastSharedRevisionRef.current) return;
      lastSharedRevisionRef.current = incomingRevision;
    }

    suppressSyncRef.current = true;
    lastRemotePageRef.current = incomingPage;
    lastRemoteUrlRef.current = incomingUrl;
    setError("");
    setPendingFileName("");
    setMode("shared");
    setPdfUrl(incomingUrl || null);
    setPage(incomingPage);
  }, [initialSharedPdf, roomId]);

  const onFilePicked = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Please select a PDF file.");
      return;
    }

    if (file.size > MAX_PDF_UPLOAD_BYTES) {
      setError("PDF is too large. Maximum size is 15MB.");
      return;
    }

    try {
      setUploading(true);
      setError("");
      const result = await uploadPdf(file);
      setPendingFileName(
        typeof result?.originalName === "string" && result.originalName.trim()
          ? result.originalName.trim()
          : file.name,
      );
      setMode("private");
      setPdfUrl(result.url);
      setPage(1);
    } catch (uploadError) {
      setError(uploadError.message || "Upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }, []);

  const shareWithPartner = useCallback(() => {
    if (!pdfUrl || !socket || !roomId) return;
    const normalizedRoomId = normalizeRoomId(roomId);
    setMode("shared");
    socket.emit("pdf:set", { roomId: normalizedRoomId, url: pdfUrl, page });
  }, [page, pdfUrl, roomId, socket]);

  useEffect(() => {
    if (!socket) return;

    const onFocusStart = ({ remaining, total }) => {
      if (!isSharedMode) return;
      stopCompletionSound();
      const safeTotal = Math.max(1, Number(total) || 25 * 60);
      const safeRemaining = Math.max(0, Number(remaining) || safeTotal);
      setFocusTotal(safeTotal);
      setFocusRemaining(safeRemaining);
      setFocusRunning(true);
      setFocusStarted(true);
    };

    const onFocusTick = ({ remaining }) => {
      if (!isSharedMode) return;
      setFocusRemaining(Math.max(0, Number(remaining) || 0));
    };

    const onFocusPause = ({ remaining }) => {
      if (!isSharedMode) return;
      setFocusRemaining(Math.max(0, Number(remaining) || 0));
      setFocusRunning(false);
      setFocusStarted(true);
      if (localPauseIntentRef.current) {
        localPauseIntentRef.current = false;
      } else {
        showTransientNotice("Partner paused the timer");
      }
    };

    const onFocusResume = ({ remaining }) => {
      if (!isSharedMode) return;
      setFocusRemaining(Math.max(0, Number(remaining) || 0));
      setFocusRunning(true);
      setFocusStarted(true);
    };

    const onFocusCancel = () => {
      if (!isSharedMode) return;
      stopCompletionSound();
      setFocusRunning(false);
      setFocusStarted(false);
      const duration = Math.max(1, Number(focusDurationMin) || 25) * 60;
      setFocusTotal(duration);
      setFocusRemaining(duration);
      setShowSharedStopConfirm(false);
      if (localStopIntentRef.current) {
        localStopIntentRef.current = false;
      } else {
        showTransientNotice("Partner stopped the timer");
      }
    };

    const onFocusComplete = () => {
      if (!isSharedMode) return;
      setFocusRunning(false);
      setFocusStarted(false);
      setFocusRemaining(0);
      playCompletionSound();
    };

    const onFocusAlarmMute = () => {
      stopCompletionSound();
      if (localMuteIntentRef.current) {
        localMuteIntentRef.current = false;
      } else {
        showTransientNotice("Partner muted the alarm");
      }
    };

    socket.on("focus:start", onFocusStart);
    socket.on("focus:tick", onFocusTick);
    socket.on("focus:pause", onFocusPause);
    socket.on("focus:resume", onFocusResume);
    socket.on("focus:cancel", onFocusCancel);
    socket.on("focus:complete", onFocusComplete);
    socket.on("focus:alarm:mute", onFocusAlarmMute);

    return () => {
      socket.off("focus:start", onFocusStart);
      socket.off("focus:tick", onFocusTick);
      socket.off("focus:pause", onFocusPause);
      socket.off("focus:resume", onFocusResume);
      socket.off("focus:cancel", onFocusCancel);
      socket.off("focus:complete", onFocusComplete);
      socket.off("focus:alarm:mute", onFocusAlarmMute);
    };
  }, [
    focusDurationMin,
    isSharedMode,
    playCompletionSound,
    showTransientNotice,
    socket,
    stopCompletionSound,
  ]);

  useEffect(() => {
    if (!socket || !roomId || !isSharedMode) return;
    socket.emit("focus:sync", null, (state) => {
      if (!state) {
        const duration = Math.max(1, Number(focusDurationMin) || 25) * 60;
        setFocusTotal(duration);
        setFocusRemaining(duration);
        setFocusRunning(false);
        setFocusStarted(false);
        return;
      }

      const safeTotal = Math.max(1, Number(state.total) || 25 * 60);
      const safeRemaining = Math.max(0, Number(state.remaining) || safeTotal);
      setFocusTotal(safeTotal);
      setFocusRemaining(safeRemaining);
      setFocusRunning(Boolean(state.running));
      setFocusStarted(safeRemaining > 0);
    });
  }, [focusDurationMin, isSharedMode, roomId, socket]);

  useEffect(() => {
    if (isSharedMode) {
      clearPrivateTimer();
      return;
    }

    if (!focusRunning) {
      clearPrivateTimer();
      return;
    }

    privateTimerRef.current = setInterval(() => {
      setFocusRemaining((current) => {
        const next = current - 1;
        if (next <= 0) {
          clearPrivateTimer();
          setFocusRunning(false);
          setFocusStarted(false);
          playCompletionSound();
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => {
      clearPrivateTimer();
    };
  }, [clearPrivateTimer, focusRunning, isSharedMode]);

  useEffect(() => {
    return () => {
      clearPrivateTimer();
      if (noticeTimeoutRef.current) {
        clearTimeout(noticeTimeoutRef.current);
        noticeTimeoutRef.current = null;
      }
      if (pauseIntentTimeoutRef.current) {
        clearTimeout(pauseIntentTimeoutRef.current);
        pauseIntentTimeoutRef.current = null;
      }
      if (timesUpAudioRef.current) {
        stopCompletionSound();
        timesUpAudioRef.current = null;
      }
      if (musicAudioRef.current) {
        stopBackgroundMusic(true);
        musicAudioRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [clearPrivateTimer, stopBackgroundMusic, stopCompletionSound]);

  const handleStartFocus = useCallback(() => {
    stopCompletionSound();
    const normalized = normalizeDurationParts(focusDurationHours, focusDurationMinutes);
    const duration = normalized.totalMinutes * 60;
    setFocusDurationHours(String(normalized.hours));
    setFocusDurationMinutes(String(normalized.minutes).padStart(2, "0"));
    setFocusDurationMin(String(normalized.totalMinutes));

    if (isSharedMode) {
      socket?.emit("focus:start", { duration });
      return;
    }

    setFocusTotal(duration);
    setFocusRemaining(duration);
    setFocusRunning(true);
    setFocusStarted(true);
  }, [
    focusDurationHours,
    focusDurationMinutes,
    isSharedMode,
    normalizeDurationParts,
    socket,
    stopCompletionSound,
  ]);

  const handlePauseOrResumeFocus = useCallback(() => {
    if (!focusStarted) return;

    if (isSharedMode) {
      if (focusRunning) {
        localPauseIntentRef.current = true;
        if (pauseIntentTimeoutRef.current) {
          clearTimeout(pauseIntentTimeoutRef.current);
        }
        pauseIntentTimeoutRef.current = setTimeout(() => {
          localPauseIntentRef.current = false;
          pauseIntentTimeoutRef.current = null;
        }, 2500);
        socket?.emit("focus:pause");
      } else {
        socket?.emit("focus:resume");
      }
      return;
    }

    setFocusRunning((value) => !value);
  }, [focusRunning, focusStarted, isSharedMode, socket]);

  const handleStopFocus = useCallback(() => {
    stopCompletionSound();
    if (isSharedMode) {
      setShowSharedStopConfirm(true);
      return;
    }
    stopPrivateFocus();
  }, [isSharedMode, socket, stopPrivateFocus, stopCompletionSound]);

  const confirmSharedStop = useCallback(() => {
    localStopIntentRef.current = true;
    stopCompletionSound();
    socket?.emit("focus:cancel");
    setShowSharedStopConfirm(false);
  }, [socket, stopCompletionSound]);

  const handleMuteAlarm = useCallback(() => {
    stopCompletionSound();
    if (isSharedMode) {
      localMuteIntentRef.current = true;
      socket?.emit("focus:alarm:mute");
    }
  }, [isSharedMode, socket, stopCompletionSound]);

  const requestClose = useCallback(() => {
    if (hasActiveFocusTimer) {
      setShowExitFocusConfirm(true);
      return;
    }
    onClose?.();
  }, [hasActiveFocusTimer, onClose]);

  const openPdfFullscreen = useCallback(() => {
    setIsFsZoomAuto(true);
    setPdfFullscreen(true);
  }, []);

  const exitPdfFullscreen = useCallback(() => {
    setIsFsZoomAuto(true);
    setPdfFullscreen(false);
  }, []);

  const adjustFsZoom = useCallback((delta) => {
    setIsFsZoomAuto(false);
    setFsZoom((current) =>
      clampFullscreenZoom(+(current + delta).toFixed(2)),
    );
  }, []);

  const handleQuitFocusAndClose = useCallback(() => {
    if (isSharedMode) {
      stopCompletionSound();
      socket?.emit("focus:cancel");
    } else {
      stopCompletionSound();
      stopPrivateFocus();
    }
    setShowExitFocusConfirm(false);
    onClose?.();
  }, [isSharedMode, onClose, socket, stopPrivateFocus, stopCompletionSound]);

  useEffect(() => {
    if (!socket || !roomId || mode !== "shared" || !pdfUrl) return;
    const normalizedRoomId = normalizeRoomId(roomId);
    if (suppressSyncRef.current) {
      suppressSyncRef.current = false;
      const isRemoteEcho =
        page === lastRemotePageRef.current &&
        String(pdfUrl || "") === String(lastRemoteUrlRef.current || "");
      if (isRemoteEcho) return;
    }
    socket.emit("pdf:page", { roomId: normalizedRoomId, page });
  }, [mode, page, pdfUrl, roomId, socket]);

  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    if (isSharedMode || focusStarted) return;
    const duration = Math.max(1, Number(focusDurationMin) || 25) * 60;
    setFocusTotal(duration);
    setFocusRemaining(duration);
  }, [focusDurationMin, focusStarted, isSharedMode]);

  useEffect(() => {
    if (focusStarted) return;
    syncDurationInputsFromTotalMinutes(focusDurationMin);
  }, [focusDurationMin, focusStarted, syncDurationInputsFromTotalMinutes]);

  useEffect(() => {
    if (!pdfFullscreen || !pdfDocRef.current || !numPages) return;

    let cancelled = false;
    let requestId = 0;
    let resizeObserver = null;

    const updateFitZoom = async () => {
      const container = fsContainerRef.current;
      if (!container) return;

      const safePage = Math.min(Math.max(page, 1), numPages);
      const currentRequestId = ++requestId;
      const pdfPage = await pdfDocRef.current.getPage(safePage);
      const baseViewport = pdfPage.getViewport({ scale: 1 });
      const nextFitZoom = clampFullscreenZoom(
        Math.min(
          container.clientWidth / baseViewport.width,
          container.clientHeight / baseViewport.height,
        ) || 1,
      );

      if (cancelled || currentRequestId !== requestId) return;

      setFsFitZoom(nextFitZoom);
      if (isFsZoomAuto) {
        setFsZoom(nextFitZoom);
        container.scrollLeft = 0;
        container.scrollTop = 0;
      }
    };

    updateFitZoom().catch(() => {});

    if (typeof ResizeObserver !== "undefined" && fsContainerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        updateFitZoom().catch(() => {});
      });
      resizeObserver.observe(fsContainerRef.current);
    } else {
      window.addEventListener("resize", updateFitZoom);
    }

    return () => {
      cancelled = true;
      requestId += 1;
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateFitZoom);
    };
  }, [isFsZoomAuto, numPages, page, pdfFullscreen]);

  useEffect(() => {
    let cancelled = false;
    let task = null;

    async function loadPdf() {
      if (!pdfUrl) {
        setNumPages(0);
        pdfDocRef.current = null;
        return;
      }
      try {
        setLoading(true);
        setError("");
        task = getDocument(pdfUrl);
        const doc = await task.promise;
        if (cancelled) {
          doc.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages || 0);
        setPage((current) =>
          Math.min(Math.max(current, 1), Math.max(1, doc.numPages || 1)),
        );
      } catch (loadError) {
        if (!cancelled) {
          setError("Failed to load PDF.");
          setNumPages(0);
          pdfDocRef.current = null;
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPdf();

    return () => {
      cancelled = true;
      if (task?.destroy) task.destroy();
    };
  }, [pdfUrl]);

  useEffect(() => {
    if (pdfFullscreen) return;
    if (!pdfDocRef.current || !pdfUrl || !numPages) return;

    let cancelled = false;
    let requestId = 0;
    let resizeObserver = null;

    const renderAllPages = async () => {
      const container = normalScrollContainerRef.current;
      if (!container) return;

      const currentRequestId = ++requestId;
      const dpRatio = window.devicePixelRatio || 1;
      const containerWidth = container.clientWidth || window.innerWidth;

      for (let pageNumber = 1; pageNumber <= numPages; pageNumber += 1) {
        if (cancelled || currentRequestId !== requestId) return;

        const canvas = pageCanvasRefsRef.current.get(pageNumber);
        if (!canvas) continue;

        const pdfPage = await pdfDocRef.current.getPage(pageNumber);
        if (cancelled || currentRequestId !== requestId) return;

        const unscaledViewport = pdfPage.getViewport({ scale: 1.0 });
        const desiredScale = (containerWidth / unscaledViewport.width) || 1.3;
        const finalScale = Math.min(desiredScale, 2.5) * dpRatio;
        const viewport = pdfPage.getViewport({ scale: finalScale });
        const context = canvas.getContext("2d");
        if (!context) continue;

        pageRenderTasksRef.current.get(pageNumber)?.cancel();
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const renderTask = pdfPage.render({ canvasContext: context, viewport });
        pageRenderTasksRef.current.set(pageNumber, renderTask);
        await renderTask.promise;

        if (pageRenderTasksRef.current.get(pageNumber) === renderTask) {
          pageRenderTasksRef.current.delete(pageNumber);
        }
      }
    };

    const runRender = () => {
      renderAllPages().catch((renderError) => {
        if (!cancelled && !isPdfRenderCancellation(renderError)) {
          setError("Failed to render page.");
        }
      });
    };

    runRender();

    if (typeof ResizeObserver !== "undefined" && normalScrollContainerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        runRender();
      });
      resizeObserver.observe(normalScrollContainerRef.current);
    } else {
      window.addEventListener("resize", runRender);
    }

    return () => {
      cancelled = true;
      requestId += 1;
      pageRenderTasksRef.current.forEach((renderTask) => renderTask?.cancel());
      pageRenderTasksRef.current.clear();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", runRender);
    };
  }, [numPages, pdfFullscreen, pdfUrl]);

  useEffect(() => {
    if (pdfFullscreen || !pdfUrl || !numPages) return;
    const root = normalScrollContainerRef.current;
    if (!root) return;

    const pageEntries = Array.from(pageContainerRefsRef.current.entries());
    if (!pageEntries.length) return;

    const updatePageFromGeometry = () => {
      const rootRect = root.getBoundingClientRect();
      const rootArea = Math.max(1, rootRect.width * rootRect.height);
      let bestPage = pageRef.current;
      let bestCoverage = 0;

      for (const [pageNumber, element] of pageEntries) {
        const rect = element.getBoundingClientRect();
        const visibleWidth = Math.min(rect.right, rootRect.right) - Math.max(rect.left, rootRect.left);
        const visibleHeight = Math.min(rect.bottom, rootRect.bottom) - Math.max(rect.top, rootRect.top);
        if (visibleWidth <= 0 || visibleHeight <= 0) continue;

        const coverage = (visibleWidth * visibleHeight) / rootArea;
        if (coverage > bestCoverage) {
          bestCoverage = coverage;
          bestPage = pageNumber;
        }
      }

      if (bestPage !== pageRef.current) {
        skipAutoScrollToPageRef.current = true;
        setPage(bestPage);
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      const onScroll = () => {
        updatePageFromGeometry();
      };
      root.addEventListener("scroll", onScroll, { passive: true });
      updatePageFromGeometry();
      return () => {
        root.removeEventListener("scroll", onScroll);
      };
    }

    pageViewportCoverageRef.current.clear();

    const observer = new IntersectionObserver(
      (entries) => {
        const rootArea = Math.max(
          1,
          (entries[0]?.rootBounds?.width || root.clientWidth || 1) *
            (entries[0]?.rootBounds?.height || root.clientHeight || 1),
        );

        entries.forEach((entry) => {
          const pageNumber = Number(entry.target.getAttribute("data-page-number"));
          if (!Number.isFinite(pageNumber)) return;

          const visibleArea = entry.intersectionRect.width * entry.intersectionRect.height;
          const coverage = visibleArea > 0 ? visibleArea / rootArea : 0;
          pageViewportCoverageRef.current.set(pageNumber, coverage);
        });

        let bestPage = pageRef.current;
        let bestCoverage = -1;
        pageViewportCoverageRef.current.forEach((coverage, pageNumber) => {
          if (coverage > bestCoverage) {
            bestCoverage = coverage;
            bestPage = pageNumber;
          }
        });

        if (bestCoverage <= 0) {
          updatePageFromGeometry();
          return;
        }

        if (bestPage !== pageRef.current) {
          skipAutoScrollToPageRef.current = true;
          setPage(bestPage);
        }
      },
      {
        root,
        threshold: [0, 0.1, 0.25, 0.4, 0.5, 0.75, 1],
      },
    );

    pageEntries.forEach(([, element]) => observer.observe(element));
    updatePageFromGeometry();

    return () => {
      observer.disconnect();
      pageViewportCoverageRef.current.clear();
    };
  }, [numPages, pdfFullscreen, pdfUrl]);

  useEffect(() => {
    if (pdfFullscreen || !pdfUrl || !numPages) return;

    if (skipAutoScrollToPageRef.current) {
      skipAutoScrollToPageRef.current = false;
      return;
    }

    const container = normalScrollContainerRef.current;
    const pageContainer = pageContainerRefsRef.current.get(page);
    if (!container || !pageContainer) return;

    const targetTop = Math.max(0, pageContainer.offsetTop - 8);
    container.scrollTo({ top: targetTop, behavior: "auto" });
  }, [numPages, page, pdfFullscreen, pdfUrl]);

  useEffect(() => {
    let cancelled = false;

    async function renderFullscreenPage() {
      if (!pdfFullscreen || !pdfDocRef.current || !numPages || !fsCanvasRef.current) return;

      const safePage = Math.min(Math.max(page, 1), numPages);
      const pdfPage = await pdfDocRef.current.getPage(safePage);
      const dpRatio = window.devicePixelRatio || 1;
      const fsViewport = pdfPage.getViewport({ scale: fsZoom });
      const fsRenderViewport = pdfPage.getViewport({ scale: fsZoom * dpRatio });
      const fsCanvas = fsCanvasRef.current;
      const fsContext = fsCanvas.getContext("2d");
      if (!fsContext) return;

      fsCanvasRenderTaskRef.current?.cancel();
      fsCanvas.width = fsRenderViewport.width;
      fsCanvas.height = fsRenderViewport.height;
      fsCanvas.style.width = `${fsViewport.width}px`;
      fsCanvas.style.height = `${fsViewport.height}px`;
      const fsRenderTask = pdfPage.render({
        canvasContext: fsContext,
        viewport: fsRenderViewport,
      });
      fsCanvasRenderTaskRef.current = fsRenderTask;
      await fsRenderTask.promise;

      if (cancelled) return;
      if (fsCanvasRenderTaskRef.current === fsRenderTask) {
        fsCanvasRenderTaskRef.current = null;
      }
    }

    renderFullscreenPage().catch((renderError) => {
      if (!cancelled && !isPdfRenderCancellation(renderError)) {
        setError("Failed to render page.");
      }
    });

    return () => {
      cancelled = true;
      fsCanvasRenderTaskRef.current?.cancel();
    };
  }, [numPages, page, pdfFullscreen, fsZoom]);

  const canGoPrev = page > 1;
  const canGoNext = numPages > 0 && page < numPages;
  const canPanFullscreen = fsZoom > fsFitZoom + 0.01;
  const isExpandedPanel = Boolean(pdfUrl);

  const jumpToPage = useCallback(() => {
    const parsed = Number(pageInput);
    if (!Number.isFinite(parsed)) return;
    const maxPage = Math.max(1, numPages || 1);
    const safePage = Math.min(maxPage, Math.max(1, Math.floor(parsed)));
    setPage(safePage);
  }, [numPages, pageInput]);

  // ESC key exits PDF fullscreen, Arrow keys navigate pages
  useEffect(() => {
    if (!pdfFullscreen) return;
    const handleKeyDown = (event) => {
      // Don't intercept if user is typing in an input
      if (event.target.tagName === "INPUT" || event.target.tagName === "TEXTAREA") return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        exitPdfFullscreen();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setPage((v) => Math.min(numPages, v + 1));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPage((v) => Math.max(1, v - 1));
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [exitPdfFullscreen, pdfFullscreen, numPages]);

  return (
    <div
      style={{ ...overlayStyle, top: isFullscreen ? 0 : 48 }}
      onClick={(event) => event.target === event.currentTarget && requestClose()}>
      <div
        style={isExpandedPanel ? panelStyle : compactPanelStyle}
        className="feature-mobile-compact font-pixel">
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginBottom: 6,
            borderBottom: "4px solid #000",
            paddingBottom: 6,
            gap: 8,
          }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}>
            <h3
              className="font-pixel"
              style={{
                margin: 0,
                fontSize: 14,
                color: "#000",
                textTransform: "uppercase",
              }}>
              Study PDF
            </h3>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
              {pdfUrl && (
                <button
                  className="bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs h-9 flex items-center justify-center hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  style={{ padding: "0 12px", gap: "6px" }}
                  onClick={openPdfFullscreen}
                  aria-label="Enter full-screen PDF mode">
                  <FiMaximize size={14} />
                  <span>FULL SCREEN</span>
                </button>
              )}
              <button
                className="bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs w-9 h-9 flex items-center justify-center hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                onClick={() => setIsHelpOpen(true)}
                aria-label="Open study help"
                title="How to use study room">
                ?
              </button>
              <button
                className={`bg-red-500 border-4 border-ink shadow-neo font-pixel text-ink text-xs w-9 h-9 flex items-center justify-center ${PRESS_ANIM_CLASS}`}
                onClick={requestClose}
                aria-label="Close Study PDF"
                title="Close Study PDF"
                style={{
                  lineHeight: 1,
                }}>
                X
              </button>
            </div>
          </div>
          <div
            className="font-pixel"
            style={{ marginTop: 0, fontSize: 9, color: "rgba(0,0,0,0.6)" }}>
            Upload once. It opens privately by default, then share with your partner anytime.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            marginBottom: 8,
          }}>
          <label
            className={`font-pixel ${PRESS_ANIM_SUBTLE_CLASS}`}
            style={{
              border: "3px solid #000",
              background: "#4CA8FF",
              color: "#fff",
              textTransform: "uppercase",
              padding: "8px 10px",
              fontSize: 10,
              boxShadow: "2px 2px 0 rgba(0,0,0,1)",
              cursor: uploading ? "not-allowed" : "pointer",
              opacity: uploading ? 0.7 : 1,
            }}>
            {uploading
              ? pdfUrl
                ? "Uploading New PDF…"
                : "Uploading…"
              : pdfUrl
                ? "Upload New PDF"
                : "Upload PDF"}
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={onFilePicked}
              disabled={uploading}
              hidden
            />
          </label>

          {pdfUrl && mode !== "shared" && (
            <button
              className={`font-pixel ${PRESS_ANIM_CLASS}`}
              onClick={shareWithPartner}
              disabled={!socket || !roomId}
              style={{
                border: "4px solid #000",
                background: !socket || !roomId ? "#fde68a" : "#FFD12B",
                color: "#000",
                textTransform: "uppercase",
                padding: "8px 12px",
                fontSize: 11,
                boxShadow: "3px 3px 0 rgba(0,0,0,1)",
                cursor: !socket || !roomId ? "not-allowed" : "pointer",
                opacity: !socket || !roomId ? 0.7 : 1,
                letterSpacing: 0.3,
              }}>
              Share with partner
            </button>
          )}

          {pdfUrl && pendingFileName && (
            <span
              className="font-pixel"
              style={{
                fontSize: 10,
                color: "rgba(0,0,0,0.75)",
                textTransform: "uppercase",
              }}>
              New PDF uploaded: {pendingFileName}
            </span>
          )}

          {mode && (
            <span
              className="font-pixel"
              style={{ fontSize: 10, color: "rgba(0,0,0,0.75)" }}>
              Mode: {mode === "private" ? "Private" : "Shared"}
            </span>
          )}

          <div
            className="font-pixel"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              border: "3px solid #000",
              background: focusRunning
                ? "#c5f5d5"
                : focusStarted
                  ? "#fde68a"
                  : "#fecaca",
              boxShadow: "2px 2px 0 rgba(0,0,0,1)",
              borderRadius: 999,
              padding: "4px 8px",
              marginLeft: isCompactViewport ? 0 : "auto",
              width: isCompactViewport ? "100%" : "auto",
              justifyContent: isCompactViewport ? "space-between" : "flex-start",
            }}>
            <Hourglass size={12} color="rgba(0,0,0,0.75)" />
            {!focusStarted ? (
              <div style={{ display: "inline-flex", alignItems: "flex-start", gap: 6 }}>
                <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                  <input
                    className="font-pixel"
                    type="text"
                    inputMode="numeric"
                    value={focusDurationHours}
                    onChange={(event) =>
                      setFocusDurationHours(event.target.value.replace(/[^0-9]/g, "").slice(0, 2))
                    }
                    onBlur={commitDurationInputs}
                    style={{
                      width: 30,
                      border: "2px solid #000",
                      background: "#fff",
                      color: "#000",
                      fontSize: 10,
                      padding: "3px 4px",
                      textAlign: "center",
                      outline: "none",
                      borderRadius: 4,
                    }}
                    aria-label="Focus duration hours"
                  />
                  <span style={{ fontSize: 7, color: "rgba(0,0,0,0.75)", textTransform: "uppercase" }}>
                    hours
                  </span>
                </div>
                <span style={{ fontSize: 11, color: "#111827", marginTop: 6 }}>:</span>
                <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                  <input
                    className="font-pixel"
                    type="text"
                    inputMode="numeric"
                    value={focusDurationMinutes}
                    onChange={(event) =>
                      setFocusDurationMinutes(event.target.value.replace(/[^0-9]/g, "").slice(0, 2))
                    }
                    onBlur={commitDurationInputs}
                    style={{
                      width: 30,
                      border: "2px solid #000",
                      background: "#fff",
                      color: "#000",
                      fontSize: 10,
                      padding: "3px 4px",
                      textAlign: "center",
                      outline: "none",
                      borderRadius: 4,
                    }}
                    aria-label="Focus duration minutes"
                  />
                  <span style={{ fontSize: 7, color: "rgba(0,0,0,0.75)", textTransform: "uppercase" }}>
                    minutes
                  </span>
                </div>
              </div>
            ) : (
              <span style={{ fontSize: 11, color: "#111827", minWidth: 54, textAlign: "center" }}>
                {formatTime(focusRemaining)}
              </span>
            )}
            {!focusStarted ? (
              <button
                className={`font-pixel ${PRESS_ANIM_CLASS}`}
                onClick={handleStartFocus}
                style={{
                  border: "2px solid #000",
                  background: "#111827",
                  color: "#fff",
                  borderRadius: 999,
                  padding: "4px 10px",
                  fontSize: 9,
                  cursor: "pointer",
                  minHeight: 28,
                  textTransform: "uppercase",
                }}>
                Start
              </button>
            ) : (
              <>
                <button
                  className={`font-pixel ${PRESS_ANIM_CLASS}`}
                  onClick={handlePauseOrResumeFocus}
                  title={focusRunning ? "Pause" : "Resume"}
                  aria-label={focusRunning ? "Pause timer" : "Resume timer"}
                  style={{
                    border: "2px solid #000",
                    background: "#fff",
                    color: "#000",
                    borderRadius: 999,
                    padding: "4px 8px",
                    fontSize: 9,
                    cursor: "pointer",
                    minHeight: 28,
                    minWidth: 30,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}>
                  {focusRunning ? <FiPause size={12} /> : <FiPlay size={12} />}
                </button>
                <button
                  className={`font-pixel ${PRESS_ANIM_CLASS}`}
                  onClick={handleStopFocus}
                  title="Stop"
                  aria-label="Stop timer"
                  style={{
                    border: "2px solid #000",
                    background: "#fee2e2",
                    color: "#7f1d1d",
                    borderRadius: 999,
                    padding: "4px 8px",
                    fontSize: 9,
                    cursor: "pointer",
                    minHeight: 28,
                    minWidth: 30,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}>
                  <FiSquare size={11} />
                </button>
              </>
            )}
            <button
              className={`font-pixel ${PRESS_ANIM_CLASS}`}
              onClick={() => setMusicEnabled((prev) => !prev)}
              title={musicEnabled ? "Mute timer music" : "Unmute timer music"}
              aria-label={musicEnabled ? "Mute timer music" : "Unmute timer music"}
              style={{
                border: "2px solid #000",
                background: musicEnabled ? "#ecfccb" : "#e5e7eb",
                color: "#111827",
                borderRadius: 999,
                padding: "4px 8px",
                fontSize: 9,
                cursor: "pointer",
                minHeight: 28,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}>
              {musicEnabled ? <FiVolume2 size={12} /> : <FiVolumeX size={12} />}
            </button>
          </div>
        </div>

        {error && (
          <div
            style={{
              marginBottom: 10,
              border: "3px solid #000",
              background: "#FCA5A5",
              color: "#7f1d1d",
              padding: "8px 10px",
              fontSize: 11,
              fontFamily: "Space Grotesk, sans-serif",
            }}>
            {error}
          </div>
        )}

        {pdfUrl && (
          <>
            {focusNotice && (
              <div
                className="font-pixel"
                style={{
                  marginBottom: 8,
                  border: "3px solid #000",
                  background: "#fff7ed",
                  color: "#7c2d12",
                  padding: "6px 8px",
                  fontSize: 10,
                  textTransform: "uppercase",
                }}>
                {focusNotice}
              </div>
            )}

            {alarmActive && (
              <div
                className="font-pixel"
                style={{
                  marginBottom: 8,
                  border: "3px solid #000",
                  background: "#fee2e2",
                  color: "#7f1d1d",
                  padding: "6px 8px",
                  fontSize: 10,
                  textTransform: "uppercase",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}>
                <span>Time up. Alarm is playing.</span>
                <button
                  className={`font-pixel ${PRESS_ANIM_CLASS}`}
                  onClick={handleMuteAlarm}
                  style={{
                    border: "2px solid #000",
                    background: "#fff",
                    color: "#000",
                    padding: "4px 8px",
                    fontSize: 9,
                    cursor: "pointer",
                  }}>
                  {isSharedMode ? "Mute For Both" : "Mute"}
                </button>
              </div>
            )}

            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
                marginBottom: 10,
              }}>
              <button
                className={`font-pixel ${PRESS_ANIM_SUBTLE_CLASS}`}
                disabled={!canGoPrev}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                style={{
                  border: "3px solid #000",
                  background: canGoPrev ? "#ffffff" : "#f3f4f6",
                  color: canGoPrev ? "#000" : "rgba(0,0,0,0.35)",
                  fontSize: 10,
                  padding: "7px 9px",
                  boxShadow: canGoPrev ? "2px 2px 0 rgba(0,0,0,1)" : "none",
                  cursor: canGoPrev ? "pointer" : "not-allowed",
                }}>
                Previous
              </button>
              <button
                className={`font-pixel ${PRESS_ANIM_SUBTLE_CLASS}`}
                disabled={!canGoNext}
                onClick={() => setPage((value) => Math.min(numPages, value + 1))}
                style={{
                  border: "3px solid #000",
                  background: canGoNext ? "#ffffff" : "#f3f4f6",
                  color: canGoNext ? "#000" : "rgba(0,0,0,0.35)",
                  fontSize: 10,
                  padding: "7px 9px",
                  boxShadow: canGoNext ? "2px 2px 0 rgba(0,0,0,1)" : "none",
                  cursor: canGoNext ? "pointer" : "not-allowed",
                }}>
                Next
              </button>
              <span
                className="font-pixel"
                style={{ fontSize: 10, color: "rgba(0,0,0,0.7)" }}>
                Page
              </span>
              <input
                className="font-pixel"
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(event) =>
                  setPageInput(event.target.value.replace(/[^0-9]/g, ""))
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    jumpToPage();
                  }
                }}
                style={{
                  width: 54,
                  border: "3px solid #000",
                  background: "#fff",
                  color: "#000",
                  fontSize: 10,
                  padding: "6px 6px",
                  textAlign: "center",
                  outline: "none",
                }}
                aria-label="Jump to page"
              />
              <span
                className="font-pixel"
                style={{ fontSize: 10, color: "rgba(0,0,0,0.7)" }}>
                / {Math.max(numPages, 1)}
              </span>
              {loading && (
                <span
                  className="font-pixel"
                  style={{ fontSize: 10, color: "#3B82F6" }}>
                  Loading…
                </span>
              )}
            </div>

            <div
              style={{
                position: "relative",
                width: "100%",
                flex: "1 1 auto",
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                border: "4px solid #000",
                background: "#f8fafc",
                padding: 10,
              }}>
              <button
                className="font-pixel"
                onClick={openPdfFullscreen}
                aria-label="Enter full-screen PDF mode"
                title="Full-screen PDF"
                style={{
                  position: "absolute",
                  top: 10,
                  right: 18,
                  width: 30,
                  height: 30,
                  border: "2px solid #000",
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.55)",
                  color: "#000",
                  boxShadow: "1px 1px 0 rgba(0,0,0,1)",
                  cursor: "pointer",
                  opacity: 0.78,
                  zIndex: 3,
                  transition: "opacity 140ms ease, background 140ms ease",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onMouseEnter={(event) => {
                  event.currentTarget.style.opacity = "1";
                  event.currentTarget.style.background = "rgba(255,255,255,0.88)";
                }}
                onMouseLeave={(event) => {
                  event.currentTarget.style.opacity = "0.78";
                  event.currentTarget.style.background = "rgba(255,255,255,0.55)";
                }}>
                <FiMaximize size={16} />
              </button>
              <button
                className="font-pixel"
                disabled={!canGoPrev}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                aria-label="Previous page"
                style={{
                  position: "absolute",
                  left: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 30,
                  height: 30,
                  border: "2px solid #000",
                  borderRadius: 999,
                  background: canGoPrev ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.3)",
                  color: canGoPrev ? "#000" : "rgba(0,0,0,0.35)",
                  fontSize: 13,
                  lineHeight: 1,
                  boxShadow: canGoPrev ? "1px 1px 0 rgba(0,0,0,1)" : "none",
                  cursor: canGoPrev ? "pointer" : "not-allowed",
                  opacity: canGoPrev ? 0.78 : 0.45,
                  zIndex: 3,
                  transition: "opacity 140ms ease, background 140ms ease",
                }}
                onMouseEnter={(event) => {
                  if (!canGoPrev) return;
                  event.currentTarget.style.opacity = "1";
                  event.currentTarget.style.background = "rgba(255,255,255,0.88)";
                }}
                onMouseLeave={(event) => {
                  if (!canGoPrev) return;
                  event.currentTarget.style.opacity = "0.78";
                  event.currentTarget.style.background = "rgba(255,255,255,0.55)";
                }}>
                &lt;
              </button>

              <button
                className="font-pixel"
                disabled={!canGoNext}
                onClick={() => setPage((value) => Math.min(numPages, value + 1))}
                aria-label="Next page"
                style={{
                  position: "absolute",
                  right: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 30,
                  height: 30,
                  border: "2px solid #000",
                  borderRadius: 999,
                  background: canGoNext ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.3)",
                  color: canGoNext ? "#000" : "rgba(0,0,0,0.35)",
                  fontSize: 13,
                  lineHeight: 1,
                  boxShadow: canGoNext ? "1px 1px 0 rgba(0,0,0,1)" : "none",
                  cursor: canGoNext ? "pointer" : "not-allowed",
                  opacity: canGoNext ? 0.78 : 0.45,
                  zIndex: 3,
                  transition: "opacity 140ms ease, background 140ms ease",
                }}
                onMouseEnter={(event) => {
                  if (!canGoNext) return;
                  event.currentTarget.style.opacity = "1";
                  event.currentTarget.style.background = "rgba(255,255,255,0.88)";
                }}
                onMouseLeave={(event) => {
                  if (!canGoNext) return;
                  event.currentTarget.style.opacity = "0.78";
                  event.currentTarget.style.background = "rgba(255,255,255,0.55)";
                }}>
                &gt;
              </button>

              <div
                ref={normalScrollContainerRef}
                style={{
                  width: "100%",
                  flex: "1 1 auto",
                  overflow: "auto",
                  minHeight: 0,
                }}>
                <div
                  style={{
                    width: "100%",
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}>
                  {Array.from({ length: Math.max(numPages, 0) }, (_, index) => {
                    const pageNumber = index + 1;
                    return (
                      <div
                        key={pageNumber}
                        data-page-number={pageNumber}
                        ref={(node) => {
                          if (node) {
                            pageContainerRefsRef.current.set(pageNumber, node);
                          } else {
                            pageContainerRefsRef.current.delete(pageNumber);
                          }
                        }}>
                        <canvas
                          ref={(node) => {
                            if (node) {
                              pageCanvasRefsRef.current.set(pageNumber, node);
                            } else {
                              pageCanvasRefsRef.current.delete(pageNumber);
                            }
                          }}
                          style={{ width: "100%", height: "auto", display: "block" }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        {/* ─── Full-screen PDF overlay ─── */}
        {pdfFullscreen && pdfUrl && numPages > 0 && createPortal(
          <div
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 12500,
              background: "#111",
              display: "flex",
              flexDirection: "column",
            }}>

            {/* Minimal navbar — in flex flow so content never goes behind it */}
            <div
              style={{
                flexShrink: 0,
                zIndex: 12510,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 16px",
                background: "rgba(0,0,0,0.72)",
                backdropFilter: "blur(8px)",
                gap: 10,
                flexWrap: "wrap",
              }}>

              {/* Left: page nav */}
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  className="font-pixel"
                  disabled={!canGoPrev}
                  onClick={() => setPage((v) => Math.max(1, v - 1))}
                  style={{
                    border: "2px solid rgba(255,255,255,0.3)",
                    background: canGoPrev ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.04)",
                    color: canGoPrev ? "#fff" : "rgba(255,255,255,0.3)",
                    fontSize: 10,
                    padding: "6px 10px",
                    cursor: canGoPrev ? "pointer" : "not-allowed",
                    borderRadius: 4,
                    transition: "background 150ms ease",
                  }}>
                  ⬅️
                </button>
                <span
                  className="font-pixel"
                  style={{ fontSize: 11, color: "rgba(255,255,255,0.85)" }}>
                  Page
                </span>
                <input
                  className="font-pixel"
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) =>
                    setPageInput(e.target.value.replace(/[^0-9]/g, ""))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") jumpToPage();
                  }}
                  aria-label="Jump to page"
                  style={{
                    width: 42,
                    border: "2px solid rgba(255,255,255,0.3)",
                    background: "rgba(255,255,255,0.1)",
                    color: "#fff",
                    fontSize: 10,
                    padding: "4px 4px",
                    textAlign: "center",
                    outline: "none",
                    borderRadius: 3,
                  }}
                />
                <span
                  className="font-pixel"
                  style={{ fontSize: 11, color: "rgba(255,255,255,0.55)" }}>
                  / {Math.max(numPages, 1)}
                </span>
                <button
                  className="font-pixel"
                  disabled={!canGoNext}
                  onClick={() => setPage((v) => Math.min(numPages, v + 1))}
                  style={{
                    border: "2px solid rgba(255,255,255,0.3)",
                    background: canGoNext ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.04)",
                    color: canGoNext ? "#fff" : "rgba(255,255,255,0.3)",
                    fontSize: 10,
                    padding: "6px 10px",
                    cursor: canGoNext ? "pointer" : "not-allowed",
                    borderRadius: 4,
                    transition: "background 150ms ease",
                  }}>
                  ➡️
                </button>
              </div>

              {/* Center: zoom controls */}
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  className="font-pixel"
                  onClick={() => adjustFsZoom(-FULLSCREEN_ZOOM_STEP)}
                  disabled={fsZoom <= FULLSCREEN_MIN_ZOOM}
                  aria-label="Zoom out"
                  title="Zoom out"
                  style={{
                    border: "2px solid rgba(255,255,255,0.3)",
                    background: fsZoom <= FULLSCREEN_MIN_ZOOM ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.1)",
                    color: fsZoom <= FULLSCREEN_MIN_ZOOM ? "rgba(255,255,255,0.3)" : "#fff",
                    width: 32,
                    height: 32,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: fsZoom <= FULLSCREEN_MIN_ZOOM ? "not-allowed" : "pointer",
                    borderRadius: 4,
                    transition: "background 150ms ease",
                  }}>
                  <FiZoomOut size={14} />
                </button>
                <span
                  className="font-pixel"
                  style={{
                    fontSize: 10,
                    color: "rgba(255,255,255,0.85)",
                    minWidth: 42,
                    textAlign: "center",
                    userSelect: "none",
                  }}>
                  {Math.round(fsZoom * 100)}%
                </span>
                <button
                  className="font-pixel"
                  onClick={() => adjustFsZoom(FULLSCREEN_ZOOM_STEP)}
                  disabled={fsZoom >= FULLSCREEN_MAX_ZOOM}
                  aria-label="Zoom in"
                  title="Zoom in"
                  style={{
                    border: "2px solid rgba(255,255,255,0.3)",
                    background: fsZoom >= FULLSCREEN_MAX_ZOOM ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.1)",
                    color: fsZoom >= FULLSCREEN_MAX_ZOOM ? "rgba(255,255,255,0.3)" : "#fff",
                    width: 32,
                    height: 32,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: fsZoom >= FULLSCREEN_MAX_ZOOM ? "not-allowed" : "pointer",
                    borderRadius: 4,
                    transition: "background 150ms ease",
                  }}>
                  <FiZoomIn size={14} />
                </button>
              </div>

              {/* Right: exit fullscreen + timer area + close */}
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {/* Timer capsule with inline start/pause/stop controls */}
                <div
                  className="font-pixel"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    border: "2px solid rgba(255,255,255,0.3)",
                    background: focusRunning
                      ? "rgba(72,187,120,0.25)"
                      : focusStarted
                        ? "rgba(237,201,80,0.25)"
                        : "rgba(248,113,113,0.25)",
                    borderRadius: 999,
                    padding: "4px 10px",
                  }}>
                  <Hourglass size={12} color="rgba(255,255,255,0.8)" />
                  {!focusStarted ? (
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <input
                        className="font-pixel"
                        type="text"
                        inputMode="numeric"
                        value={focusDurationHours}
                        onChange={(event) =>
                          setFocusDurationHours(event.target.value.replace(/[^0-9]/g, "").slice(0, 2))
                        }
                        onBlur={commitDurationInputs}
                        style={{
                          width: 28,
                          border: "2px solid rgba(255,255,255,0.35)",
                          background: "rgba(255,255,255,0.12)",
                          color: "#fff",
                          fontSize: 10,
                          padding: "3px 4px",
                          textAlign: "center",
                          outline: "none",
                          borderRadius: 3,
                        }}
                        aria-label="Focus duration hours"
                      />
                      <span style={{ fontSize: 9, color: "rgba(255,255,255,0.75)", textTransform: "lowercase" }}>
                        h
                      </span>
                      <span style={{ fontSize: 11, color: "rgba(255,255,255,0.9)" }}>:</span>
                      <input
                        className="font-pixel"
                        type="text"
                        inputMode="numeric"
                        value={focusDurationMinutes}
                        onChange={(event) =>
                          setFocusDurationMinutes(event.target.value.replace(/[^0-9]/g, "").slice(0, 2))
                        }
                        onBlur={commitDurationInputs}
                        style={{
                          width: 28,
                          border: "2px solid rgba(255,255,255,0.35)",
                          background: "rgba(255,255,255,0.12)",
                          color: "#fff",
                          fontSize: 10,
                          padding: "3px 4px",
                          textAlign: "center",
                          outline: "none",
                          borderRadius: 3,
                        }}
                        aria-label="Focus duration minutes"
                      />
                      <span style={{ fontSize: 9, color: "rgba(255,255,255,0.75)", textTransform: "lowercase" }}>
                        m
                      </span>
                    </div>
                  ) : (
                    <span style={{ fontSize: 11, color: "#fff", minWidth: 54, textAlign: "center" }}>
                      {formatTime(focusRemaining)}
                    </span>
                  )}
                  {!focusStarted ? (
                    <button
                      className={`font-pixel ${PRESS_ANIM_CLASS}`}
                      onClick={handleStartFocus}
                      style={{
                        border: "2px solid rgba(255,255,255,0.3)",
                        background: "rgba(255,255,255,0.12)",
                        color: "#fff",
                        borderRadius: 999,
                        padding: "2px 8px",
                        fontSize: 9,
                        cursor: "pointer",
                        textTransform: "uppercase",
                      }}>
                      Start
                    </button>
                  ) : (
                    <>
                      <button
                        className={`font-pixel ${PRESS_ANIM_CLASS}`}
                        onClick={handlePauseOrResumeFocus}
                        title={focusRunning ? "Pause" : "Resume"}
                        aria-label={focusRunning ? "Pause timer" : "Resume timer"}
                        style={{
                          border: "2px solid rgba(255,255,255,0.25)",
                          background: "rgba(255,255,255,0.1)",
                          color: "#fff",
                          borderRadius: 999,
                          padding: "2px 8px",
                          fontSize: 9,
                          cursor: "pointer",
                          minWidth: 28,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}>
                        {focusRunning ? <FiPause size={12} /> : <FiPlay size={12} />}
                      </button>
                      <button
                        className={`font-pixel ${PRESS_ANIM_CLASS}`}
                        onClick={handleStopFocus}
                        title="Stop"
                        aria-label="Stop timer"
                        style={{
                          border: "2px solid rgba(255,100,100,0.4)",
                          background: "rgba(255,80,80,0.15)",
                          color: "#fca5a5",
                          borderRadius: 999,
                          padding: "2px 8px",
                          fontSize: 9,
                          cursor: "pointer",
                          minWidth: 28,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}>
                        <FiSquare size={11} />
                      </button>
                    </>
                  )}
                  <button
                    className={`font-pixel ${PRESS_ANIM_CLASS}`}
                    onClick={() => setMusicEnabled((prev) => !prev)}
                    title={musicEnabled ? "Mute timer music" : "Unmute timer music"}
                    aria-label={musicEnabled ? "Mute timer music" : "Unmute timer music"}
                    style={{
                      border: "2px solid rgba(255,255,255,0.3)",
                      background: musicEnabled ? "rgba(236,252,203,0.2)" : "rgba(229,231,235,0.14)",
                      color: "#fff",
                      borderRadius: 999,
                      padding: "2px 8px",
                      fontSize: 9,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}>
                    {musicEnabled ? <FiVolume2 size={12} /> : <FiVolumeX size={12} />}
                  </button>
                </div>

                <button
                  className="font-pixel"
                  onClick={exitPdfFullscreen}
                  aria-label="Exit full-screen PDF mode"
                  title="Exit full-screen"
                  style={{
                    border: "2px solid rgba(255,255,255,0.35)",
                    background: "rgba(255,255,255,0.12)",
                    color: "#fff",
                    fontSize: 14,
                    width: 40,
                    height: 34,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    borderRadius: 4,
                    transition: "background 150ms ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.25)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.12)";
                  }}>
                  <FiMinimize size={16} />
                </button>
              </div>
            </div>

            {/* PDF canvas area — draggable when zoomed */}
            <div
              ref={fsContainerRef}
              onMouseDown={(e) => {
                if (e.button !== 0) return;
                if (!canPanFullscreen) return;
                const el = fsContainerRef.current;
                if (!el) return;
                fsDragRef.current = {
                  isDragging: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  scrollLeft: el.scrollLeft,
                  scrollTop: el.scrollTop,
                };
                el.style.cursor = "grabbing";
                e.preventDefault();
              }}
              onMouseMove={(e) => {
                if (!fsDragRef.current.isDragging) return;
                const el = fsContainerRef.current;
                if (!el) return;
                const dx = e.clientX - fsDragRef.current.startX;
                const dy = e.clientY - fsDragRef.current.startY;
                el.scrollLeft = fsDragRef.current.scrollLeft - dx;
                el.scrollTop = fsDragRef.current.scrollTop - dy;
              }}
              onMouseUp={() => {
                fsDragRef.current.isDragging = false;
                const el = fsContainerRef.current;
                if (el) el.style.cursor = canPanFullscreen ? "grab" : "default";
              }}
              onMouseLeave={() => {
                fsDragRef.current.isDragging = false;
                const el = fsContainerRef.current;
                if (el) el.style.cursor = canPanFullscreen ? "grab" : "default";
              }}
              style={{
                flex: 1,
                position: "relative",
                overflow: "auto",
                cursor: canPanFullscreen ? "grab" : "default",
              }}>

              {/* Left arrow */}
              <button
                className="font-pixel"
                disabled={!canGoPrev}
                onClick={() => setPage((v) => Math.max(1, v - 1))}
                aria-label="Previous page"
                style={{
                  position: "fixed",
                  left: 16,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 40,
                  height: 40,
                  border: "2px solid rgba(255,255,255,0.38)",
                  borderRadius: 999,
                  background: canGoPrev ? "rgba(15,23,42,0.56)" : "rgba(15,23,42,0.26)",
                  color: canGoPrev ? "#fff" : "rgba(255,255,255,0.2)",
                  fontSize: 16,
                  lineHeight: 1,
                  cursor: canGoPrev ? "pointer" : "not-allowed",
                  zIndex: 12505,
                  transition: "opacity 150ms ease, background 150ms ease",
                  opacity: canGoPrev ? 0.85 : 0.4,
                  boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
                  backdropFilter: "blur(6px)",
                }}
                onMouseEnter={(e) => {
                  if (!canGoPrev) return;
                  e.currentTarget.style.opacity = "1";
                  e.currentTarget.style.background = "rgba(15,23,42,0.78)";
                }}
                onMouseLeave={(e) => {
                  if (!canGoPrev) return;
                  e.currentTarget.style.opacity = "0.85";
                  e.currentTarget.style.background = "rgba(15,23,42,0.56)";
                }}>
                &lt;
              </button>

              {/* Right arrow */}
              <button
                className="font-pixel"
                disabled={!canGoNext}
                onClick={() => setPage((v) => Math.min(numPages, v + 1))}
                aria-label="Next page"
                style={{
                  position: "fixed",
                  right: 16,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: 40,
                  height: 40,
                  border: "2px solid rgba(255,255,255,0.38)",
                  borderRadius: 999,
                  background: canGoNext ? "rgba(15,23,42,0.56)" : "rgba(15,23,42,0.26)",
                  color: canGoNext ? "#fff" : "rgba(255,255,255,0.2)",
                  fontSize: 16,
                  lineHeight: 1,
                  cursor: canGoNext ? "pointer" : "not-allowed",
                  zIndex: 12505,
                  transition: "opacity 150ms ease, background 150ms ease",
                  opacity: canGoNext ? 0.85 : 0.4,
                  boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
                  backdropFilter: "blur(6px)",
                }}
                onMouseEnter={(e) => {
                  if (!canGoNext) return;
                  e.currentTarget.style.opacity = "1";
                  e.currentTarget.style.background = "rgba(15,23,42,0.78)";
                }}
                onMouseLeave={(e) => {
                  if (!canGoNext) return;
                  e.currentTarget.style.opacity = "0.85";
                  e.currentTarget.style.background = "rgba(15,23,42,0.56)";
                }}>
                &gt;
              </button>

              <canvas
                ref={fsCanvasRef}
                style={{
                  display: "block",
                  margin: "0 auto",
                }}
              />
            </div>

            {/* Alarm overlay in fullscreen */}
            {alarmActive && (
              <div
                className="font-pixel"
                style={{
                  position: "absolute",
                  bottom: 16,
                  left: "50%",
                  transform: "translateX(-50%)",
                  zIndex: 12512,
                  border: "3px solid rgba(255,80,80,0.6)",
                  background: "rgba(127,29,29,0.92)",
                  color: "#fecaca",
                  padding: "8px 16px",
                  fontSize: 11,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  borderRadius: 6,
                  backdropFilter: "blur(4px)",
                }}>
                <span>⏰ Time up!</span>
                <button
                  className="font-pixel"
                  onClick={handleMuteAlarm}
                  style={{
                    border: "2px solid rgba(255,255,255,0.3)",
                    background: "rgba(255,255,255,0.12)",
                    color: "#fff",
                    padding: "4px 10px",
                    fontSize: 9,
                    cursor: "pointer",
                    borderRadius: 4,
                  }}>
                  {isSharedMode ? "Mute Both" : "Mute"}
                </button>
              </div>
            )}
          </div>,
          document.body,
        )}
      </div>

      {isHelpOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(event) =>
              event.target === event.currentTarget && setIsHelpOpen(false)
            }>
            <div className="mobile-modal-panel max-w-2xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden md:max-h-[calc(100vh-120px)] md:overflow-y-auto">
              <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                <h3 className="font-pixel text-ink text-xs">How to use</h3>
                <button
                  className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={() => setIsHelpOpen(false)}
                  aria-label="Close study help">
                  X
                </button>
              </div>

              <div className="px-4 py-4 space-y-3 bg-cloud font-sans text-ink text-sm leading-relaxed">
                <p>
                  1. Click <strong>Upload PDF</strong> and choose a file with{" "}
                  <strong>.pdf</strong> format.
                </p>
                <p>
                  2. If the file is not valid, you will see{" "}
                  <strong>Please select a PDF file.</strong>
                </p>
                <p>
                  3. After upload, the PDF opens for you automatically in
                  private mode. Click <strong>Share with partner</strong> to
                  switch to synchronized shared mode.
                </p>
                <p>
                  4. Confirm the active state from the label{" "}
                  <strong>Mode: Private</strong> or{" "}
                  <strong>Mode: Shared</strong>.
                </p>
                <p>
                  5. Use <strong>Previous</strong> and <strong>Next</strong> to
                  move between pages and watch the counter{" "}
                  <strong>Page X / Y</strong>.
                </p>
                <p>
                  6. While document data is loading, the panel shows{" "}
                  <strong>Loading…</strong>.
                </p>
              </div>

              <div className="px-4 pb-4 pt-1 bg-cloud flex justify-end">
                <button
                  className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={() => setIsHelpOpen(false)}>
                  Got it!
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {showExitFocusConfirm &&
        createPortal(
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setShowExitFocusConfirm(false);
              }
            }}>
            <div className="mobile-modal-panel max-w-md bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden">
              <div className="px-4 py-3 bg-sunny border-b-4 border-ink">
                <h3 className="font-pixel text-ink text-xs m-0">Focus Running</h3>
              </div>

              <div className="px-4 py-4 bg-cloud font-sans text-ink text-sm leading-relaxed">
                Focus session is still active. Continue or quit?
              </div>

              <div className="px-4 pb-4 bg-cloud flex items-center justify-end gap-2">
                <button
                  className="px-4 py-2 bg-sky border-4 border-ink shadow-neo font-pixel text-ink text-[10px] hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={() => setShowExitFocusConfirm(false)}>
                  Continue Focus
                </button>
                <button
                  className="px-4 py-2 bg-alert border-4 border-ink shadow-neo font-pixel text-cloud text-[10px] hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={handleQuitFocusAndClose}>
                  Quit
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {showSharedStopConfirm &&
        createPortal(
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setShowSharedStopConfirm(false);
              }
            }}>
            <div className="mobile-modal-panel max-w-md bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden">
              <div className="px-4 py-3 bg-alert border-b-4 border-ink">
                <h3 className="font-pixel text-cloud text-xs m-0">Stop Shared Focus?</h3>
              </div>

              <div className="px-4 py-4 bg-cloud font-sans text-ink text-sm leading-relaxed">
                This will stop the focus session for both users. Continue?
              </div>

              <div className="px-4 pb-4 bg-cloud flex items-center justify-end gap-2">
                <button
                  className="px-4 py-2 bg-sky border-4 border-ink shadow-neo font-pixel text-ink text-[10px] hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={() => setShowSharedStopConfirm(false)}>
                  Cancel
                </button>
                <button
                  className="px-4 py-2 bg-alert border-4 border-ink shadow-neo font-pixel text-cloud text-[10px] hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  onClick={confirmSharedStop}>
                  Stop For Both
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
