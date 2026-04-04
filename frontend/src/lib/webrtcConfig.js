const DEFAULT_STUN_ICE_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

const warnedContexts = new Set();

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

function splitCommaSeparatedUrls(rawValue) {
  return String(rawValue || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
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

function dedupeIceServers(servers) {
  const seen = new Set();

  return servers.filter((server) => {
    if (!server) return false;

    const key = JSON.stringify({
      urls: [...server.urls].sort(),
      username: server.username || "",
      credential: server.credential || "",
    });

    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hasProtocol(server, protocolPattern) {
  return server?.urls?.some((value) => protocolPattern.test(String(value)));
}

function parseConfiguredIceServers(rawValue) {
  const trimmed = String(rawValue || "").trim();
  if (!trimmed) return [];

  try {
    const parsed = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map(normalizeIceServer).filter(Boolean);
  } catch (error) {
    return [];
  }
}

function parseTurnIceServerFromEnv() {
  const urls = splitCommaSeparatedUrls(
    import.meta.env.VITE_WEBRTC_TURN_URLS || "",
  );
  if (urls.length === 0) return null;

  const username = String(
    import.meta.env.VITE_WEBRTC_TURN_USERNAME || "",
  ).trim();
  const credential = String(
    import.meta.env.VITE_WEBRTC_TURN_CREDENTIAL || "",
  ).trim();

  return normalizeIceServer({
    urls,
    username,
    credential,
  });
}

function parseStunIceServersFromEnv() {
  const urls = splitCommaSeparatedUrls(
    import.meta.env.VITE_WEBRTC_STUN_URLS || "",
  );

  if (urls.length === 0) return [];

  const server = normalizeIceServer({ urls });
  return server ? [server] : [];
}

function buildIceServerList() {
  const configuredServers = parseConfiguredIceServers(
    import.meta.env.VITE_WEBRTC_ICE_SERVERS,
  );
  const envStunServers = parseStunIceServersFromEnv();
  const envTurnServer = parseTurnIceServerFromEnv();

  const merged = dedupeIceServers([
    ...configuredServers,
    ...envStunServers,
    ...(envTurnServer ? [envTurnServer] : []),
  ]);

  if (merged.length === 0) {
    return DEFAULT_STUN_ICE_SERVERS;
  }

  if (!merged.some((server) => hasProtocol(server, /^stuns?:/i))) {
    merged.unshift(...DEFAULT_STUN_ICE_SERVERS);
  }

  return dedupeIceServers(merged);
}

export const WEBRTC_ICE_SERVERS = buildIceServerList();
export const WEBRTC_HAS_TURN = WEBRTC_ICE_SERVERS.some((server) =>
  hasProtocol(server, /^turns?:/i),
);
export const WEBRTC_CONFIG_WARNING = WEBRTC_HAS_TURN
  ? null
  : [
      "Cross-network calls are running without a TURN relay.",
      "Same-network users may connect, but users on different networks can fail behind strict NATs.",
      "Set VITE_WEBRTC_TURN_URLS, VITE_WEBRTC_TURN_USERNAME, and VITE_WEBRTC_TURN_CREDENTIAL",
      "or provide a JSON array in VITE_WEBRTC_ICE_SERVERS.",
    ].join(" ");

export function createRtcConfiguration(overrides = {}) {
  return {
    iceServers: WEBRTC_ICE_SERVERS,
    iceCandidatePoolSize: 10,
    ...overrides,
  };
}

export function warnIfMissingTurn(context = "webrtc") {
  if (!WEBRTC_CONFIG_WARNING) return;
  if (typeof console === "undefined" || typeof console.warn !== "function") {
    return;
  }
  if (warnedContexts.has(context)) return;

  warnedContexts.add(context);
  console.warn(`[${context}] ${WEBRTC_CONFIG_WARNING}`);
}
