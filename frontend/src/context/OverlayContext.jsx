import React, { createContext, useContext, useState, useCallback } from "react";

const OverlayContext = createContext();

export function OverlayProvider({ children }) {
  // All UI state that shouldn't trigger Game re-renders
  const [chatOpen, setChatOpen] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [screenShareOpen, setScreenShareOpen] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studyTool, setStudyTool] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [incomingSharedPdf, setIncomingSharedPdf] = useState(null);
  const [notifications, setNotifications] = useState([]);

  const toggleChat = useCallback(() => {
    setChatOpen((v) => !v);
  }, []);

  const toggleMic = useCallback(() => {
    setMicOn((v) => !v);
  }, []);

  const toggleCam = useCallback(() => {
    setCamOn((v) => !v);
  }, []);

  const togglePip = useCallback(() => {
    setPipOpen((v) => !v);
  }, []);

  const toggleEmoji = useCallback(() => {
    setEmojiOpen((v) => !v);
  }, []);

  const toggleScreenShare = useCallback(() => {
    setScreenShareOpen((v) => !v);
  }, []);

  const toggleWhiteboard = useCallback(() => {
    setWhiteboardOpen((v) => !v);
  }, []);

  const toggleAI = useCallback(() => {
    setAiOpen((v) => !v);
  }, []);

  const toggleMusic = useCallback(() => {
    setMusicOpen((v) => !v);
  }, []);

  const toggleSettings = useCallback(() => {
    setSettingsOpen((v) => !v);
  }, []);

  const closeAllOverlays = useCallback(() => {
    setChatOpen(false);
    setPipOpen(false);
    setEmojiOpen(false);
    setScreenShareOpen(false);
    setStudyTool(null);
    setAiOpen(false);
  }, []);

  const value = {
    // State
    chatOpen,
    setChatOpen,
    micOn,
    setMicOn,
    camOn,
    setCamOn,
    pipOpen,
    setPipOpen,
    emojiOpen,
    setEmojiOpen,
    screenShareOpen,
    setScreenShareOpen,
    whiteboardOpen,
    setWhiteboardOpen,
    aiOpen,
    setAiOpen,
    musicOpen,
    setMusicOpen,
    settingsOpen,
    setSettingsOpen,
    studyTool,
    setStudyTool,
    unreadCount,
    setUnreadCount,
    incomingSharedPdf,
    setIncomingSharedPdf,
    notifications,
    setNotifications,
    // Memoized toggles
    toggleChat,
    toggleMic,
    toggleCam,
    togglePip,
    toggleEmoji,
    toggleScreenShare,
    toggleWhiteboard,
    toggleAI,
    toggleMusic,
    toggleSettings,
    closeAllOverlays,
  };

  return (
    <OverlayContext.Provider value={value}>
      {children}
    </OverlayContext.Provider>
  );
}

export function useOverlay() {
  const context = useContext(OverlayContext);
  if (!context) {
    throw new Error("useOverlay must be used within OverlayProvider");
  }
  return context;
}
