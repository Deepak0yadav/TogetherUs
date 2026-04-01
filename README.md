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
  Share a pixel-art 2D apartment, move in real time, watch YouTube together, play games, study PDFs, run focus timers, video-call from the garden, chat with End-to-End Encryption, share screens, and more — all in a cozy virtual space built for two.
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

Walk to the **lounge** to watch YouTube together with synced playback. Sit at the **office desk** to start a shared Pomodoro timer or study a PDF file together. Step into the **garden** and a peer-to-peer video call starts automatically. Chat securely with End-to-End Encryption, share your screen, draw on a whiteboard, play embedded multiplayer games, or just hang out in your virtual space.

### Key Highlights

- **Zone-triggered features** — Walk into a room zone and the feature activates when both partners are present.
- **Pixel-art game engine** — Full Phaser 3 game with tile-based movement, collision detection, furniture interaction, and depth sorting.
- **Real-time everything** — Movement, chat, video, timers, games, and watch state all sync in real time via WebSocket.
- **End-to-End Encrypted Chat** — Offline support, peer ID tracking for robust key hydration, and in-place attachment downloads.
- **Shared PDF Study Mode** — Sync PDF pages, scroll position, and annotations.
- **Gaming Portal** — Support for embedded multiplayer HTML5 games synced between both players.
- **Feedback System** — A retro-themed feedback widget fully integrated via Resend API to handle outbound feedback seamlessly.
- **Peer-to-peer media** — Video calls and screen sharing use WebRTC for direct connections.
- **Cloudinary Integration** — Rapid media attachment storage & optimized delivery.
- **Persistent rooms** — Room layouts stored as JSONB in PostgreSQL; session history tracked via Redis.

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
│         │                 │           │  │ • Zone detection    │  │ │
│         │  Zustand Store  │           │  │ • Furniture interact│  │ │
│         │  (Auth State)   │           │  │ • Collision system  │  │ │
│         │                 │           │  └─────────┬───────────┘  │ │
│         └─────────────────┼───────────────────────┼──────────────┘ │
│                           │                       │                  │
│              REST API     │    Socket.IO + WebRTC │                  │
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
│  │ /api/feedback       │    │ pdf-sync • gaming                    │ │
│  └─────────┬───────────┘    └──────────────┬─────────────────────┘ │
│            │                               │                         │
│            ▼                               ▼                         │
│  ┌───────────────────┐          ┌───────────────────┐               │
│  │ JWT + Firebase    │          │ Socket Auth       │               │
│  │ Authentication    │          │ (JWT middleware)  │               │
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
│  • couple_members    │      │  • watch & pdf state │
│  • rooms (JSONB)     │      │  • focus timer       │
│  • sessions          │      │  • music state       │
└──────────────────────┘      └──────────────────────┘
```

---

## Features

### Zone-Based Features

Each room zone in the apartment unlocks a specific collaborative feature when **both partners** (or sometimes just one) are present in the same zone.

| Zone | Feature | Description |
|------|---------|-------------|
| **Lounge** (couch) | Watch Mode | Synced YouTube player — paste a link, play/pause/seek together in real time. Video state cached in Redis for instant sync on join. |
| **Office** (desk) | Focus & Study Mode | Shared Pomodoro timer (15/25/45/60 min) and synchronized **PDF Study Panel** for studying documents together. |
| **Garden** (balcony) | Video Chat | WebRTC peer-to-peer video call with picture-in-picture mode support. Auto-starts when both partners enter the zone. |
| **Game Area** | Game Portal | Embedded HTML5 multipliers via CrazyGames integration, fully synced across sessions. |
| **Bedroom** | Zone Presence | Zone presence detection active. |

### Communication & Collaboration

| Feature | Description |
|---------|-------------|
| **Secure E2EE Chat** | Room-scoped messaging with local key storage, robust key hydration for offline partners, and automatic cleanup of out-of-bounds messages. |
| **Media Attachments** | Share images/videos seamlessly over chat securely mapped to **Cloudinary**, with in-place download optimization via the UI. |
| **PDF Synchronization** | Synchronized document scrolling, page selection, and joint viewing for study sessions. |
| **Emoji Reactions** | Floating emoji reactions visible to both users in the shared space. |
| **Screen Sharing** | WebRTC-based peer-to-peer screen capture with an optimized relay signaling engine. |
| **Collaborative Whiteboard** | Shared drawing canvas (Excalidraw integration) for sketching and visual communication. |
| **AI Chat** | OpenAI-powered chat assistant (GPT-4o) with streaming responses, scoped to the room context. |
| **Feedback System** | Embedded Retro Feedback Widget communicating with the backend's Resend API mailer for bug reporting and suggestions. |

### Game Engine & Virtual Space

| Feature | Description |
|---------|-------------|
| **Pixel-Art Apartment** | Full 2D tilemap rendered by Phaser 3 with floor tiles, walls, furniture, sky parallax, and decorative elements. |
| **Avatar Movement** | Arrow keys / WASD and joystick movement, diagonal normalization, and precise collision detection. |
| **Interactive Animations** | Floating hearts, chat notifications above the sprite, and robust character statemachines (idle, walking, sitting, sleeping). |

### Authentication & Couple System

| Feature | Description |
|---------|-------------|
| **Dual Auth system** | Register and login with bcrypt-hashed passwords and JWT tokens, or use 1-click Google OAuth via Firebase. |
| **Couple Code** | One partner creates a space (gets a 12-character invite code). The other joins with the code. Max 2 users per couple space to enforce strict E2EE relationship graphs. |

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Frontend** | React 18.2 + Vite 5 | UI framework and build tool |
| **Game Engine** | Phaser 3.70 | 2D pixel-art apartment rendering, movement, collision |
| **State Management** | Zustand 4.4 | Client-side auth state with localStorage persistence |
| **Styling** | TailwindCSS 3.4 | Utility-first CSS framework |
| **Backend** | Node.js + Express 4.18 | HTTP API server |
| **Real-time** | Socket.io 4.7 | WebSocket communication (movement, zones, chat features) |
| **Video/Audio** | WebRTC (simple-peer) | Peer-to-peer video calls and screen sharing |
| **Database** | PostgreSQL 16 | Users, couples, rooms, session history |
| **Cache** | Redis 7 (ioredis) | Live positions, zone state, watch/focus state |
| **Auth** | JWT + Firebase Admin | Token-based auth with optional Google OAuth |
| **Media Hosting** | Cloudinary & Multer | Safe remote attachment and user media handling |
| **Mailer** | Resend API | Outbound transactional emails (overcomings hosting port blocks) |

---

## Project Structure

```
TogetherUs/
├── backend/
│   └── src/
│       ├── server.js                        # Entry: env, DB connect, HTTP listen
│       ├── app.js                           # Express app, routes, middleware
│       ├── socket.js                        # Socket.io init + handler registration
│       ├── db/                              # PostgreSQL + Redis setup and schemas
│       └── modules/
│           ├── auth/                        # /api/auth — register, login, Firebase
│           ├── chat/                        # E2EE Chat Routes & Key Management
│           ├── feedback/                    # Resend API feedback integration
│           ├── pdf/                         # PDF document storage handling
│           ├── room/                        # /api/rooms — CRUD + layout
│           ├── socket/                      # Socket handlers for movement, chat, webrtc, etc
│           └── watch-together/              # Advanced YouTube sync logic
│
├── frontend/
│   └── src/
│       ├── App.jsx                          # React Router setup
│       ├── pages/                           # Main routes (Home, Register, Login, Apartment)
│       ├── components/                      # All UI building blocks
│       │   ├── ChatPanel.jsx                # Secure Chat with E2EE and attachments
│       │   ├── FeedbackWidget.jsx           # Retro embedded game UI feedback form
│       │   ├── GameHUD.jsx                  # Main in-game user interface
│       │   ├── PDFStudyPanel.jsx            # Shared Document studying interface
│       │   ├── PipVideoCall.jsx             # Video calling with picture-in-picture
│       │   ├── WatchMode.jsx                # Synchronized video playback
│       │   └── Whiteboard.jsx               # Drawing canvas and collaboration
│       ├── game/                            # Phaser 3 Client architecture
│       │   ├── Game.jsx                     # Phaser bootstrapper
│       │   ├── RoomScene.js                 # Tilemap definitions & entity lifecycles
│       │   └── RoomCollisionManager.js      # Map pathfinding boundaries
│       └── store/                           # Zustand auth management
│
├── docker-compose.yml                       # Dev environment (PostgreSQL & Redis)
├── package.json                             # Monorepo Orchestration
└── README.md                                # Project Documentation
```

---

## Getting Started

### Prerequisites

- **Node.js** 18+ and **npm** 9+
- **Docker Desktop** — for local Database instances.
- Accounts for Firebase, Resend API, Cloudinary, and OpenAI (if hosting fully).

### Installation

**1. Clone the repository**
```bash
git clone <repository_url>
cd TogetherUs
```

**2. Start Docker containers (PostgreSQL + Redis)**
```bash
docker-compose up -d
```

**3. Install dependencies**
```bash
npm install
```

**4. Set up the backend**
```bash
cd backend
cp .env.example .env
npm run db:migrate
cd ..
```

**5. Set up the frontend**
```bash
cd frontend
cp .env.example .env
cd ..
```

### Environment Variables

**Backend (`backend/.env`):**
Key variables to map: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `RESEND_API_KEY`, `CLOUDINARY_URL`.

**Frontend (`frontend/.env`):**
Key variables to map: `VITE_API_URL`, Firebase configurations (`VITE_FIREBASE_*`), etc.

### Running the App

Run both server and client together via monorepo script:
```bash
npm run dev
```
Starts `backend` on `:4001` and `frontend` on `:5173`.

---

## License

This project is licensed under the **GNU General Public License v3.0** — see the `LICENSE` file for details.
