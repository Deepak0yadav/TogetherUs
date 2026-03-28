import { create } from 'zustand';

const AUTH_STORAGE_KEY = 'togetherUs-auth';

export const useAuthStore = create((set) => ({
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
}));
