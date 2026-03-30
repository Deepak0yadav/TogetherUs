function trimTrailingSlash(value = "") {
      return String(value).trim().replace(/\/$/, "");
}

function isLocalHost() {
      if (typeof window === "undefined") return false;
      const host = String(window.location.hostname || "").toLowerCase();
      return host === "localhost" || host === "127.0.0.1";
}

function isLoopbackOrigin(value = "") {
      try {
            const url = new URL(value);
            const host = String(url.hostname || "").toLowerCase();
            return host === "localhost" || host === "127.0.0.1";
      } catch {
            return false;
      }
}

function resolveApiOrigin() {
      const envOrigin = trimTrailingSlash(import.meta.env.VITE_API_URL || "");
      if (envOrigin) {
            // When the app is opened through ngrok or another remote host, a localhost
            // API URL points at the phone itself and guarantees mobile auth failures.
            if (isLoopbackOrigin(envOrigin) && !isLocalHost()) {
                  return "";
            }
            return envOrigin;
      }

      // In local dev, default to backend dev port for convenience.
      if (isLocalHost()) return "http://localhost:4001";

      // In production, no env means use same-origin so reverse proxies can work.
      return "";
}

export const API_ORIGIN = resolveApiOrigin();
export const SOCKET_ORIGIN = API_ORIGIN;
