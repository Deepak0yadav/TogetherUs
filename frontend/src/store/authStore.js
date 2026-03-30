import { create } from 'zustand';

const AUTH_STORAGE_KEY = 'togetherUs-auth';

let initialUser = null;
let initialToken = null;
try {
  const stored = localStorage.getItem(AUTH_STORAGE_KEY);
  if (stored) {
    const parsed = JSON.parse(stored);
    initialUser = parsed.user || null;
    initialToken = parsed.token || null;
  }
} catch (e) {
  console.warn('Failed to parse auth from localStorage', e);
}

export const useAuthStore = create((set) => ({
  user: initialUser,
  token: initialToken,
  setAuth: (user, token) => {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user, token }));
    } catch (e) {
      console.warn('Failed to save auth to localStorage', e);
    }
    set({ user, token });
  },
  logout: () => {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
    set({ user: null, token: null });
  },
}));
