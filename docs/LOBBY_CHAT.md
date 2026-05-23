# Lobby Chat — Slowmode

Public, text-only chat visible to all users in a lobby shard.
Messages are delivered **immediately** when sent.  After sending, the same user
must wait for the **slowmode window** (default 6 s) before sending again — matching
Discord's slowmode behavior.

---

## Socket Events

| Direction | Event | Payload |
|-----------|-------|---------|
| client → server | `lobby:chat:send` | `{ roomId: string, text: string }` |
| server → all in room | `lobby:chat:recv` | `{ message: Message }` |
| server → sender | `lobby:chat:error` | `{ reason: string, code: number, retryAfterMs: number }` |
| server → sender (ack) | _(callback)_ | `{ ok: true, messageId: string }` or `{ error, code }` |

> **Note:** There is no `lobby:chat:queued` or `lobby:chat:delete` event.
> Messages appear immediately and stay permanently visible.

### Message shape

```json
{
  "id": "uuid-v4",
  "roomId": "main-e16f8299",
  "user": { "id": "uuid", "displayName": "Alice" },
  "text": "Hello lobby!",
  "ts": 1716000000000
}
```

---

## Delivery Lifecycle

1. Client emits `lobby:chat:send` with `{ roomId, text }`.
2. Server validates room membership, text, and slowmode state.
3. Server calls `recordSlowmode(userId)` and immediately broadcasts
   `lobby:chat:recv` to **all clients** in the room.
4. Server acks `{ ok: true, messageId }` to the sender.
5. The client starts a local cooldown timer equal to `SLOWMODE_MS` so the
   send button disables immediately, without waiting for a server rejection.

---

## Slowmode / Rate Limits

Both limits are enforced server-side; the client also disables the input
during the cooldown for UX purposes only.

| Limit | Default | Env var | Behaviour on breach |
|-------|---------|---------|---------------------|
| Per-user slowmode | 6 s | `LOBBY_CHAT_SLOWMODE_MS` | 429 ack + `lobby:chat:error` with `retryAfterMs` |
| Max text length | 300 chars | — | 400 ack |
| Empty text | — | — | 400 ack |

`LOBBY_CHAT_SLOWMODE_MS` is clamped to [5000, 10000] on the server regardless
of what the env var is set to.

---

## Persistence

Lobby chat messages are **not persisted** to the database.

- No `chat_messages` rows are written.
- Reconnecting clients receive only live messages broadcast after they joined.
- This is intentional: the feature is ephemeral-first.

---

## Cluster Considerations

### Single-server (current default)

`io.to(room).emit()` with the `@socket.io/redis-adapter` propagates the event
to **all connected clients regardless of which server instance they are on**.

The in-memory `userSlowmodeState` Map is per-process, so in a multi-server
deployment a user could bypass the slowmode by having their connections spread
across different servers.  This is an acceptable trade-off for the current
single-server setup.

### Cluster-resilient slowmode (Redis)

Replace the in-memory Map with a Redis key that expires after `SLOWMODE_MS`:

```
SET lobby:chat:slowmode:{userId} 1 PX {SLOWMODE_MS}
```

On `lobby:chat:send`, call `SET NX` (set-if-not-exists).  If the key already
exists (SET returned null), the user is still in slowmode — reject with 429
and `retryAfterMs = PTTL lobby:chat:slowmode:{userId}`.

Redis key helpers are already exported from `backend/src/db/redis.js`:
- `lobbyChatRateLimitKey(userId)` → `lobby:chat:ratelimit:{userId}`
- `lobbyChatBurstKey(userId)` → `lobby:chat:burst:{userId}`

---

## Running the Backend Unit Tests

```bash
node --test backend/src/modules/lobby/__tests__/lobby-chat-handlers.test.js
```

Requires Node 20.x (confirmed in this project).

---

## Manual Test Steps

1. Start the dev stack:
   ```bash
   npm run dev
   ```

2. Open two browser windows (different profiles or incognito) and log in as
   two different users.

3. Navigate both to **http://localhost:5173/lobby** — both land in the same
   lobby shard and the Lobby Chat panel appears in the right sidebar.

4. **Send a message** in Window A.
   - Window A: message appears immediately.
   - Window B: message appears immediately (server broadcast via `lobby:chat:recv`).
   - Window A input: disabled for ~6 s ("Slowmode 6s…" placeholder).

5. **Try to send again immediately** in Window A.
   - Blocked — "Slowmode — wait Xs" notice appears.
   - Window B: not affected, can send normally.

6. **Wait for cooldown to expire** (~6 s) and send again in Window A.
   - Message appears immediately for both windows.

7. **Max length test:** paste 301 characters and press Enter.
   - Server rejects with a 400 error; client `maxLength` also blocks at 300.

8. **XSS test:** send `<script>alert(1)</script>` as message text.
   - Both windows render the literal string — no alert fires (React text escaping).
