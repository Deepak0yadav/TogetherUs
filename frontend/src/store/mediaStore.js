import { create } from "zustand";

function resolveBoolean(valueOrUpdater, previousValue) {
  const nextValue =
    typeof valueOrUpdater === "function"
      ? valueOrUpdater(previousValue)
      : valueOrUpdater;
  return Boolean(nextValue);
}

export const useMediaStore = create((set, get) => ({
  micOn: true,
  camOn: false,
  previousMediaState: null,
  pendingMediaState: null,
  restoreNonce: 0,
  restorePending: false,

  setMicOn: (valueOrUpdater) =>
    set((state) => ({
      micOn: resolveBoolean(valueOrUpdater, state.micOn),
    })),

  setCamOn: (valueOrUpdater) =>
    set((state) => ({
      camOn: resolveBoolean(valueOrUpdater, state.camOn),
    })),

  setMediaState: (nextState = {}) =>
    set((state) => ({
      micOn:
        typeof nextState.micOn === "boolean" ? nextState.micOn : state.micOn,
      camOn:
        typeof nextState.camOn === "boolean" ? nextState.camOn : state.camOn,
    })),

  capturePreviousMediaState: () => {
    const state = get();
    const snapshot = {
      micOn: Boolean(state.micOn),
      camOn: Boolean(state.camOn),
    };

    if (state.previousMediaState) {
      return state.previousMediaState;
    }

    set({ previousMediaState: snapshot });
    return snapshot;
  },

  restorePreviousMediaState: () => {
    const snapshot = get().previousMediaState;
    if (!snapshot) return null;

    set((state) => ({
      micOn: Boolean(snapshot.micOn),
      camOn: Boolean(snapshot.camOn),
      pendingMediaState: {
        micOn: Boolean(snapshot.micOn),
        camOn: Boolean(snapshot.camOn),
      },
      previousMediaState: null,
      restoreNonce: state.restoreNonce + 1,
      restorePending: true,
    }));

    return snapshot;
  },

  requestMediaStateApply: () =>
    set((state) => ({
      pendingMediaState: {
        micOn: Boolean(state.micOn),
        camOn: Boolean(state.camOn),
      },
      previousMediaState: null,
      restoreNonce: state.restoreNonce + 1,
      restorePending: true,
    })),

  resetMediaStateToDefault: () =>
    set((state) => ({
      micOn: true,
      camOn: false,
      pendingMediaState: {
        micOn: true,
        camOn: false,
      },
      previousMediaState: null,
      restoreNonce: state.restoreNonce + 1,
      restorePending: true,
    })),

  acknowledgeMediaRestore: () =>
    set({ restorePending: false, pendingMediaState: null }),

  clearPreviousMediaState: () => set({ previousMediaState: null }),
}));
