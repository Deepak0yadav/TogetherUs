# TogetherUs (TogetherOS)

A persistent 2D virtual home for couples. Explore a shared pixel apartment, meet in feature zones, and use real-time collaborative tools like watch parties, study rooms, chat, music, whiteboard, and calls.

## Current Status

- Monorepo with npm workspaces (`backend`, `frontend`)
- Active local development stack: Node.js + Express + Socket.IO + PostgreSQL + Redis + React + Phaser
- Production domain support and permissive CORS for `togetherus.in` + Vercel previews

## What Is In The App Now

### Core world and multiplayer

- Persistent couple room + invite code onboarding
- Phaser-based 2D apartment with collisions, interactions, and object depth handling
- Real-time movement, presence, and zone state over Socket.IO
- Redis-backed ephemeral multiplayer state (positions, zones, watch state, focus state)

### Zone and overlay features

- Watch mode (synchronized YouTube playback controls)
- Study mode (focus timer, whiteboard, AI panel, shared PDF flow)
- Garden call / proximity call modes (WebRTC-based)
- Optimized screen sharing with adaptive quality controls

### Communication and collaboration

- Room chat over sockets + persisted chat history in PostgreSQL
- Media uploads and rich chat payload support
- Giphy search integration endpoints
- Music search endpoint (YouTube result proxy)
- Watch Together socket module (room roles, controller permissions, WebRTC signaling helpers)

### Auth and platform

- Email/password auth with JWT
- Google sign-in support via Firebase token verification
- Session middleware + Passport integration

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React (Vite), Phaser 3, Zustand, TailwindCSS, Socket.IO client |
| Backend | Node.js (ESM), Express, Socket.IO, Passport |
| Data | PostgreSQL (persistent), Redis (realtime/cache + socket adapter) |
| Realtime media | WebRTC (calls + screen sharing) |
| Infra | Docker Compose (Postgres + Redis), Vercel-ready frontend config |

## Quick Start (Local)

### 1. Prerequisites

- Node.js 20.x
- npm 9+
- Docker Desktop running (Postgres + Redis are containerized)

### 2. Install dependencies

From repository root:

```bash
npm install
```

### 3. Start infrastructure

From repository root:

```bash
npm run docker:up
```

### 4. Configure backend env

Create backend env from template:

```bash
cd backend
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### 5. Run DB migrations

```bash
cd backend
npm run db:migrate
```

### 6. Start app

From repository root:

```bash
npm run dev
```

Default local URLs:

- Frontend: http://localhost:5173
- Backend API/Socket origin: http://localhost:4001

## Scripts

### Root

- `npm run dev` - run backend and frontend concurrently
- `npm run dev:backend` - run backend workspace only
- `npm run dev:frontend` - run frontend workspace only
- `npm run docker:up` - start Postgres + Redis containers
- `npm run docker:down` - stop containers

### Backend

- `npm run dev` - start backend with watch mode
- `npm run start` - start backend normally
- `npm run db:migrate` - apply schema/migrations

### Frontend

- `npm run dev` - start Vite dev server
- `npm run build` - build production bundle
- `npm run preview` - preview production build

## Environment Variables

Use `backend/.env.example` as the source of truth.

### Backend (core)

| Variable | Required | Description |
|---|---|---|
| `PORT` | Yes (for local) | Backend port (`4001` expected in current dev setup) |
| `FRONTEND_URL` | Yes | Primary allowed frontend origin |
| `FRONTEND_URLS` | Optional | Comma-separated additional origins |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `REDIS_URL` | Yes | Redis connection string |
| `SESSION_SECRET` | Yes | Session secret |
| `JWT_SECRET` | Yes | JWT signing secret |

### Backend (optional integrations)

- Firebase Admin: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
- AI providers: `GEMINI_API_KEY` or `OPENROUTER_API_KEY` or `OPENAI_API_KEY`
- Chat/PDF uploads: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- Giphy search: `GIPHY_API_KEY`

### Frontend (optional)

- API override: `VITE_API_URL`
- Firebase client config:
	- `VITE_FIREBASE_API_KEY`
	- `VITE_FIREBASE_AUTH_DOMAIN`
	- `VITE_FIREBASE_PROJECT_ID`
	- `VITE_FIREBASE_STORAGE_BUCKET`
	- `VITE_FIREBASE_MESSAGING_SENDER_ID`
	- `VITE_FIREBASE_APP_ID`

## Architecture Snapshot

- HTTP routes in backend:
	- `/api/auth`
	- `/api/couples`
	- `/api/rooms`
	- `/api/music`
	- `/api/chat`
	- `/api/upload-pdf`
	- `/api/health`
- Socket handlers cover room, movement, zones, watch, focus, WebRTC, chat, whiteboard, AI, music, feature sync, arcade, and watch-together.
- PostgreSQL stores users/couples/rooms/sessions/chat history.
- Redis stores live room state and is also used for cross-instance Socket.IO adapter.

## Project Layout

```text
Together/
	backend/
		src/
			app.js
			server.js
			socket.js
			db/
			modules/
				auth/
				room/
				chat/
				music/
				pdf/
				socket/
				watch-together/
	frontend/
		src/
			App.jsx
			pages/Apartment.jsx
			game/
			components/
			api/
			store/
	docker-compose.yml
	ARCHITECTURE.md
```

## Related Docs

- Full architecture: `ARCHITECTURE.md`
- Screen sharing optimization notes: `SCREEN_SHARING_ENHANCEMENT.md`
- Watch Together quick start: `WATCH_TOGETHER_QUICKSTART.md`
- Watch Together implementation manifest: `WATCH_TOGETHER_IMPLEMENTATION_MANIFEST.md`

## Troubleshooting

| Issue | Likely Cause | Fix |
|---|---|---|
| `ECONNREFUSED 127.0.0.1:5432` | Postgres not running | Start Docker Desktop, then `npm run docker:up` |
| Vite proxy warnings for backend at `:4001` | Backend not running/crashed | Start backend from root with `npm run dev`, check backend logs |
| Socket connection blocked by CORS | Origin not allowed | Add frontend URL to `FRONTEND_URL` or `FRONTEND_URLS` |
| AI panel unavailable | Missing AI provider key | Set `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, or `OPENAI_API_KEY` |
| PDF/chat media upload errors | Missing Cloudinary env vars | Set all `CLOUDINARY_*` variables on backend |

## License

MIT
