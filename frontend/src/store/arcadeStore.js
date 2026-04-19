import { create } from "zustand";

export const useArcadeStore = create((set, get) => ({
  isArcadeOpen: false,
  currentGameSlug: "",
  incomingGameSelect: null, // { gameSlug, senderName, sentAt }
  arcadeNotice: "",

  openArcade: (gameSlug = "") =>
    set({ isArcadeOpen: true, currentGameSlug: gameSlug || "" }),

  closeArcade: () =>
    set({ isArcadeOpen: false, currentGameSlug: "" }),

  setCurrentGameSlug: (gameSlug = "") =>
    set({ currentGameSlug: gameSlug || "", isArcadeOpen: gameSlug ? true : get().isArcadeOpen }),

  setIncomingGameSelect: (data) => set({ incomingGameSelect: data || null }),
  dismissGameSelect: () => set({ incomingGameSelect: null }),
  setArcadeNotice: (message = "") => set({ arcadeNotice: message || "" }),
  clearArcadeNotice: () => set({ arcadeNotice: "" }),

  acceptGameSelect: () => {
    const gs = get().incomingGameSelect;
    if (!gs?.gameSlug) { set({ incomingGameSelect: null }); return; }
    set({ isArcadeOpen: true, currentGameSlug: gs.gameSlug, incomingGameSelect: null });
  },
}));
