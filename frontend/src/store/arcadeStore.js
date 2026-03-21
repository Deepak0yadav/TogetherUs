import { create } from "zustand";

export const useArcadeStore = create((set, get) => ({
  isArcadeOpen: false,
  currentGameSlug: "",
  currentRoomCode: "",
  incomingInvite: null,

  openArcade: (gameSlug = "", roomCode = "") =>
    set({
      isArcadeOpen: true,
      currentGameSlug: gameSlug || "",
      currentRoomCode: roomCode || "",
    }),

  closeArcade: () =>
    set({
      isArcadeOpen: false,
      currentGameSlug: "",
      currentRoomCode: "",
    }),

  setCurrentGameSlug: (gameSlug = "") =>
    set({
      currentGameSlug: gameSlug,
      isArcadeOpen: true,
    }),

  setCurrentRoomCode: (roomCode = "") =>
    set({
      currentRoomCode: roomCode,
      isArcadeOpen: true,
    }),

  setIncomingInvite: (invite) => set({ incomingInvite: invite || null }),
  dismissInvite: () => set({ incomingInvite: null }),

  joinInvite: () => {
    const invite = get().incomingInvite;
    if (!invite?.gameSlug) {
      set({ incomingInvite: null });
      return;
    }
    set({
      isArcadeOpen: true,
      currentGameSlug: invite.gameSlug,
      currentRoomCode: invite.inviteData || invite.roomCode || "",
      incomingInvite: null,
    });
  },
}));
