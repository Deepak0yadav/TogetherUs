const DEFAULT_ICE_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
  // ── Open Relay TURN servers (free tier) ─────────────────────────────────
  // These are required for mobile devices on cellular networks (4G/5G LTE)
  // because STUN alone fails behind Carrier-Grade NAT (CGNAT).
  {
    urls: "turn:openrelay.metered.ca:80",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
  {
    urls: "turn:openrelay.metered.ca:443",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
  {
    urls: "turn:openrelay.metered.ca:443?transport=tcp",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
  {
    urls: "turns:openrelay.metered.ca:443",
    username: "openrelayproject",
    credential: "openrelayproject",
  },
];

function normalizeUrls(urls) {
  if (Array.isArray(urls)) {
    return urls
      .map((value) => String(value || "").trim())
      .filter(Boolean);
  }

  if (typeof urls === "string") {
    const trimmed = urls.trim();
    return trimmed ? [trimmed] : [];
  }

  return [];
}

function normalizeIceServer(server) {
  if (!server || typeof server !== "object") return null;

  const urls = normalizeUrls(server.urls);
  if (urls.length === 0) return null;

  const normalized = { urls };
  if (typeof server.username === "string" && server.username.trim()) {
    normalized.username = server.username.trim();
  }
  if (typeof server.credential === "string" && server.credential.trim()) {
    normalized.credential = server.credential.trim();
  }

  return normalized;
}

function parseConfiguredIceServers(rawValue) {
  const trimmed = String(rawValue || "").trim();
  if (!trimmed) return DEFAULT_ICE_SERVERS;

  try {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      console.warn(
        "[webrtc] VITE_WEBRTC_ICE_SERVERS must be a JSON array. Falling back to defaults.",
      );
      return DEFAULT_ICE_SERVERS;
    }

    const normalized = parsed.map(normalizeIceServer).filter(Boolean);
    if (normalized.length === 0) {
      console.warn(
        "[webrtc] VITE_WEBRTC_ICE_SERVERS did not contain any valid ICE server entries. Falling back to defaults.",
      );
      return DEFAULT_ICE_SERVERS;
    }

    return normalized;
  } catch (error) {
    console.warn(
      "[webrtc] Failed to parse VITE_WEBRTC_ICE_SERVERS. Falling back to defaults.",
      error,
    );
    return DEFAULT_ICE_SERVERS;
  }
}

export const WEBRTC_ICE_SERVERS = parseConfiguredIceServers(
  import.meta.env.VITE_WEBRTC_ICE_SERVERS,
);
