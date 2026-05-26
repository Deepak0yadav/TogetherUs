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
} catch (e) {}

export const useAuthStore = create((set) => ({
  user: initialUser,
  token: initialToken,
  loading: !initialToken,
  confirmed: Boolean(initialToken),
  setAuth: (user, token) => {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user, token }));
    } catch (e) {}
    set({ user, token, loading: false, confirmed: true });
  },
  finishLoading: () => set({ loading: false, confirmed: true }),
  updateUser: (patch) =>
    set((state) => {
      const nextUser =
        typeof patch === 'function'
          ? patch(state.user)
          : { ...(state.user || {}), ...(patch || {}) };

      try {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ user: nextUser, token: state.token }));
      } catch (e) {}

      return { user: nextUser };
    }),
  logout: () => {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
    set({ user: null, token: null, loading: false, confirmed: true });
  },
}));
