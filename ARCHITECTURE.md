# TogetherOS — Architecture & Implementation Reference

**Product:** A persistent 2D virtual home for long-distance couples (Gather Town–style).  
**Stack:** Monorepo (npm workspaces): `backend` (Node/Express), `frontend` (React + Vite + Phaser 3).

---

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           FRONTEND (React + Vite)                         │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────────────────┐  │
│  │ Auth/Pages  │  │ Apartment    │  │ Phaser Game (RoomScene)          │  │
│  │ Login, Reg, │  │ room + socket│  │ • Floor, walls, furniture        │  │
│  │ Home        │  │ GameHUD      │  │ • Player avatar, movement       │  │
│  └──────┬──────┘  │ zone overlays│  │ • Interaction (sit, sleep, door)│  │
│         │         └──────┬───────┘  │ • Zone detection → socket       │  │
│         │                │          └──────────────┬──────────────────┘  │
│         │                │                         │                      │
│         └────────────────┼─────────────────────────┼──────────────────────┤
│                          │  REST + Socket.IO       │                      │
└──────────────────────────┼─────────────────────────┼──────────────────────┘
                           ▼                         ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        BACKEND (Node.js + Express)                        │
│  HTTP: /api/auth, /api/couples, /api/rooms   Socket: room, move, zone,   │
│  JWT auth, Passport (optional Google), pg    watch, focus, webrtc, chat  │
└─────────────────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  PostgreSQL (users, couples, rooms, sessions)  │  Redis (positions,     │
│  Docker: postgres:16-alpine :5432               │  zones, watch, focus)   │
│                                                 │  Docker: redis:7 :6379  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Backend (Node.js / Express / Socket.IO)

### 2.1 Entry & HTTP

- **`server.js`**: Loads env (`dotenv`), calls `initDb()` (PostgreSQL), creates `http.Server` from `app`, calls `initSocket(server)`, listens on `PORT` (default 4000; often 4001 in .env).
- **`app.js`**: Express app. CORS (allow frontend origin/localhost:51xx), `express.json()`, `cookie-parser`, `express-session`, Passport init/session. Routes:
  - **`/api/auth`** — login, register, me, optional Google OAuth.
  - **`/api/couples`** — create couple, join by invite code, get my couple.
  - **`/api/rooms`** — get my room, room by id; session-related routes for room data.
- **`/api/health`** — returns `{ status: 'ok' }`.

### 2.2 Database

- **PostgreSQL** (`db/client.js`): Pool with `DATABASE_URL`; `initDb()` runs `SELECT 1`; used for users, couples, rooms, focus sessions.
- **Redis** (`db/redis.js`): Single client from `REDIS_URL`. Keys:
  - `room:{roomId}:positions` — Hash: userId → JSON `{ x, y, direction, emote, updatedAt }`.
  - `room:{roomId}:active_zone` — Hash: userId → zone id (kitchen, lounge, garden, bedroom, office).
  - `room:{roomId}:watch` — String: JSON `{ url, playing, time, updatedAt }` (YouTube sync).
  - `room:{roomId}:focus` — String: JSON `{ remaining, total, running, startedAt }` (Pomodoro).

### 2.3 Socket.IO

- **`socket.js`**: Creates Socket.IO server on same HTTP server; CORS aligned with frontend; `path: '/socket.io'`; middleware **`socketAuth`** (JWT from `handshake.auth.token` or `handshake.query.token`; verifies, loads user, sets `socket.user`).
- **Handlers** (all require authenticated `socket.user` and often `socket.roomId` after `room:join`):
  - **Room** (`room-handlers.js`): `room:join` — validate room + couple membership, `socket.join(roomId)`, set `socket.roomId`, return Redis positions; on `disconnect`, remove user from positions and emit `avatar:left`.
  - **Movement** (`movement-handlers.js`): `move` — payload `{ x, y, direction, emote }`; store in Redis `room:{roomId}:positions`; broadcast `avatar:move` to room.
  - **Zone** (`zone-handlers.js`): `zone:enter` — payload `{ zone }` (kitchen|lounge|garden|bedroom|office); store in Redis `active_zone`; broadcast `zone:state` (zone, userId, active, membersInZone). `zone:leave` — remove from Redis; broadcast `zone:left` to whole room.
  - **Watch** (`watch-handlers.js`): `watch:load`, `watch:play`, `watch:pause`, `watch:seek`, `watch:sync` — persist state in Redis; broadcast to room for YouTube-together (lounge).
  - **Focus** (`focus-handlers.js`): `focus:start` (duration in seconds), `focus:pause`, `focus:resume`; server-side interval ticks down; Redis + broadcast `focus:tick`; on complete, `focus:complete` and optional DB insert for sessions.
  - **WebRTC** (`webrtc-handlers.js`): Signaling for peer-to-peer video/audio (garden / proximity video).
  - **Chat** (`chat-handlers.js`): Room-scoped chat messages; broadcast to room.

---

## 3. Frontend — Application Shell

### 3.1 Routing & Auth

- **React Router**: `/` (Layout) → index `Home`; `/login`, `/register`; `/home` (protected) → `Apartment`.
- **Protected route**: Reads `user` from Zustand `useAuthStore`; if no user, redirect to `/login`.
- **Auth store** (`store/authStore.js`): Zustand with persist; `user`, `token`, `setAuth(user, token)`, `logout()`. Key name `togetheros-auth`.

### 3.2 API Client

- **`api/client.js`**: Base URL `/api` (relative; assumes same origin or proxy). Reads token from persisted auth store; sends `Authorization: Bearer <token>`; `api.get/post/patch`; helpers: `authMe`, `login`, `register`, `getMyCouple`, `createCouple`, `joinCouple`, `getMyRoom`, etc. On 401, calls `logout()`.

### 3.3 Apartment Page (Main App)

- **Data**: `couple`, `room`, `spaceCode`; loading/error; create/join couple flows; `getMyRoom()` and room’s `layout_json` for game.
- **Socket**: `io(SOCKET_URL, { path: '/socket.io', auth: { token }, transports: ['websocket','polling'] })`. `SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:4001'`.
- **Socket listeners**: `zone:state` → set `activeZone` if zone in `ZONE_MODE_MAP` (lounge → watch, office → focus, garden → video); `zone:left` → clear `activeZone`. On unmount: `room:leave`, disconnect.
- **Character**: From `localStorage` key `togetheros-character`; else `CharacterSelect` shown; then main view.
- **Layout**: Top bar + bottom HUD (`GameHUD`); middle area = `<Game roomId={room.id} layoutJson={room.layout_json} socket={socket} character={character} />`. Overlays when `activeZone === 'lounge'|'office'|'garden'`: `WatchMode`, `FocusMode`, `ProximityVideo` (lazy). Panels: `ChatPanel`, `EmojiReactions`, `ScreenShare`, `SettingsPanel` (toggles from HUD).

---

## 4. Frontend — Phaser Game (Virtual Space)

### 4.1 Bootstrap

- **`Game.jsx`**: Creates `Phaser.Game` with `parent: 'phaser-container'`, scale FIT, 1216×768; single scene `RoomScene`. In `postBoot`: builds `sceneData` (layout, socket, myUserId, myUserName, character), starts `RoomScene` with that data; if `socket`, emits `room:join` with roomId; fallback timer to start scene. Cleanup on unmount: `game.destroy(true)`.

### 4.2 RoomScene (Phaser Scene)

- **Init**: Receives `sceneData` (layout, socket, myUserId, character, etc.).
- **Create**: Builds blocked map (furniture + walls from `RoomCollisionManager` + `WALL_SEGMENTS`); draws background, floor from `FLOOR_MAP`/`COLORS`, furniture from `FURNITURE` (rugs then objects), walls (door state from `RoomCollisionManager`); spawns player with `findSpawnTile()`; creates `InteractionManager`, `MovementController`; keyboard key X for interact.
- **Update**: Player tile `(gx, gy)`; **zone detection** — `getZoneAt(gx, gy)` from `ROOM_CONFIG.zones` (rectangles); if zone changed, `socket.emit('zone:leave')` then `socket.emit('zone:enter', { zone })`; then interaction manager update; movement controller update; `setPlayerDepth(myAvatar)` (depth = y).
- **Interaction**: `InteractionManager.update(gx, gy)` — if in zone of object (door, chair, bed), show hint; on X: doors toggle collision and redraw walls; sit/sleep: state machine + tween to snap position; when sitting/sleeping, show “Press X to stand up”, on X call `enterIdle()`.
- **Walls/doors**: `rebuildWallCollision()` updates blocked map and redraws wall graphics when door state changes.

### 4.3 Game Modules (Frontend)

- **`config.js`**: `TILE_SIZE`, `MAP_WIDTH`, `MAP_HEIGHT`; `FLOOR_MAP` (2D tile types); `FURNITURE` (type, x, y, w, h); `PASSABLE_FURNITURE`; `COLORS`; `ROOM_CONFIG.zones` (id, x, y, width, height, label, color).
- **`RoomCollisionManager`**: `WALL_SEGMENTS` (vertical/horizontal with optional door ranges); `doorStates` Map; `isDoorOpen`, `toggleDoor`; `buildWallSets`, `getWallBlockedTiles`, `getAllWallTileCoords`.
- **`ObjectRegistry`** (from config + walls): List of objects with `id`, `interactionType` (sit, sleep, door), `interactionZone` (Set of "gx,gy"), `snapPosition`, `doorData` for doors, `doorTiles` for “don’t close if player on door”.
- **`PlayerStateMachine`**: States: idle, walking, sitting, sleeping, interacting, locked; `canWalk()` true only for idle/walking; `enterIdle`, `enterSitting`, `enterSleeping`, etc.
- **`InteractionManager`**: Uses ObjectRegistry; `getObjectAt(gx, gy)`; shows floating hint; on X: doors → toggle + rebuild; sit/sleep → state + position; when interacting, “Press X to stand up” and on X → `enterIdle()`.
- **`MovementController`**: Cursor keys; velocity-based; diagonal normalized (no speed boost); `canWalk()` from state machine; `canMoveTo(gx, gy)` from scene (blocked map + bounds); clamp to map; `onDirectionChange(direction, isWalking)` for avatar sprite.
- **`DepthManager`**: `setPlayerDepth(player)` (depth = player.y); helpers for object/container depth by y; `FOREGROUND_LAYER_DEPTH` for layers above player.
- **`Door.js`**: Door class (id, seg, axis, roomCollisionManager, onColliderChange); `isOpen`, `interactionZone`, `doorTiles`, `canClose(gx, gy)`, `open()`, `close()`, `toggle(gx, gy)`; `buildDoors()` factory.
- **`characters.js`**: Pixel-art character drawing (male/female, directions, sit, sleeping); `drawPixelCharacter(scene, x, y, palette, direction, gender, walkFrame, emote)`; exports `AVATAR_WIDTH`, `AVATAR_PIXEL_SIZE`.

---

## 5. Zone → Feature Mapping

| Zone (id) | Frontend overlay        | Backend socket events              | Purpose                    |
|-----------|-------------------------|------------------------------------|----------------------------|
| lounge    | WatchMode (YouTube)     | watch:load, watch:play/pause/seek  | Shared watch               |
| office    | FocusMode               | focus:start, focus:pause, focus:tick| Shared Pomodoro timer      |
| garden    | ProximityVideo          | WebRTC signaling                   | Proximity video call       |
| kitchen   | —                       | zone:state only                    | No overlay                 |
| bedroom   | —                       | zone:state only                    | No overlay                 |

Zone detection: Phaser `RoomScene` every frame checks player tile against `ROOM_CONFIG.zones`; on change emits `zone:enter` / `zone:leave`. Backend broadcasts `zone:state` / `zone:left`; frontend sets `activeZone` and mounts the corresponding overlay.

---

## 6. Data Flow (Concise)

- **Auth**: Login/register → JWT stored in Zustand (persist) → API `Authorization: Bearer`; socket `auth: { token }`; backend verifies JWT and attaches `socket.user`.
- **Room**: User has couple; couple has room; `getMyRoom()` returns room + `layout_json`; Game receives `roomId`, `layoutJson`, `socket`, `character`; on boot, `room:join` → backend returns positions from Redis; scene starts with spawn or restored positions.
- **Movement**: Each frame or on move, frontend can emit `move` with `{ x, y, direction, emote }`; backend writes Redis and broadcasts `avatar:move` (other clients would render other avatars; single-player flow still uses same pipeline).
- **Zones**: Scene `getZoneAt(gx, gy)` → emit `zone:enter` / `zone:leave` → backend Redis + `zone:state` / `zone:left` → Apartment `setActiveZone` → conditional render of WatchMode / FocusMode / ProximityVideo.

---

## 7. Infrastructure

- **Run**: From repo root, `npm run dev` runs backend and frontend concurrently. Backend: `node --watch src/server.js`. Frontend: Vite (e.g. 5173).
- **Env**: Backend: `PORT`, `DATABASE_URL`, `REDIS_URL`, `FRONTEND_URL`, `SESSION_SECRET`, `JWT_SECRET`. Frontend: `VITE_API_URL` (backend URL; default `http://localhost:4001`).
- **Docker**: `docker-compose` defines `postgres` (5432) and `redis` (6379). Used for local DB and cache.

---

## 8. File Map (Key Paths)

**Backend**  
`server.js`, `app.js`, `socket.js` — entry, HTTP, Socket.IO.  
`db/client.js`, `db/redis.js` — PostgreSQL, Redis.  
`modules/auth/` — routes, passport, jwt, couple-routes, socket-auth, service.  
`modules/room/` — routes, session-routes, service.  
`modules/socket/` — room-handlers, movement-handlers, zone-handlers, watch-handlers, focus-handlers, webrtc-handlers, chat-handlers.

**Frontend**  
`App.jsx`, `main.jsx` — router, auth.  
`store/authStore.js` — Zustand auth.  
`api/client.js` — REST + token.  
`pages/Home.jsx`, `Login.jsx`, `Register.jsx`, `Apartment.jsx` — flows.  
`game/Game.jsx` — Phaser bootstrap.  
`game/scenes/RoomScene.js` — map, player, zones, interaction, movement.  
`game/config.js`, `RoomCollisionManager.js`, `ObjectRegistry.js`, `PlayerStateMachine.js`, `InteractionManager.js`, `MovementController.js`, `DepthManager.js`, `Door.js`, `characters.js`.  
`components/GameHUD.jsx`, `WatchMode.jsx`, `FocusMode.jsx`, `ProximityVideo.jsx`, `ChatPanel.jsx`, `EmojiReactions.jsx`, `ScreenShare.jsx`, `SettingsPanel.jsx`, `CharacterSelect.jsx`.

Use this document to verify feature set and design (e.g. with ChatGPT) against the actual implementation.
