<p align="center">
  <img src="frontend/public/logo.png" alt="TogetherUs Logo" width="120" />
</p>

<h1 align="center">💕 TogetherUs</h1>

<p align="center">
<<<<<<< HEAD
  Share a pixel-art 2D apartment, move in real time, watch YouTube together, play games, study PDFs, run focus timers, video-call from the garden, chat with End-to-End Encryption, share screens, and more — all in a cozy virtual space built for two.
=======
  <b>A Persistent Virtual Home for Long-Distance Couples</b><br/>
  <i>Walk together. Talk together. Be together — no matter the distance.</i>
</p>

<p align="center">
  <a href="#-features"><img src="https://img.shields.io/badge/Features-💜-blueviolet?style=for-the-badge" alt="Features"></a>
  <a href="#-tech-stack"><img src="https://img.shields.io/badge/Stack-⚡-orange?style=for-the-badge" alt="Tech Stack"></a>
  <a href="#-getting-started"><img src="https://img.shields.io/badge/Setup-🚀-brightgreen?style=for-the-badge" alt="Setup"></a>
  <a href="#-contributing"><img src="https://img.shields.io/badge/Contribute-🤝-ff69b4?style=for-the-badge" alt="Contributing"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-blue?style=for-the-badge" alt="License"></a>
>>>>>>> origin/main
</p>

---

## 🌟 What is TogetherUs?

**TogetherUs** is a shared **2D pixel-art virtual world** crafted with love for couples who want to spend quality time together online. Think of it as your own private digital apartment — a cozy place where you and your partner can hang out, watch movies, listen to music, study, play games, or simply sit in a garden and talk face-to-face.

Create a **private room**, share the code with your partner, and step into a charming pixel world together. As you both navigate the space with your customizable avatars, a **Picture-in-Picture (PiP) video call** keeps you connected — so you can see each other smile while you explore every corner of your shared home. 💑

> _"Distance means so little when someone means so much."_

---

## ✨ Features

### 🔐 Private Rooms
> Your own safe, intimate space on the internet.

<<<<<<< HEAD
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
=======
- Generate a **unique room code** with a single click
- Share the code with your partner — only the two of you can enter
- **Shareable invite links** — send a direct URL that drops your partner straight into your room
- Persistent rooms that remember your world, your conversations, and your moments
- **Google Sign-In** via Firebase — fast, secure authentication with no passwords to remember
>>>>>>> origin/main

---

### 🚶‍♂️🚶‍♀️ Walk & Talk
> Explore a beautiful pixel world side by side.

- Move your **customizable pixel-art avatar** through a lovingly designed 2D environment
- Stay connected with a **real-time PiP video call** that follows you as you explore
- **Proximity-based video** — the video call activates naturally based on avatar closeness

<<<<<<< HEAD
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

=======
---

### 💬 End-to-End Encrypted Chat
> Your conversations are yours alone.

- Fully integrated **text chat** with complete **E2E encryption** (ECDH P-256 key exchange)
- Share **stickers**, **GIFs**, and **media files** securely — up to 10 MB per attachment
- Built-in **GIPHY search** with categorized tabs: Love GIFs, Fun GIFs, and Sticker packs
- **Emoji picker** with 80+ curated emojis including a full set of love-themed emoji
- Supports images, videos, audio, PDFs, documents, and ZIP files as attachments
- Message history with real-time delivery powered by Socket.IO

---

### 🎬 Interactive Zones

Each zone in the world is a unique experience designed to bring you and your partner closer:

<table>
  <tr>
    <td align="center" width="20%">🎥<br/><b>Movie Zone</b></td>
    <td>Watch movies and videos together in perfect sync. Share your screen via <b>Netmirror</b>, or search/paste a <b>YouTube link</b> for synchronized playback — complete with shared play/pause, seek, <b>playback speed control</b> (0.25x–2x), <b>quality selection</b> (144p–4K), and <b>fullscreen mode</b>. Elastic sync with heartbeat keeps both viewers on the same frame even on different network speeds.</td>
  </tr>
  <tr>
    <td align="center">🎵<br/><b>Music Zone</b></td>
    <td>A dedicated jukebox area powered by <b>YouTube Music</b>. Search for any song, get <b>real-time autocomplete suggestions</b>, browse <b>personalized recommendations</b> based on time of day and listening history, and <b>like tracks</b> to save favorites. All playback is synchronized in real-time — no account needed.</td>
  </tr>
  <tr>
    <td align="center">🎮<br/><b>Game Zone</b></td>
    <td>Play <b>multiplayer games</b> together via the integrated <b>CrazyGames</b> arcade — including titles like Smash Karts, Mini Golf Club, Master Chess, WorldGuessr, and more. Share your screen while gaming so your partner can watch live. No extra apps or installs needed.</td>
  </tr>
  <tr>
    <td align="center">📚<br/><b>Study Zone</b></td>
    <td>A co-working & study space equipped with a <b>synchronized Pomodoro timer</b> (with preset & custom durations, background music, and completion sounds), a <b>collaborative whiteboard</b> (powered by Excalidraw), and a <b>shared PDF viewer</b> — perfect for study dates or productive pair-working sessions.</td>
  </tr>
  <tr>
    <td align="center">🌿<br/><b>Garden Area</b></td>
    <td>Step into the garden and the PiP video transforms into a <b>full-screen video call</b>. A serene, relaxing zone built for face-to-face heart-to-heart conversations. 🌸</td>
  </tr>
</table>

---

### 🎨 Pixel-Art Aesthetic
> Every pixel is placed with love.

- Beautiful **8-bit / 16-bit inspired world** with charming retro aesthetics
- **Neobrutalist UI** components with a modern twist
- Smooth **scrollytelling** landing page with sky-descent parallax animations
- **Character customization** — pick the avatar that represents you best
- **In-world settings panel** — toggle mic, camera, and screen sharing on the fly
- **Screen sharing** — optimized with resolution & frame-rate controls for smooth remote viewing
- **Mobile responsive** — adaptive layouts that work across devices *(desktop recommended for the best experience)*

---

## 🗺 User Journey

```mermaid
flowchart TD
    A["🌐 Landing Page"] --> B["🔑 Login / Register"]
    B --> C{"Create or Join?"}
    C -->|"Create Room"| D["🏠 Generate Room Code"]
    C -->|"Join Room"| E["🔗 Enter Code / Invite Link"]
    D --> F["👤 Choose Avatar"]
    E --> F
    F --> G["🎮 Enter Virtual Apartment"]
    G --> H["🚶 Walk Around with Partner"]
    H --> I["📹 PiP Video Call Active"]
    H --> J{"Visit a Zone"}
    J --> K["🎥 Movie Zone"]
    J --> L["🎵 Music Zone"]
    J --> M["🎮 Game Zone"]
    J --> N["📚 Study Zone"]
    J --> O["🌿 Garden Area"]
    O --> P["📹 Full-Screen Video Call"]
    H --> Q["💬 Open Chat Panel"]

    style A fill:#FFD12B,stroke:#1a1a2e,stroke-width:3px,color:#1a1a2e
    style G fill:#FF3B3B,stroke:#1a1a2e,stroke-width:3px,color:#fff
    style I fill:#7c3aed,stroke:#1a1a2e,stroke-width:2px,color:#fff
    style P fill:#7c3aed,stroke:#1a1a2e,stroke-width:2px,color:#fff
```

>>>>>>> origin/main
---

## 🏗 System Architecture

```mermaid
flowchart LR
    subgraph Client ["🖥 Frontend (React + Vite)"]
        UI["React UI\n+ TailwindCSS"]
        Phaser["Phaser 3\nGame Engine"]
        State["Zustand\nState Store"]
        WebRTC["Simple-Peer\nWebRTC"]
    end

<<<<<<< HEAD
Each room zone in the apartment unlocks a specific collaborative feature when **both partners** (or sometimes just one) are present in the same zone.

| Zone | Feature | Description |
|------|---------|-------------|
| **Lounge** (couch) | Watch Mode | Synced YouTube player — paste a link, play/pause/seek together in real time. Video state cached in Redis for instant sync on join. |
| **Office** (desk) | Focus & Study Mode | Shared Pomodoro timer (15/25/45/60 min) and synchronized **PDF Study Panel** for studying documents together. |
| **Garden** (balcony) | Video Chat | WebRTC peer-to-peer video call with picture-in-picture mode support. Auto-starts when both partners enter the zone. |
| **Game Area** | Game Portal | Embedded HTML5 multipliers via CrazyGames integration, fully synced across sessions. |
| **Bedroom** | Zone Presence | Zone presence detection active. |
=======
    subgraph Server ["⚙️ Backend (Node.js + Express)"]
        API["REST API\nRoutes"]
        SocketIO["Socket.IO\nReal-time Events"]
        Auth["Auth Module\nJWT + Firebase"]
        Modules["Feature Modules\nChat · Music · Watch\nFocus · Games · PDF"]
    end

    subgraph Infra ["🗄 Infrastructure"]
        PG[("PostgreSQL\nUsers · Rooms\nMessages")]
        Redis[("Redis\nSessions · Pub/Sub")]
        Cloud["Cloudinary\nMedia CDN"]
        FB["Firebase\nGoogle OAuth"]
    end
>>>>>>> origin/main

    UI <-->|"HTTP / REST"| API
    UI <-->|"WebSocket"| SocketIO
    Phaser <-->|"Game State"| SocketIO
    WebRTC <-->|"Signaling"| SocketIO
    WebRTC <-->|"P2P Video/Audio"| WebRTC2["Partner's Browser"]
    Auth <--> FB
    Auth <--> PG
    API <--> PG
    SocketIO <--> Redis
    Modules <--> PG
    Modules <--> Cloud

<<<<<<< HEAD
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
=======
    style Client fill:#0f0f1a,stroke:#FFD12B,stroke-width:2px,color:#e8e8f0
    style Server fill:#0f0f1a,stroke:#FF3B3B,stroke-width:2px,color:#e8e8f0
    style Infra fill:#0f0f1a,stroke:#7c3aed,stroke-width:2px,color:#e8e8f0
>>>>>>> origin/main
```

---

## 🛠 Tech Stack

TogetherUs is built with a modern, performant, and scalable architecture:

### Frontend
| Technology | Purpose |
|---|---|
| **React 18** | UI framework with component-based architecture |
| **Vite** | Lightning-fast build tool and dev server |
| **Phaser 3** | 2D game engine powering the pixel world |
| **Zustand** | Lightweight state management |
| **Framer Motion** | Smooth animations and page transitions |
| **Socket.IO Client** | Real-time bidirectional communication |
| **Simple-Peer (WebRTC)** | Peer-to-peer video calling (PiP & full-screen) |
| **Excalidraw** | Collaborative whiteboard in the Study Zone |
| **PDF.js** | Shared PDF viewer for study sessions |
| **TailwindCSS** | Utility-first styling |
| **Lucide React** | Beautiful icon library |

### Backend
| Technology | Purpose |
|---|---|
| **Node.js + Express** | REST API server |
| **Socket.IO** | Real-time WebSocket server for rooms, chat, sync |
| **PostgreSQL 16** | Primary database for users, rooms, and messages |
| **Redis 7** | Session store, pub/sub, and Socket.IO adapter |
| **Firebase Admin** | Authentication (Google Sign-In via Firebase) |
| **JWT + bcrypt** | Token-based auth and password hashing |
| **Cloudinary** | Media file uploads and CDN delivery |
| **Multer** | Multipart file upload handling |
| **Passport.js** | OAuth 2.0 strategy support |

### Infrastructure
| Technology | Purpose |
|---|---|
| **Docker Compose** | Local dev environment (PostgreSQL + Redis) |
| **Vercel** | Frontend deployment |
| **Render / Railway** | Backend deployment |
| **npm Workspaces** | Monorepo management |

---

## 🚀 Getting Started

### Prerequisites

<<<<<<< HEAD
- **Node.js** 18+ and **npm** 9+
- **Docker Desktop** — for local Database instances.
- Accounts for Firebase, Resend API, Cloudinary, and OpenAI (if hosting fully).
=======
Make sure you have the following installed:
>>>>>>> origin/main

- **Node.js** `20.x` or later — [Download](https://nodejs.org/)
- **Docker & Docker Compose** — [Download](https://www.docker.com/) *(for PostgreSQL & Redis)*
- **Git** — [Download](https://git-scm.com/)

<<<<<<< HEAD
**1. Clone the repository**
```bash
git clone <repository_url>
cd TogetherUs
```

**2. Start Docker containers (PostgreSQL + Redis)**
=======
### 1. Clone the Repository

```bash
git clone https://github.com/Deepak0yadav/TogetherUs.git
cd TogetherUs
```

### 2. Start Infrastructure Services

Spin up PostgreSQL and Redis using Docker:

>>>>>>> origin/main
```bash
docker-compose up -d
```

<<<<<<< HEAD
**3. Install dependencies**
=======
> This starts **PostgreSQL 16** on port `5432` and **Redis 7** on port `6379`.

### 3. Install Dependencies

From the project root (uses npm workspaces):

>>>>>>> origin/main
```bash
npm install
```

<<<<<<< HEAD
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
=======
### 4. Configure Environment Variables
>>>>>>> origin/main

**Backend (`backend/.env`):**
Key variables to map: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `RESEND_API_KEY`, `CLOUDINARY_URL`.

<<<<<<< HEAD
**Frontend (`frontend/.env`):**
Key variables to map: `VITE_API_URL`, Firebase configurations (`VITE_FIREBASE_*`), etc.
=======
```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` and fill in the required values:

```env
PORT=4001
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

SESSION_SECRET=your-session-secret
JWT_SECRET=your-jwt-secret

DATABASE_URL=postgresql://togetheros:togetheros@localhost:5432/togetheros
REDIS_URL=redis://localhost:6379

# Firebase Admin (required for Google login)
FIREBASE_PROJECT_ID=your-firebase-project-id
```

#### Frontend (`frontend/.env`)

```bash
cp frontend/.env.example frontend/.env
```
>>>>>>> origin/main

Edit `frontend/.env` and configure Firebase:

<<<<<<< HEAD
Run both server and client together via monorepo script:
```bash
npm run dev
```
Starts `backend` on `:4001` and `frontend` on `:5173`.
=======
```env
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
```

### 5. Run Database Migrations

```bash
npm run db:migrate -w backend
```

### 6. Start the Development Server

Run both frontend and backend concurrently:

```bash
npm run dev
```

| Service | URL |
|---|---|
| 🌐 Frontend | `http://localhost:5173` |
| ⚙️ Backend API | `http://localhost:4001` |

---

> [!NOTE]
> **For other technical details and implementation specifics, please refer to the codebase present in this repository.** The source is organized as a monorepo with `frontend/` and `backend/` workspaces — each containing well-structured modules, components, and documentation.

---

## 📁 Project Structure

```
TogetherUs/
├── frontend/                  # React + Vite + Phaser client
│   ├── src/
│   │   ├── components/        # UI components (ChatPanel, MusicPlayer, etc.)
│   │   ├── pages/             # Route pages (Home, Login, Register, Apartment)
│   │   ├── game/              # Phaser game engine scenes & logic
│   │   ├── store/             # Zustand state stores
│   │   ├── hooks/             # Custom React hooks
│   │   ├── context/           # React context providers
│   │   ├── api/               # API client utilities
│   │   └── lib/               # Shared libraries & helpers
│   └── public/                # Static assets & sprites
│
├── backend/                   # Node.js + Express + Socket.IO server
│   ├── src/
│   │   ├── modules/
│   │   │   ├── auth/          # Authentication (JWT, Firebase, OAuth)
│   │   │   ├── chat/          # E2E encrypted messaging
│   │   │   ├── room/          # Room creation, joining & management
│   │   │   ├── music/         # Synchronized music playback
│   │   │   ├── watch-together/# Synchronized video watching
│   │   │   ├── pdf/           # Shared PDF viewer backend
│   │   │   └── socket/        # WebSocket event handlers
│   │   ├── db/                # Database migrations & queries
│   │   └── server.js          # Entry point
│   └── scripts/               # Utility & maintenance scripts
│
├── docker-compose.yml         # PostgreSQL + Redis containers
├── package.json               # Root workspace configuration
└── LICENSE                    # GNU GPL v3
```

---

## 🤝 Contributing

We'd love for you to help make **TogetherUs** even more magical! Whether it's fixing a bug, adding a feature, improving the pixel art, or refining the docs — every contribution is welcome and appreciated. 💜

### How to Contribute

1. **Fork** the repository
2. **Create** a feature branch
   ```bash
   git checkout -b feature/your-amazing-feature
   ```
3. **Commit** your changes with a descriptive message
   ```bash
   git commit -m "✨ Add: your amazing feature description"
   ```
4. **Push** to your fork
   ```bash
   git push origin feature/your-amazing-feature
   ```
5. **Open a Pull Request** — describe what you changed and why

### Contribution Guidelines

- 🎨 **UI changes** — Follow the existing 8-bit / Neobrutalist design language
- 🧪 **Test your changes** — Make sure nothing breaks before submitting
- 📝 **Write clear commit messages** — Use conventional commits where possible
- 💬 **Open an issue first** for large features — Let's discuss the approach together
- 🔒 **Security** — Never commit secrets, API keys, or `.env` files

---

## 📜 License

This project is licensed under the **GNU General Public License v3.0**.

You are free to use, modify, and distribute this software under the terms of the GPL-3.0 license. See the [LICENSE](LICENSE) file for full details.

```
Copyright (C) 2026  Deepak Yadav

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.
```
>>>>>>> origin/main

---

## 💌 A Note from the Creator

<<<<<<< HEAD
This project is licensed under the **GNU General Public License v3.0** — see the `LICENSE` file for details.
=======
> TogetherUs was born from the simple belief that **love shouldn't feel distant**, even when miles apart. Every pixel, every feature, and every line of code in this project is an attempt to create a space where two people can feel **truly together** — laughing, learning, dreaming, and just… being. 
>
> If this project brings even one couple a little closer, it was worth every late night. 🌙💕
>
> — **Deepak Yadav**

---

<p align="center">
  <b>Made with ❤️ for couples everywhere</b><br/>
  <sub>⭐ Star this repo if you believe in closing the distance ⭐</sub>
</p>
>>>>>>> origin/main
