import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

const AUTH_STORAGE_KEY = 'togetherUs-auth';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      setAuth: (user, token) => {
        try {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        } catch {}
        set({ user, token });
      },
      logout: () => {
        try {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        } catch {}
        set({ user: null, token: null });
      },
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
