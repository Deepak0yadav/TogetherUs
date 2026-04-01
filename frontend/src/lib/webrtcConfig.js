const DEFAULT_ICE_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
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
      return DEFAULT_ICE_SERVERS;
    }

    const normalized = parsed.map(normalizeIceServer).filter(Boolean);
    if (normalized.length === 0) {
      return DEFAULT_ICE_SERVERS;
    }

    return normalized;
  } catch (error) {
    return DEFAULT_ICE_SERVERS;
  }
}

export const WEBRTC_ICE_SERVERS = parseConfiguredIceServers(
  import.meta.env.VITE_WEBRTC_ICE_SERVERS,
);
