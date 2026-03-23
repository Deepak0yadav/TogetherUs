<p align="center">
  <img src="https://img.shields.io/badge/React-18.2-61DAFB?style=for-the-badge&logo=react&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-Express-339933?style=for-the-badge&logo=node.js&logoColor=white" />
  <img src="https://img.shields.io/badge/Phaser-3.70-blue?style=for-the-badge&logo=data:image/png;base64,iVBORw0KGgo=&logoColor=white" />
  <img src="https://img.shields.io/badge/Socket.io-4.7-010101?style=for-the-badge&logo=socket.io&logoColor=white" />
  <img src="https://img.shields.io/badge/WebRTC-Peer--to--Peer-333333?style=for-the-badge&logo=webrtc&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?style=for-the-badge&logo=redis&logoColor=white" />
</p>

<h1 align="center">TogetherUs</h1>
<h3 align="center">A Persistent Virtual Apartment for Long-Distance Couples</h3>

<p align="center">
  Share a pixel-art 2D apartment, move in real time, watch YouTube together, run focus timers, video-call from the garden, chat, share screens, and more — all in a cozy virtual space built for two.
</p>

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
  - [High-Level System Diagram](#high-level-system-diagram)
  - [Real-Time Communication Flow](#real-time-communication-flow)
  - [Authentication Flow](#authentication-flow)
  - [Zone Detection & Feature Activation](#zone-detection--feature-activation)
  - [WebRTC Video Call Flow](#webrtc-video-call-flow)
- [Features](#features)
  - [Zone-Based Features](#zone-based-features)
  - [Communication & Collaboration](#communication--collaboration)
  - [Game Engine & Virtual Space](#game-engine--virtual-space)
  - [Authentication & Couple System](#authentication--couple-system)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Variables](#environment-variables)
  - [Running the App](#running-the-app)
- [API Reference](#api-reference)
  - [REST Endpoints](#rest-endpoints)
  - [Socket.io Events](#socketio-events)
- [Database Schema](#database-schema)
- [Redis State Management](#redis-state-management)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Overview

**TogetherUs** is a persistent virtual home designed for long-distance couples. Think of it as a private Gather Town — a shared pixel-art apartment where two people can move around in real time and interact with different zones that unlock collaborative features.

Walk to the **lounge** to watch YouTube together with synced playback. Sit at the **office desk** to start a shared Pomodoro timer. Step into the **garden** and a peer-to-peer video call starts automatically. Chat, share your screen, draw on a whiteboard, or just hang out in your virtual space.

### Key Highlights

- **Zone-triggered features** — Walk into a room zone and the feature activates when both partners are present
- **Pixel-art game engine** — Full Phaser 3 game with tile-based movement, collision detection, furniture interaction, and depth sorting
- **Real-time everything** — Movement, chat, video, timers, and watch state all sync in real time via WebSocket
- **Server-authoritative timers** — Focus timer runs on the backend to prevent client-side manipulation
- **Peer-to-peer media** — Video calls and screen sharing use WebRTC for direct connections
- **Persistent rooms** — Room layouts stored as JSONB in PostgreSQL; session history tracked

---

## Architecture

### High-Level System Diagram

```
┌──────────────────────────────────────────────────────────────────────┐
│                     FRONTEND (React + Vite)                          │
│                                                                      │
│  ┌──────────────┐  ┌───────────────┐  ┌───────────────────────────┐ │
│  │  Auth Pages  │  │  Apartment    │  │  Phaser 3 Game Engine     │ │
│  │  Login       │  │  Socket.io    │  │  ┌─────────────────────┐  │ │
│  │  Register    │  │  Zone state   │  │  │ RoomScene           │  │ │
│  │  Home        │  │  Feature HUD  │  │  │ • Tile-based map    │  │ │
│  └──────┬───────┘  └──────┬────────┘  │  │ • Avatar movement   │  │ │
│         │                 │           │  │ • Zone detection     │  │ │
│         │  Zustand Store  │           │  │ • Furniture interact │  │ │
│         │  (Auth State)   │           │  │ • Collision system   │  │ │
│         │                 │           │  └─────────┬───────────┘  │ │
│         └─────────────────┼───────────────────────┼──────────────┘ │
│                           │                       │                  │
│              REST API     │    Socket.IO + WebRTC  │                  │
└───────────────────────────┼───────────────────────┼──────────────────┘
                            │                       │
                            ▼                       ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    BACKEND (Node.js + Express)                        │
│                                                                      │
│  ┌─────────────────────┐    ┌──────────────────────────────────────┐ │
│  │ HTTP Routes         │    │ Socket.io Handlers                   │ │
│  │ /api/auth           │    │ room • movement • zone • watch       │ │
│  │ /api/couples        │    │ focus • webrtc • chat • screen-share │ │
│  │ /api/rooms          │    │ ai-chat • music • whiteboard         │ │
│  │ /api/health         │    │                                      │ │
│  └─────────┬───────────┘    └──────────────┬─────────────────────┘  │
│            │                               │                         │
│            ▼                               ▼                         │
│  ┌───────────────────┐          ┌───────────────────┐               │
│  │ JWT + Firebase     │          │ Socket Auth       │               │
│  │ Authentication     │          │ (JWT middleware)   │               │
│  └───────────────────┘          └───────────────────┘               │
└────────────────────────────┬─────────────────────────────────────────┘
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
┌──────────────────────┐      ┌──────────────────────┐
│  PostgreSQL 16       │      │  Redis 7             │
│  (Persistent Data)   │      │  (Live State Cache)  │
│                      │      │                      │
│  • users             │      │  • positions (Hash)  │
│  • couples           │      │  • active zones      │
│  • couple_members    │      │  • watch state       │
│  • rooms (JSONB)     │      │  • focus timer       │
│  • sessions          │      │  • music state       │
└──────────────────────┘      └──────────────────────┘
```

### Real-Time Communication Flow

```
┌─────────┐                    ┌─────────┐                    ┌─────────┐
│ User A  │                    │ Backend │                    │ User B  │
│(Browser)│                    │(Server) │                    │(Browser)│
└────┬────┘                    └────┬────┘                    └────┬────┘
     │                              │                              │
     │  1. socket.connect()         │                              │
     │  auth: { token: JWT }        │                              │
     │─────────────────────────────>│                              │
     │                              │  verify JWT, attach user     │
     │                              │                              │
     │  2. room:join { roomId }     │                              │
     │─────────────────────────────>│                              │
     │                              │  join socket room            │
     │                              │  load positions from Redis   │
     │  3. positions snapshot       │                              │
     │<─────────────────────────────│                              │
     │                              │                              │
     │  4. move { x, y, dir }      │                              │
     │─────────────────────────────>│                              │
     │                              │  store in Redis              │
     │                              │  broadcast to room           │
     │                              │  5. avatar:move              │
     │                              │─────────────────────────────>│
     │                              │                              │
     │  6. zone:enter { zone }     │                              │
     │─────────────────────────────>│                              │
     │                              │  store in Redis              │
     │                              │  check if 2+ users in zone   │
     │                              │                              │
     │                              │         zone:enter { zone }  │
     │                              │<─────────────────────────────│
     │                              │                              │
     │                              │  both in zone → activate!    │
     │  7. zone:state { active }   │  zone:state { active }       │
     │<─────────────────────────────│─────────────────────────────>│
     │                              │                              │
     │  Feature overlay opens       │       Feature overlay opens  │
     │                              │                              │
```

### Authentication Flow

```
┌──────────────────────────────────────────────────────────────────┐
│                    Authentication Flows                            │
└──────────────────────────────────────────────────────────────────┘

  EMAIL / PASSWORD                        GOOGLE (Firebase)
  ════════════════                        ═════════════════

  ┌─────────┐  POST /api/auth/register    ┌─────────┐
  │ Client  │  { email, password, name }  │ Client  │
  │         │────────────────────────────>│         │──── Firebase popup ────┐
  │         │                             │         │                       │
  │         │                             │         │<── idToken ───────────┘
  │         │                             │         │                   (Google)
  │         │                             │         │
  └────┬────┘                             └────┬────┘
       │                                       │
       │  POST /api/auth/login                 │  POST /api/auth/firebase/google
       │  { email, password }                  │  { idToken }
       ▼                                       ▼
  ┌──────────────────────────────────────────────────────────────┐
  │                        BACKEND                                │
  │                                                               │
  │  Email flow:                    Firebase flow:                │
  │  • Find user by email           • Verify idToken via          │
  │  • bcrypt.compare(password)       Firebase Admin SDK          │
  │  • Generate JWT                 • Find/create user by         │
  │                                   google_id or email          │
  │                                 • Generate JWT                │
  └──────────────────────────────────┬───────────────────────────┘
                                     │
                                     ▼
                            { token, user }
                                     │
                                     ▼
                    ┌────────────────────────────────┐
                    │  Zustand Store (localStorage)   │
                    │  • user object                  │
                    │  • JWT token                    │
                    │                                 │
                    │  Used for:                      │
                    │  • API: Authorization header    │
                    │  • Socket: auth handshake       │
                    └────────────────────────────────┘
```

### Zone Detection & Feature Activation

```
┌─────────────────────────────────────────────────────────────────────┐
│                    APARTMENT MAP (Phaser RoomScene)                   │
│                                                                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐           │
│  │ KITCHEN  │  │ LOUNGE   │  │ BEDROOM  │  │ OFFICE   │           │
│  │          │  │  (couch) │  │   (bed)  │  │  (desk)  │           │
│  │ (future) │  │          │  │          │  │          │           │
│  │          │  │   Watch  │  │          │  │  Focus   │           │
│  │          │  │   Mode   │  │          │  │   Mode   │           │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘           │
│                                                                      │
│                    ┌──────────────────┐                              │
│                    │     GARDEN       │                              │
│                    │   (balcony)      │                              │
│                    │                  │                              │
│                    │  Video Chat      │                              │
│                    │   (WebRTC)       │                              │
│                    └──────────────────┘                              │
└─────────────────────────────────────────────────────────────────────┘

  Detection cycle (every frame):

  Player tile (gx, gy)
        │
        ▼
  getZoneAt(gx, gy)  ──── checks against ROOM_CONFIG.zones rectangles
        │
        ▼
  Zone changed?
   ├── No  → continue
   └── Yes → emit zone:leave (old) → emit zone:enter (new)
                                          │
                                          ▼
                                   Backend checks:
                                   2+ users in zone?
                                    ├── No  → wait
                                    └── Yes → emit zone:state { active: true }
                                                    │
                                                    ▼
                                              Frontend mounts
                                              feature overlay
```

### WebRTC Video Call Flow

```
┌──────────┐                  ┌──────────┐                  ┌──────────┐
│  User A  │                  │  Server  │                  │  User B  │
│ (Caller) │                  │ (Signal) │                  │ (Callee) │
└────┬─────┘                  └────┬─────┘                  └────┬─────┘
     │                             │                              │
     │  Both enter garden zone     │     Both enter garden zone   │
     │  getUserMedia() → stream    │     getUserMedia() → stream  │
     │                             │                              │
     │  RTCPeerConnection()        │                              │
     │  addTrack(video, audio)     │                              │
     │  createOffer()              │                              │
     │                             │                              │
     │  webrtc:offer { sdp }       │                              │
     │────────────────────────────>│                              │
     │                             │  webrtc:offer { sdp }        │
     │                             │─────────────────────────────>│
     │                             │                              │
     │                             │                  setRemoteDesc
     │                             │                  createAnswer()
     │                             │                              │
     │                             │  webrtc:answer { sdp }       │
     │                             │<─────────────────────────────│
     │  webrtc:answer { sdp }      │                              │
     │<────────────────────────────│                              │
     │                             │                              │
     │  webrtc:ice-candidate       │  webrtc:ice-candidate        │
     │<───────────────────────────>│<────────────────────────────>│
     │         (exchanged until connected)                        │
     │                             │                              │
     │═══════════════ P2P Media Stream Established ══════════════│
     │           (video + audio, direct connection)               │
     │                             │                              │
```

---

## Features

### Zone-Based Features

Each room zone in the apartment unlocks a specific collaborative feature when **both partners** are present in the same zone.

| Zone | Feature | Description |
|------|---------|-------------|
| **Lounge** (couch) | Watch Mode | Synced YouTube player — paste a link, play/pause/seek together in real time. Video state cached in Redis for instant sync on join. |
| **Office** (desk) | Focus Mode | Shared Pomodoro timer (15/25/45/60 min). Server-authoritative countdown prevents clock manipulation. Completed sessions saved to database. |
| **Garden** (balcony) | Video Chat | WebRTC peer-to-peer video call with camera/mic toggles. Auto-starts when both partners enter the zone. |
| **Kitchen** | *(Planned)* | Reserved for future shared task/challenge mode. |
| **Bedroom** | Zone Presence | Zone presence detection active. |

### Communication & Collaboration

| Feature | Description |
|---------|-------------|
| **Real-time Chat** | Room-scoped messaging with support for text, image attachments, video attachments, and file sharing. |
| **Emoji Reactions** | Floating emoji reactions visible to both users in the shared space. |
| **Screen Sharing** | WebRTC-based peer-to-peer screen capture with signaling relayed through Socket.io. |
| **Collaborative Whiteboard** | Shared drawing canvas for sketching and visual communication. |
| **AI Chat** | OpenAI-powered chat assistant (GPT-4o-mini) with streaming responses, scoped to the room context. |
| **Music Sync** | Synchronized music playback control — play, pause, and seek broadcast to both users. |

### Game Engine & Virtual Space

| Feature | Description |
|---------|-------------|
| **Pixel-Art Apartment** | Full 2D tilemap rendered by Phaser 3 with floor tiles, walls, furniture, and decorative elements. |
| **Avatar Movement** | Arrow keys / WASD with velocity-based movement, diagonal normalization, and collision detection. |
| **Character Customization** | Choose gender (male/female) and color palette. 4-directional sprites with walk animation. |
| **Furniture Interaction** | Sit on chairs, sleep in bed, open/close doors — powered by a state machine (idle / walking / sitting / sleeping). |
| **Collision System** | 2D blocked-tile map built from furniture, walls, and door segments. Doors toggle collision dynamically. |
| **Depth Sorting** | Painter's algorithm — objects and avatars sorted by Y coordinate for correct visual layering. |
| **Multiplayer Sync** | Partner's avatar moves in real time with lerped interpolation. Positions stored in Redis for instant restore on reconnect. |

### Authentication & Couple System

| Feature | Description |
|---------|-------------|
| **Email/Password Auth** | Register and login with bcrypt-hashed passwords and JWT tokens. |
| **Google OAuth** | One-click sign-in via Firebase popup. Backend verifies the Firebase ID token and links/creates the account. |
| **Couple System** | One partner creates a space (gets a 12-character invite code). The other joins with the code. Max 2 users per couple. |
| **Persistent Rooms** | Each couple gets exactly one room. Layout stored as JSONB in PostgreSQL. Session history (focus/watch) logged for analytics. |
| **Socket Authentication** | JWT verified on WebSocket handshake. User object attached to every socket connection. |

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | React 18.2 + Vite 5 | UI framework and build tool |
| **Game Engine** | Phaser 3.70 | 2D pixel-art apartment rendering, movement, collision |
| **State Management** | Zustand 4.4 | Client-side auth state with localStorage persistence |
| **Styling** | TailwindCSS 3.4 | Utility-first CSS framework |
| **Animations** | Framer Motion 12 | UI transition and animation library |
| **Backend** | Node.js + Express 4.18 | HTTP API server |
| **Real-time** | Socket.io 4.7 | WebSocket communication (movement, zones, features) |
| **Video/Audio** | WebRTC (simple-peer) | Peer-to-peer video calls and screen sharing |
| **Database** | PostgreSQL 16 | Users, couples, rooms, session history |
| **Cache** | Redis 7 (ioredis) | Live positions, zone state, watch/focus state |
| **Auth** | JWT + Firebase Admin | Token-based auth with optional Google OAuth |
| **AI** | OpenAI API | Room-scoped AI chat assistant |
| **Infrastructure** | Docker Compose | Local PostgreSQL + Redis containers |
| **Monorepo** | npm Workspaces | Unified dependency management |

---

## Project Structure

```
TogetherUs/
├── backend/
│   └── src/
│       ├── server.js                        # Entry: env, DB connect, HTTP listen
│       ├── app.js                           # Express app, routes, middleware
│       ├── socket.js                        # Socket.io init + handler registration
│       ├── db/
│       │   ├── client.js                    # PostgreSQL connection pool
│       │   ├── redis.js                     # Redis client + key helpers
│       │   ├── schema.sql                   # Database schema (DDL)
│       │   └── migrate.js                   # Migration runner
│       └── modules/
│           ├── auth/
│           │   ├── routes.js                # /api/auth — register, login, Firebase
│           │   ├── service.js               # User CRUD + password hashing
│           │   ├── jwt.js                   # JWT token creation
│           │   ├── socket-auth.js           # Socket.io JWT middleware
│           │   ├── passport.js              # Passport Google OAuth strategy
│           │   └── firebase-admin.js        # Firebase token verification
│           ├── room/
│           │   ├── routes.js                # /api/rooms — CRUD + layout
│           │   ├── service.js               # Room + couple DB queries
│           │   └── session-routes.js        # Focus/watch session history
│           ├── socket/
│           │   ├── room-handlers.js         # room:join / room:leave
│           │   ├── movement-handlers.js     # Avatar position broadcast
│           │   ├── zone-handlers.js         # Zone enter/leave detection
│           │   ├── watch-handlers.js        # YouTube sync events
│           │   ├── focus-handlers.js        # Pomodoro timer (server-side)
│           │   ├── webrtc-handlers.js       # WebRTC signaling relay
│           │   ├── chat-handlers.js         # Chat messages + reactions
│           │   ├── ai-handlers.js           # OpenAI streaming chat
│           │   ├── music-handlers.js        # Music playback sync
│           │   └── whiteboard-handlers.js   # Collaborative whiteboard
│           ├── watch-together/              # Advanced watch module
│           │   ├── handlers.js              # Socket event handlers
│           │   ├── room-manager.js          # Room state management
│           │   ├── events.js                # Event constants
│           │   └── constants.js             # Control actions
│           └── music/
│               └── routes.js                # Music REST endpoints
│
├── frontend/
│   └── src/
│       ├── App.jsx                          # React Router setup
│       ├── main.jsx                         # Entry point
│       ├── api/
│       │   ├── client.js                    # REST helpers + JWT auth
│       │   └── watchTogether.js             # Watch Together API
│       ├── store/
│       │   └── authStore.js                 # Zustand auth (persistent)
│       ├── pages/
│       │   ├── Home.jsx                     # Landing page
│       │   ├── Login.jsx                    # Login form
│       │   ├── Register.jsx                 # Registration form
│       │   └── Apartment.jsx                # Main app (socket, zones, HUD)
│       ├── components/
│       │   ├── GameHUD.jsx                  # Top bar + bottom toolbar
│       │   ├── WatchMode.jsx                # YouTube player (lounge)
│       │   ├── FocusMode.jsx                # Pomodoro timer (office)
│       │   ├── ProximityVideo.jsx           # WebRTC video (garden)
│       │   ├── ChatPanel.jsx                # Chat interface
│       │   ├── ScreenShare.jsx              # Screen sharing
│       │   ├── Whiteboard.jsx               # Collaborative drawing
│       │   ├── AIChatPanel.jsx              # AI chat (OpenAI)
│       │   ├── MusicPlayer.jsx              # Music playback
│       │   ├── EmojiReactions.jsx           # Floating emoji reactions
│       │   ├── SettingsPanel.jsx            # Settings UI
│       │   ├── CharacterSelect.jsx          # Avatar customization
│       │   ├── Layout.jsx                   # Page layout wrapper
│       │   ├── PixelScene.jsx               # Pixel art decoration
│       │   ├── FloatingHearts.jsx           # Heart animation
│       │   └── SkyDescentScroll.jsx         # Parallax animation
│       ├── game/
│       │   ├── Game.jsx                     # Phaser bootstrap & lifecycle
│       │   ├── config.js                    # Tile map, zones, furniture, colors
│       │   ├── characters.js                # Pixel character sprite rendering
│       │   ├── RoomCollisionManager.js      # Wall + door collision logic
│       │   ├── ObjectRegistry.js            # Furniture interaction registry
│       │   ├── PlayerStateMachine.js        # Avatar state machine
│       │   ├── InteractionManager.js        # Player-furniture interaction
│       │   ├── MovementController.js        # Keyboard input + movement
│       │   ├── DepthManager.js              # Y-sort depth rendering
│       │   ├── Door.js                      # Door open/close state
│       │   ├── FloorTilemap.js              # Floor tile rendering
│       │   ├── TilemapLayers.js             # Tilemap layer composition
│       │   ├── tiledMapData.js              # TMX map data
│       │   └── scenes/
│       │       └── RoomScene.js             # Main game scene
│       ├── hooks/
│       │   └── useSocket.js                 # Socket.io connection hook
│       ├── lib/
│       │   ├── firebase.js                  # Firebase Web SDK config
│       │   └── spotify.js                   # Spotify integration (stub)
│       └── utils/                           # Utility functions
│
├── docker-compose.yml                       # PostgreSQL + Redis containers
├── package.json                             # Root monorepo (npm workspaces)
├── ARCHITECTURE.md                          # Detailed architecture reference
└── .gitignore
```

---

## Getting Started

### Prerequisites

- **Node.js** 18+ and **npm** 9+
- **Docker Desktop** — [Download here](https://www.docker.com/products/docker-desktop/)
- *(Optional)* Firebase project for Google OAuth
- *(Optional)* OpenAI API key for AI chat

### Installation

**1. Clone the repository**

```bash
git clone https://github.com/your-username/TogetherUs.git
cd TogetherUs
```

**2. Start Docker containers (PostgreSQL + Redis)**

Make sure Docker Desktop is running, then:

```bash
docker-compose up -d
```

Verify containers are running:

```bash
docker ps
# Should show postgres (port 55432) and redis (port 6379)
```

**3. Install dependencies**

```bash
npm install
```

**4. Set up the backend**

```bash
cd backend
cp .env.example .env        # Pre-configured for docker-compose
npm run db:migrate           # Create database tables
cd ..
```

**5. Set up the frontend** *(optional — for Firebase Google Auth)*

```bash
cd frontend
cp .env.example .env         # Add your Firebase config
cd ..
```

### Environment Variables

#### Backend (`backend/.env`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `4000` | Backend server port |
| `DATABASE_URL` | Yes | `postgresql://togetheros:togetheros@localhost:55432/togetheros` | PostgreSQL connection string |
| `REDIS_URL` | Yes | `redis://localhost:6379` | Redis connection string |
| `JWT_SECRET` | No | `togetheros-secret` | JWT signing secret |
| `FRONTEND_URL` | No | `http://localhost:5173` | CORS allowed origin |
| `SESSION_SECRET` | No | Auto-generated | Express session secret |
| `FIREBASE_PROJECT_ID` | No | — | Firebase project ID (for Google Auth) |
| `FIREBASE_CLIENT_EMAIL` | No | — | Firebase service account email |
| `FIREBASE_PRIVATE_KEY` | No | — | Firebase service account private key |
| `OPENAI_API_KEY` | No | — | OpenAI API key (for AI chat) |

#### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_API_URL` | No | `http://localhost:4001` | Backend URL |
| `VITE_FIREBASE_API_KEY` | No | — | Firebase Web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | No | — | Firebase auth domain |
| `VITE_FIREBASE_PROJECT_ID` | No | — | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | No | — | Firebase storage bucket |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | No | — | Firebase messaging sender ID |
| `VITE_FIREBASE_APP_ID` | No | — | Firebase app ID |

### Running the App

From the **project root**:

```bash
npm run dev
```

This starts both servers concurrently:
- **Backend**: http://localhost:4001
- **Frontend**: http://localhost:5173

#### Testing with a Partner

1. Open http://localhost:5173 and **register** an account
2. **Create a space** — you'll receive a 12-character invite code
3. Open a second browser (or incognito window)
4. **Register** a second account and **join** using the invite code
5. Both users can now move around the apartment and use zone features

---

## API Reference

### REST Endpoints

#### Authentication (`/api/auth`)

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| `POST` | `/register` | `{ email, password, name }` | Create account, returns JWT |
| `POST` | `/login` | `{ email, password }` | Authenticate, returns JWT |
| `GET` | `/me` | — | Get current user (requires token) |
| `POST` | `/logout` | — | Clear session |
| `GET` | `/google` | — | Google OAuth redirect |
| `GET` | `/google/callback` | — | Google OAuth callback |
| `POST` | `/firebase/google` | `{ idToken }` | Firebase Google login |

#### Couples (`/api/couples`)

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| `POST` | `/create` | — | Create couple, returns invite code |
| `POST` | `/join` | `{ inviteCode }` | Join couple by invite code |
| `GET` | `/my` | — | Get current couple + room info |

#### Rooms (`/api/rooms`)

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| `GET` | `/my` | — | Get room for current couple |
| `GET` | `/:roomId` | — | Get specific room |
| `PATCH` | `/:roomId/layout` | `{ layout_json }` | Update room layout |
| `POST` | `/:roomId/sessions` | `{ type, duration, metadata }` | Create session record |
| `GET` | `/:roomId/sessions` | `?limit=20&offset=0` | Get session history |

#### Health

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Returns `{ status: 'ok' }` |

### Socket.io Events

#### Room Management

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `room:join` | Client → Server | `{ roomId }` | Join room, returns current positions |
| `room:leave` | Client → Server | — | Leave room, triggers cleanup |
| `avatar:move` | Server → Room | `{ userId, x, y, direction, emote }` | Broadcast avatar movement |
| `avatar:left` | Server → Room | `{ userId }` | User disconnected |

#### Zone Detection

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `zone:enter` | Client → Server | `{ zone }` | Enter a zone |
| `zone:leave` | Client → Server | `{ zone }` | Leave a zone |
| `zone:state` | Server → Room | `{ zone, active, membersInZone }` | Zone activation (2+ users) |
| `zone:left` | Server → Room | `{ zone, userId }` | User left zone |

#### Watch Mode (YouTube)

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `watch:load` | Client → Server | `{ url }` | Load a YouTube video |
| `watch:play` | Client → Server | `{ time }` | Play at current time |
| `watch:pause` | Client → Server | `{ time }` | Pause at current time |
| `watch:seek` | Client → Server | `{ time }` | Seek to time |
| `watch:sync` | Client → Server | — | Request current state |
| `watch:end` | Client → Server | — | End video session |

#### Focus Mode (Pomodoro)

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `focus:start` | Client → Server | `{ duration }` | Start timer (seconds) |
| `focus:pause` | Client → Server | — | Pause timer |
| `focus:resume` | Client → Server | — | Resume timer |
| `focus:cancel` | Client → Server | — | Cancel timer |
| `focus:sync` | Client → Server | — | Get current state |
| `focus:tick` | Server → Room | `{ remaining, total, running }` | Tick every second |
| `focus:complete` | Server → Room | `{ duration }` | Timer completed |

#### WebRTC Signaling

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `webrtc:offer` | Client → Room | `{ sdp }` | Send SDP offer |
| `webrtc:answer` | Client → Room | `{ sdp }` | Send SDP answer |
| `webrtc:ice-candidate` | Client → Room | `{ candidate }` | Send ICE candidate |
| `webrtc:hangup` | Client → Room | — | End call |

#### Chat

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `chat:message` | Client → Room | `{ text, attachment? }` | Send message |
| `chat:history` | Client → Server | — | Request message history |
| `chat:reaction` | Client → Room | `{ emoji }` | Send emoji reaction |

#### Screen Sharing

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `screen:offer` | Client → Room | `{ sdp }` | Screen share SDP offer |
| `screen:answer` | Client → Room | `{ sdp }` | Screen share SDP answer |
| `screen:ice` | Client → Room | `{ candidate }` | Screen share ICE candidate |
| `screen:stop` | Client → Room | — | Stop sharing |

#### AI Chat

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `ai:chat` | Client → Server | `{ prompt }` | Send prompt to OpenAI |
| `ai:response` | Server → Client | `{ chunk, done }` | Stream response chunks |

#### Music

| Event | Direction | Payload | Description |
|-------|-----------|---------|-------------|
| `music:play` | Client → Room | `{ track }` | Play track |
| `music:pause` | Client → Room | — | Pause playback |
| `music:seek` | Client → Room | `{ time }` | Seek to time |

---

## Database Schema

```sql
-- Users
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) UNIQUE NOT NULL,
    name          VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255),            -- nullable for Google-only users
    google_id     VARCHAR(255) UNIQUE,     -- nullable for email-only users
    created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Couples
CREATE TABLE couples (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invite_code VARCHAR(12) UNIQUE NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Couple Members (max 2 per couple)
CREATE TABLE couple_members (
    couple_id   UUID REFERENCES couples(id),
    user_id     UUID UNIQUE REFERENCES users(id),  -- enforces 1 couple per user
    role        VARCHAR(50) DEFAULT 'member',
    joined_at   TIMESTAMPTZ DEFAULT NOW(),
    PRIMARY KEY (couple_id, user_id)
);

-- Rooms (one per couple)
CREATE TABLE rooms (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    couple_id   UUID UNIQUE REFERENCES couples(id),
    layout_json JSONB DEFAULT '{}',        -- furniture positions, theme
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Sessions (focus/watch history)
CREATE TABLE sessions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id     UUID REFERENCES rooms(id),
    type        VARCHAR(50) NOT NULL,      -- 'focus', 'watch'
    duration    INTEGER,                   -- seconds
    metadata    JSONB DEFAULT '{}',
    created_at  TIMESTAMPTZ DEFAULT NOW()
);
```

---

## Redis State Management

All live/ephemeral state is stored in Redis for instant access and broadcast:

| Key Pattern | Type | Value | Purpose |
|-------------|------|-------|---------|
| `room:{roomId}:positions` | Hash | `socketId → { userId, name, x, y, direction, emote, updatedAt }` | Live avatar positions |
| `room:{roomId}:active_zone` | Hash | `userId → zoneName` | Which zone each user is in |
| `room:{roomId}:watch` | String | `{ url, playing, time, updatedAt }` | YouTube sync state |
| `room:{roomId}:focus` | String | `{ remaining, total, running, startedAt }` | Pomodoro timer state |
| `room:{roomId}:music` | String | `{ track, playing, time }` | Music sync state |

---

## Troubleshooting

| Error | Cause | Fix |
|-------|-------|-----|
| `ECONNREFUSED 127.0.0.1:55432` | PostgreSQL not running | Start Docker Desktop, run `docker-compose up -d`, ensure `DATABASE_URL` uses port `55432` |
| `Backend not running at localhost:4001` | Backend crashed (usually DB issue) | Fix PostgreSQL first; ensure `backend/.env` has `PORT=4001` |
| `open //./pipe/dockerDesktopLinuxEngine` | Docker Desktop not running | Launch Docker Desktop and wait until it shows "running" |
| Video call one-sided | WebRTC NAT traversal failure | Works on localhost; for production, configure a TURN server |
| Firebase login fails | Missing Firebase config | Ensure all `VITE_FIREBASE_*` vars are set in `frontend/.env` and `FIREBASE_*` vars in `backend/.env` |
| Socket connection fails | JWT expired or missing | Check that `JWT_SECRET` matches between login and socket auth |
| Zone features not activating | Only one user in zone | Both partners must be in the same zone for features to activate |

---

## License

This project is licensed under the **GNU General Public License v3.0** — see the [LICENSE](LICENSE) file for details.
