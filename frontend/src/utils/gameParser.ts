const EMBED_BASE_URL = "https://www.crazygames.com/embed";
const ROOM_QUERY_KEYS = [
  "room",
  "roomCode",
  "roomcode",
  "code",
  "lobby",
  "lobbyCode",
  "lobbycode",
];

function normalizeInput(value: unknown) {
  if (value == null) return "";
  let normalized = String(value).trim().replace(/^["']|["']$/g, "");
  try {
    normalized = decodeURIComponent(normalized);
  } catch {
    // keep original value when decoding fails
  }
  return normalized.trim();
}

function normalizeSlug(value: unknown) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
}

function parseUrlLike(value: string): URL | null {
  if (!value) return null;
  try {
    return new URL(value);
  } catch {
    // ignored
  }

  if (value.startsWith("www.")) {
    try {
      return new URL(`https://${value}`);
    } catch {
      return null;
    }
  }

  return null;
}

function getRoomFromSearchParams(searchParams: URLSearchParams) {
  for (const key of ROOM_QUERY_KEYS) {
    const value = searchParams.get(key);
    if (value) return normalizeInput(value);
  }
  return "";
}

function getRoomFromHash(hash: string) {
  if (!hash) return "";
  const hashValue = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!hashValue) return "";

  const hashParams = new URLSearchParams(
    hashValue.startsWith("?") ? hashValue.slice(1) : hashValue,
  );
  const fromParams = getRoomFromSearchParams(hashParams);
  if (fromParams) return fromParams;

  if (!hashValue.includes("=")) {
    return normalizeInput(hashValue);
  }

  return "";
}

function extractSuffixFromCrazyGamesUrl(url: URL, gameSlug: string) {
  const query = url.search || "";
  const hash = url.hash || "";
  if (query || hash) return `${query}${hash}`;

  // Handle edge cases like /game/smash-karts/ABCD where room info
  // is encoded in an extra path segment.
  const normalizedSlug = normalizeSlug(gameSlug);
  const pathParts = url.pathname
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
  const gameIndex = pathParts.findIndex((part) =>
    ["game", "embed"].includes(part.toLowerCase()),
  );
  if (gameIndex >= 0 && pathParts.length > gameIndex + 1) {
    const slugFromUrl = normalizeSlug(pathParts[gameIndex + 1]);
    const tail = pathParts.slice(gameIndex + 2).join("/");
    if (slugFromUrl === normalizedSlug && tail) {
      return `?room=${encodeURIComponent(normalizeInput(tail))}`;
    }
  }

  return "";
}

export function extractRoomCodeFromInviteInput(pastedInput: unknown) {
  const raw = normalizeInput(pastedInput);
  if (!raw) return "";

  if (raw.startsWith("?")) {
    return getRoomFromSearchParams(new URLSearchParams(raw.slice(1)));
  }

  if (raw.startsWith("#")) {
    return getRoomFromHash(raw);
  }

  const parsedUrl = parseUrlLike(raw);
  if (parsedUrl) {
    const fromQuery = getRoomFromSearchParams(parsedUrl.searchParams);
    if (fromQuery) return fromQuery;

    const fromHash = getRoomFromHash(parsedUrl.hash);
    if (fromHash) return fromHash;

    return "";
  }

  if (raw.includes("=") && !raw.includes(" ")) {
    const queryParams = new URLSearchParams(raw.replace(/^\?/, ""));
    const fromQuery = getRoomFromSearchParams(queryParams);
    if (fromQuery) return fromQuery;
  }

  return raw;
}

export function formatGameEmbedUrl(gameSlug: unknown, pastedInput: unknown) {
  const normalizedSlug = normalizeSlug(gameSlug);
  if (!normalizedSlug) return "";

  const base = `${EMBED_BASE_URL}/${normalizedSlug}`;
  const raw = normalizeInput(pastedInput);
  if (!raw) return base;

  if (raw.startsWith("?") || raw.startsWith("#")) {
    return `${base}${raw}`;
  }

  const parsedUrl = parseUrlLike(raw);
  if (parsedUrl) {
    const suffix = extractSuffixFromCrazyGamesUrl(parsedUrl, normalizedSlug);
    if (suffix) return `${base}${suffix}`;

    const fallbackRoom = extractRoomCodeFromInviteInput(raw);
    if (fallbackRoom) {
      return `${base}?room=${encodeURIComponent(fallbackRoom)}`;
    }

    return base;
  }

  if (raw.includes("=") && !raw.includes(" ")) {
    const queryString = raw.replace(/^\?/, "");
    return `${base}?${queryString}`;
  }

  return `${base}?room=${encodeURIComponent(raw)}`;
}
