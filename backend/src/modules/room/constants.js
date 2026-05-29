const DEFAULT_PRIVATE_ROOM_EMPTY_GRACE_MS = 30 * 60 * 1000;

function parseGraceMs(value) {
  const parsed = Number.parseInt(String(value || ''), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_PRIVATE_ROOM_EMPTY_GRACE_MS;
  }

  return parsed;
}

export const PRIVATE_ROOM_EMPTY_GRACE_MS = parseGraceMs(
  process.env.PRIVATE_ROOM_EMPTY_GRACE_MS
);

export const PRIVATE_ROOM_EMPTY_GRACE_SECONDS = PRIVATE_ROOM_EMPTY_GRACE_MS / 1000;
