const STORAGE_PREFIX = "togetherus:lobby-chat";
const STORAGE_VERSION = 1;
const FALLBACK_MAX_MESSAGES = 50;
// Lobby chat is ephemeral — discard history older than this on next read.
const MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

function normalizeLobbyId(lobbyId) {
      const normalized = String(lobbyId || "").trim();
      return normalized || null;
}

function sanitizeMessage(message) {
      if (!message || typeof message !== "object") return null;
      const id = String(message.id || "").trim();
      const text = typeof message.text === "string" ? message.text : null;
      if (!id || text == null) return null;

      return {
            id,
            text,
            user: {
                  id: message.user?.id ?? null,
                  displayName:
                        typeof message.user?.displayName === "string"
                              ? message.user.displayName
                              : typeof message.user?.name === "string"
                                    ? message.user.name
                                    : "",
                  photoUrl:
                        typeof message.user?.photoUrl === "string"
                              ? message.user.photoUrl
                              : typeof message.user?.photo_url === "string"
                                    ? message.user.photo_url
                                    : typeof message.user?.avatarUrl === "string"
                                          ? message.user.avatarUrl
                                          : "",
            },
            createdAt:
                  typeof message.createdAt === "number"
                        ? message.createdAt
                        : typeof message.ts === "number"
                              ? message.ts
                              : typeof message.createdAt === "string"
                                    ? message.createdAt
                                    : Date.now(),
      };
}

function dedupeAndTrim(messages, maxMessages = FALLBACK_MAX_MESSAGES) {
      if (!Array.isArray(messages) || maxMessages <= 0) return [];

      const seen = new Set();
      const unique = [];

      for (let index = messages.length - 1; index >= 0; index -= 1) {
            const sanitized = sanitizeMessage(messages[index]);
            if (!sanitized || seen.has(sanitized.id)) continue;
            seen.add(sanitized.id);
            unique.push(sanitized);
            if (unique.length >= maxMessages) break;
      }

      unique.reverse();
      return unique;
}

export function getLobbyChatStorageKey(lobbyId) {
      const normalizedLobbyId = normalizeLobbyId(lobbyId);
      return normalizedLobbyId ? `${STORAGE_PREFIX}:${normalizedLobbyId}` : null;
}

export function readLobbyChatHistory(lobbyId, options = {}) {
      if (typeof window === "undefined" || !window.localStorage) return [];

      const key = getLobbyChatStorageKey(lobbyId);
      if (!key) return [];

      const maxMessages = Number.isFinite(Number(options.maxMessages))
            ? Math.max(1, Number(options.maxMessages))
            : FALLBACK_MAX_MESSAGES;

      try {
            const raw = window.localStorage.getItem(key);
            if (!raw) return [];

            const parsed = JSON.parse(raw);

            // Lobby chat is ephemeral — discard sessions older than MAX_AGE_MS.
            if (parsed?.savedAt && Date.now() - parsed.savedAt > MAX_AGE_MS) {
                  window.localStorage.removeItem(key);
                  return [];
            }

            const incoming = Array.isArray(parsed)
                  ? parsed
                  : Array.isArray(parsed?.messages)
                        ? parsed.messages
                        : [];

            return dedupeAndTrim(incoming, maxMessages);
      } catch {
            return [];
      }
}

export function writeLobbyChatHistory(lobbyId, messages, options = {}) {
      if (typeof window === "undefined" || !window.localStorage) return;

      const key = getLobbyChatStorageKey(lobbyId);
      if (!key) return;

      const maxMessages = Number.isFinite(Number(options.maxMessages))
            ? Math.max(1, Number(options.maxMessages))
            : FALLBACK_MAX_MESSAGES;

      const payload = {
            version: STORAGE_VERSION,
            savedAt: Date.now(),
            messages: dedupeAndTrim(messages, maxMessages),
      };

      try {
            window.localStorage.setItem(key, JSON.stringify(payload));
      } catch {
            // Ignore quota or privacy-mode errors.
      }
}

export function clearLobbyChatHistory(lobbyId) {
      if (typeof window === "undefined" || !window.localStorage) return;

      const key = getLobbyChatStorageKey(lobbyId);
      if (!key) return;

      try {
            window.localStorage.removeItem(key);
      } catch {
            // best effort
      }
}

export function appendLobbyChatMessage(messages, incomingMessage, maxMessages = FALLBACK_MAX_MESSAGES) {
      const next = Array.isArray(messages) ? [...messages, incomingMessage] : [incomingMessage];
      return dedupeAndTrim(next, maxMessages);
}