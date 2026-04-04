function trimTrailingSlash(value = "") {
      return String(value).trim().replace(/\/$/, "");
}

function isLoopbackHost(host = "") {
      const normalizedHost = String(host || "").toLowerCase();
      return (
            normalizedHost === "localhost" ||
            normalizedHost === "127.0.0.1" ||
            normalizedHost === "[::1]"
      );
}

function isLocalHost() {
      if (typeof window === "undefined") return false;
      return isLoopbackHost(window.location.hostname || "");
}

function isLocalDevOrigin(value = "") {
      try {
            const parsed = new URL(value);
            return isLoopbackHost(parsed.hostname || "");
      } catch {
            return false;
      }
}

function resolveApiOrigin() {
      const envOrigin = trimTrailingSlash(import.meta.env.VITE_API_URL || "");
      if (envOrigin) {
            // If the frontend is being opened from another device or a deployed
            // host, never point that user back to their own localhost.
            if (!isLocalHost() && isLocalDevOrigin(envOrigin)) return "";

            // In local dev, prefer same-origin requests so Vite proxy handles
            // API + socket traffic and avoids flaky CORS/network mismatches.
            if (isLocalHost() && isLocalDevOrigin(envOrigin)) return "";
            return envOrigin;
      }

      // In local dev, default to same-origin so the Vite proxy can forward.
      if (isLocalHost()) return "";

      // In production, no env means use same-origin so reverse proxies can work.
      return "";
}

export const API_ORIGIN = resolveApiOrigin();
export const SOCKET_ORIGIN = API_ORIGIN;
