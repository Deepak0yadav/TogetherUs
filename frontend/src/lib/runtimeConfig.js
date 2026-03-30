function trimTrailingSlash(value = "") {
      return String(value).trim().replace(/\/$/, "");
}

function isLocalHost() {
      if (typeof window === "undefined") return false;
      const host = String(window.location.hostname || "").toLowerCase();
      return host === "localhost" || host === "127.0.0.1";
}

function isLocalDevOrigin(value = "") {
      try {
            const parsed = new URL(value);
            const host = String(parsed.hostname || "").toLowerCase();
            return host === "localhost" || host === "127.0.0.1";
      } catch {
            return false;
      }
}

function resolveApiOrigin() {
      const envOrigin = trimTrailingSlash(import.meta.env.VITE_API_URL || "");
      if (envOrigin) {
            // In local dev, prefer same-origin requests so Vite proxy handles
            // API + socket traffic and avoids flaky CORS/network mismatches.
            if (isLocalHost() && isLocalDevOrigin(envOrigin)) return "";
            return envOrigin;
      }

      // In local dev, default to backend dev port for convenience.
      if (isLocalHost()) return "";

      // In production, no env means use same-origin so reverse proxies can work.
      return "";
}

export const API_ORIGIN = resolveApiOrigin();
export const SOCKET_ORIGIN = API_ORIGIN;
