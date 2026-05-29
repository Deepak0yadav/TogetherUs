const STORAGE_PREFIX = "togetherus:dm-chat";
const STORAGE_VERSION = 1;
const MAX_MESSAGES = 50;
const MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

function normalizeId(id) {
  const s = String(id || "").trim();
  return s || null;
}

function sanitizeMessage(message) {
  if (!message || typeof message !== "object") return null;
  const id = String(message.id || "").trim();
  const text = typeof message.text === "string" ? message.text : null;
  if (!id || text == null) return null;
  return {
    id,
    text,
    fromUser: message.fromUser
      ? {
          id: message.fromUser?.id ?? null,
          displayName: typeof message.fromUser?.displayName === "string" ? message.fromUser.displayName : "",
          photoUrl: typeof message.fromUser?.photoUrl === "string" ? message.fromUser.photoUrl : "",
        }
      : null,
    // Server sends `ts` (unix ms); client ack writes `createdAt`. Accept either.
    createdAt:
      typeof message.createdAt === "number"
        ? message.createdAt
        : typeof message.createdAt === "string"
          ? message.createdAt
          : typeof message.ts === "number"
            ? message.ts
            : Date.now(),
  };
}

function dedupeAndTrim(messages, maxMessages = MAX_MESSAGES) {
  if (!Array.isArray(messages) || maxMessages <= 0) return [];
  const seen = new Set();
  const unique = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const s = sanitizeMessage(messages[i]);
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    unique.push(s);
    if (unique.length >= maxMessages) break;
  }
  unique.reverse();
  return unique;
}

function getKey(selfUserId, peerId) {
  const self = normalizeId(selfUserId);
  const peer = normalizeId(peerId);
  if (!self || !peer) return null;
  return `${STORAGE_PREFIX}:${self}:${peer}`;
}

export function readDmChatHistory(selfUserId, peerId) {
  if (typeof window === "undefined" || !window.localStorage) return [];
  const key = getKey(selfUserId, peerId);
  if (!key) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);

    // Discard DM history older than MAX_AGE_MS.
    if (parsed?.savedAt && Date.now() - parsed.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(key);
      return [];
    }

    const incoming = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.messages)
        ? parsed.messages
        : [];
    return dedupeAndTrim(incoming);
  } catch {
    return [];
  }
}

export function writeDmChatHistory(selfUserId, peerId, messages) {
  if (typeof window === "undefined" || !window.localStorage) return;
  const key = getKey(selfUserId, peerId);
  if (!key) return;
  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ version: STORAGE_VERSION, savedAt: Date.now(), messages: dedupeAndTrim(messages) }),
    );
  } catch {
    // quota or privacy-mode — ignore
  }
}

export function clearDmChatHistory(selfUserId, peerId) {
  if (typeof window === "undefined" || !window.localStorage) return;
  const key = getKey(selfUserId, peerId);
  if (!key) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // best effort
  }
}
