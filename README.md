<p align="center">
  <img src="frontend/public/logo.png" alt="TogetherUs Logo" width="120" />
</p>

<h1 align="center">💕 TogetherUs</h1>

<p align="center">
  <b>A Live Social Platform Where Real Connections Start</b><br/>
  <i>Meet real people. Spend time together. See what it becomes.</i>
</p>

<p align="center">
  <a href="#-features"><img src="https://img.shields.io/badge/Features-💜-blueviolet?style=for-the-badge" alt="Features"></a>
  <a href="#-lobby-discovery"><img src="https://img.shields.io/badge/Lobby-🏛️-ff69b4?style=for-the-badge" alt="Lobby"></a>
  <a href="#-tech-stack"><img src="https://img.shields.io/badge/Stack-⚡-orange?style=for-the-badge" alt="Tech Stack"></a>
  <a href="#-getting-started"><img src="https://img.shields.io/badge/Setup-🚀-brightgreen?style=for-the-badge" alt="Setup"></a>
  <a href="#-contributing"><img src="https://img.shields.io/badge/Contribute-🤝-ff69b4?style=for-the-badge" alt="Contributing"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-blue?style=for-the-badge" alt="License"></a>
</p>

---

## 🌟 What is TogetherUs?

**TogetherUs** is a live social platform built for **real human connection** — not passive feeds, not swipe decks, but a shared **2D pixel-art virtual world** where you meet real people, spend meaningful time together, and discover what the connection becomes.

Whether it's **friendships, collaborations, relationships, or something you didn't plan for** — TogetherUs gives every connection a home.

### Two Core Experiences

🏛️ **The Lobby** — A live 2D social world where verified users wander as avatars, discover each other through profile cards and shared interests, and step into private 30-minute connection rooms. No swiping, no algorithms — pure serendipity.

🏠 **Shared Spaces** — When two people choose to continue, a **persistent private room** is born. A cozy pixel-art apartment with zones for movies, music, games, studying, and face-to-face video calls. Your connection has a home.

> _"Distance means so little when someone means so much."_

---

## 🏛️ Lobby Discovery

> The matchmaking layer of TogetherUs — where every connection begins.

The Lobby is a shared pixel-art world where users wander as avatars, click on people who catch their eye, read a short profile card, and invite them into a **private 30-minute connection room**. If both want to stay longer, they become connected automatically.

> **The core idea:** instead of left-right swiping on photos, you _walk up to someone_ in a shared world, read their vibe, and decide. No rejection notifications. No match percentage scores. Just people, avatars, and a quiet park.

### 🚶 The 6-Phase Journey

<table>
  <tr>
    <td width="5%" align="center"><b>1</b></td>
    <td width="20%"><b>Profile Setup</b></td>
    <td>Build your vibe card — pick an avatar, write a 3-line bio, select up to 5 vibe tags (night owl, study dates, music nerd, etc.), set your free-time windows, and age/gender preferences. No main photo — it's about your vibe.</td>
  </tr>
  <tr>
    <td align="center"><b>2</b></td>
    <td><b>Enter the Lobby</b></td>
    <td>A shared pixel-art park where up to 20 users wander simultaneously. Move with WASD/arrow keys. See floating names and one vibe tag above each avatar. Ambient lo-fi music plays softly.</td>
  </tr>
  <tr>
    <td align="center"><b>3</b></td>
    <td><b>Profile Card</b></td>
    <td>Click any avatar to see their full profile card — bio, vibe tags, timezone, free-time window, and a highlighted line showing tags you <em>both</em> share. Two actions: <b>Walk Away</b> (silent) or <b>Invite to Room</b>.</td>
  </tr>
  <tr>
    <td align="center"><b>4</b></td>
    <td><b>The Invite</b></td>
    <td>Send a quiet invite (expires in 45 seconds). If declined or expired — <em>you see nothing</em>. No "declined" notification, no counter, no read receipts. Zero rejection pressure.</td>
  </tr>
  <tr>
    <td align="center"><b>5</b></td>
    <td><b>Connection Room</b></td>
    <td>A 30-minute private space with full-screen video call, text chat, and an auto-suggested icebreaker based on shared vibe tags. A countdown timer is visible to both. At 2:00 remaining, "Stay Longer?" appears.</td>
  </tr>
  <tr>
    <td align="center"><b>6</b></td>
    <td><b>Stay Longer</b></td>
    <td>If both tap "Stay Longer" — a "Chapter 1" celebration plays, accounts are linked, and a full Shared Space is created automatically. If not, both return to the lobby with a gentle "wandered off 🍂" screen.</td>
  </tr>
</table>

### 🛡️ Key Design Principles

| Principle | How It Works |
|---|---|
| **Avatar-First** | No photos in the lobby — just your pixel character + vibe tags. Removes looks-based filtering. |
| **Silent Pass System** | Walking away or declining fires no event. The other person never knows you looked. |
| **Timezone-Aware** | Every profile card shows timezone + usual free window, so you know schedule overlap before inviting. |
| **Auto-Icebreakers** | Shared "music nerd" tags? A lo-fi playlist link loads. Both "bookworm"? A reading prompt appears. |
| **Mutual Opt-In Only** | Both must tap "Stay Longer" — no one-sided pressure. Every advance is mutual. |

---

## 👥 Who It's For

TogetherUs isn't just for couples — it's for anyone seeking **genuine human connection**:

| Intent | Description |
|---|---|
| 💕 **Romantic** | Meet someone you're genuinely drawn to. A real conversation first, not a swipe game. |
| 👥 **Friendship** | Find someone who gets your humour, taste, and energy. Not a follower — a real friend. |
| 🤝 **Collaboration** | Find a co-founder, creative partner, or study buddy. Shared interests surface in the lobby. |
| 🌱 **Open** | Not every meeting needs a label. Some of the best connections are the ones you didn't plan for. |

> Profile intents: **Friends · Dating · Open · Collaborators.** Filter the lobby to show only who's looking for what you are.

---

## ✨ Features

### 🔐 Private Rooms
> Your own safe, intimate space on the internet.

- Generate a **unique room code** with a single click
- Share the code with your partner — only the two of you can enter
- **Shareable invite links** — send a direct URL that drops your partner straight into your room
- Persistent rooms that remember your world, your conversations, and your moments
- **Google Sign-In** via Firebase — fast, secure authentication with no passwords to remember

---

### 🚶‍♂️🚶‍♀️ Walk & Talk
> Explore a beautiful pixel world side by side.

- Move your **customizable pixel-art avatar** through a lovingly designed 2D environment
- Stay connected with a **real-time PiP video call** that follows you as you explore
- **Proximity-based video** — the video call activates naturally based on avatar closeness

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

### 🔒 Trust & Safety
> Real people only. No exceptions.

The lobby only works if everyone in it is genuine. Our verification stack ensures that:

- 📸 **3-Photo Rule** — All 3 photos must match the same person. Cross-photo consistency check blocks fake uploads
- 🤳 **Biometric Selfie** — Live selfie with liveness challenges. Face-api 128-dim embeddings verify you match your photos
- 📋 **Community Standards** — Explicit conduct acceptance before lobby entry. Accountability is built in from the start
- ✅ **Full Profile Gate** — Complete profile + intent required to enter. No ghost accounts, no anonymous lurking

> Every person in the lobby is **verified, real, and here with intent.** That single fact changes how every interaction feels.

---

## 🗺 User Journey

```mermaid
flowchart TD
    A["🌐 Landing Page"] --> B["🔑 Login / Register"]
    B --> C{"Lobby or Direct Room?"}

    C -->|"Lobby Discovery"| D1["👤 Build Vibe Profile"]
    D1 --> D2["🏛️ Enter the Lobby"]
    D2 --> D3["👆 Click Avatar → Profile Card"]
    D3 --> D4{"Invite to Room?"}
    D4 -->|"Walk Away"| D2
    D4 -->|"Send Invite"| D5["⏱️ 30-Min Connection Room"]
    D5 --> D6{"Both Stay Longer?"}
    D6 -->|"Yes"| D7["✨ Chapter 1 — Auto-Connect!"]
    D7 --> G
    D6 -->|"No"| D2

    C -->|"Private Room"| E["🏠 Create / Join Room"]
    E --> F["👤 Choose Avatar"]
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
    style D2 fill:#FF6B9D,stroke:#1a1a2e,stroke-width:3px,color:#fff
    style D7 fill:#10b981,stroke:#1a1a2e,stroke-width:3px,color:#fff
    style G fill:#FF3B3B,stroke:#1a1a2e,stroke-width:3px,color:#fff
    style I fill:#7c3aed,stroke:#1a1a2e,stroke-width:2px,color:#fff
    style P fill:#7c3aed,stroke:#1a1a2e,stroke-width:2px,color:#fff
```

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

    subgraph Server ["⚙️ Backend (Node.js + Express)"]
        API["REST API\nRoutes"]
        SocketIO["Socket.IO\nReal-time Events"]
        Auth["Auth Module\nJWT + Firebase"]
        Modules["Feature Modules\nChat · Music · Watch\nFocus · Games · PDF\nLobby · Verification"]
    end

    subgraph Infra ["🗄 Infrastructure"]
        PG[("PostgreSQL\nUsers · Rooms\nMessages · Profiles")]
        Redis[("Redis\nSessions · Pub/Sub")]
        Cloud["Cloudinary\nMedia CDN"]
        FB["Firebase\nGoogle OAuth"]
    end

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

    style Client fill:#0f0f1a,stroke:#FFD12B,stroke-width:2px,color:#e8e8f0
    style Server fill:#0f0f1a,stroke:#FF3B3B,stroke-width:2px,color:#e8e8f0
    style Infra fill:#0f0f1a,stroke:#7c3aed,stroke-width:2px,color:#e8e8f0
```

---

## 🛠 Tech Stack

TogetherUs is built with a modern, performant, and scalable architecture:

### Frontend
| Technology | Purpose |
|---|---|
| **React 18** | UI framework with component-based architecture |
| **Vite** | Lightning-fast build tool and dev server |
| **Phaser 3** | 2D game engine powering the pixel world & lobby |
| **Zustand** | Lightweight state management |
| **Framer Motion** | Smooth animations and page transitions |
| **Socket.IO Client** | Real-time bidirectional communication |
| **Simple-Peer (WebRTC)** | Peer-to-peer video calling (PiP & full-screen) |
| **face-api.js** | Biometric face verification for lobby entry |
| **Excalidraw** | Collaborative whiteboard in the Study Zone |
| **PDF.js** | Shared PDF viewer for study sessions |
| **TailwindCSS** | Utility-first styling |
| **Lucide React** | Beautiful icon library |

### Backend
| Technology | Purpose |
|---|---|
| **Node.js + Express** | REST API server |
| **Socket.IO** | Real-time WebSocket server for rooms, lobby, chat, sync |
| **PostgreSQL 16** | Primary database for users, rooms, profiles, and messages |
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

Make sure you have the following installed:

- **Node.js** `20.x` or later — [Download](https://nodejs.org/)
- **Docker & Docker Compose** — [Download](https://www.docker.com/) *(for PostgreSQL & Redis)*
- **Git** — [Download](https://git-scm.com/)

### 1. Clone the Repository

```bash
git clone https://github.com/Deepak0yadav/TogetherUs.git
cd TogetherUs
```

### 2. Start Infrastructure Services

Spin up PostgreSQL and Redis using Docker:

```bash
docker-compose up -d
```

> This starts **PostgreSQL 16** on port `5432` and **Redis 7** on port `6379`.

### 3. Install Dependencies

From the project root (uses npm workspaces):

```bash
npm install
```

### 4. Configure Environment Variables

#### Backend (`backend/.env`)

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

Edit `frontend/.env` and configure Firebase:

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
│   │   │   ├── lobby/         # Lobby discovery & matchmaking
│   │   │   ├── music/         # Synchronized music playback
│   │   │   ├── watch-together/# Synchronized video watching
│   │   │   ├── pdf/           # Shared PDF viewer backend
│   │   │   └── socket/        # WebSocket event handlers
│   │   ├── db/                # Database migrations & queries
│   │   └── server.js          # Entry point
│   └── scripts/               # Utility & maintenance scripts
│
├── docs/                      # Product documentation & pitch materials
├── docker-compose.yml         # PostgreSQL + Redis containers
├── package.json               # Root workspace configuration
└── LICENSE                    # GNU GPL v3
```

---

## 🗺️ Roadmap

| Status | Feature | Timeline |
|---|---|---|
| ✅ Live | Public profile + 7-step stepper | — |
| ✅ Live | Biometric selfie verification | — |
| ✅ Live | Lobby — 2D avatar world + sockets | — |
| ✅ Live | Profile cards + invite system | — |
| ✅ Live | Connection room — video + icebreakers | — |
| ✅ Live | Shared space — chat, whiteboard, music | — |
| ✅ Live | Public events system | — |
| 🔜 Next | Lobby polish + avatar customisation | Q1 |
| 🔜 Next | Interest-based lobby zones | Q1 |
| 📱 Planned | Mobile app (React Native) | Q2 |
| 📱 Planned | Premium subscription + payments | Q2 |
| 📱 Planned | Arcade mini-games in shared space | Q2 |
| 📱 Planned | AI icebreaker generation | Q3 |
| 📱 Planned | Video stories + lobby presence signals | Q3 |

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

---

## 💌 A Note from the Creator

> TogetherUs was born from the simple belief that **real connections shouldn't be left to algorithms**. Every pixel, every feature, and every line of code in this project is an attempt to create a space where people can feel **truly together** — laughing, learning, dreaming, and just… being. 
>
> Whether it's a friendship that starts over shared music taste, a study partner found in a quiet lobby, or a love story that begins with "Stay Longer?" — if this platform helps even one real connection happen, it was worth every late night. 🌙💕
>
> — **Deepak Yadav**

---

<p align="center">
  <b>Made with ❤️ for real connections everywhere</b><br/>
  <sub>⭐ Star this repo if you believe in building the place where Chapter 1 happens ⭐</sub>
</p>#   M a j o r - P r o j e c t  
 