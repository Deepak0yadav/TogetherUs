import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

const AUTH_STORAGE_KEY = 'togetherUs-auth';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      pendingMovementTutorial: false,
      setAuth: (user, token, options = {}) => {
        try {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        } catch {}
        set({
          user,
          token,
          pendingMovementTutorial: Boolean(options.pendingMovementTutorial),
        });
      },
      completeMovementTutorial: () => set({ pendingMovementTutorial: false }),
      logout: () => {
        try {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        } catch {}
        set({ user: null, token: null, pendingMovementTutorial: false });
      },
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
