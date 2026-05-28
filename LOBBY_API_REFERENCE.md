# Lobby Shards API Reference

## REST API Endpoints

All endpoints require authentication via `Authorization: Bearer <token>` header.

Base URL: `/api/lobby`

---

### `GET /directory`

Get the complete lobby directory with network statistics.

**Response:**
```json
{
  "lobbies": [
    {
      "lobby_id": "a1b2c3d4e5f6",
      "name": "Chill Vibes",
      "vibe_tag": "music",
      "created_by": "uuid",
      "creator_name": "Alice",
      "creator_email": "alice@example.com",
      "capacity": 20,
      "gender_balance_enabled": true,
      "is_system_generated": false,
      "status": "active",
      "created_at": "2026-05-27T10:00:00Z",
      "last_active_at": "2026-05-27T10:30:00Z",
      "current_occupancy": 14,
      "is_full": false,
      "available_seats": 6,
      "gender_breakdown": {
        "male": 7,
        "female": 6,
        "other": 1
      }
    }
  ],
  "network_stats": {
    "total_users_online": 58,
    "total_lobbies": 3,
    "active_lobbies": 3,
    "available_seats": 22
  }
}
```

---

### `GET /lobbies`

Get list of all active lobbies (without gender breakdown for performance).

**Response:**
```json
{
  "lobbies": [
    {
      "lobby_id": "a1b2c3d4e5f6",
      "name": "Chill Vibes",
      "capacity": 20,
      "current_occupancy": 14,
      "is_full": false,
      "available_seats": 6,
      "status": "active"
    }
  ]
}
```

---

### `GET /lobbies/:lobbyId`

Get metadata for a specific lobby.

**Parameters:**
- `lobbyId` (path): Lobby identifier

**Response:**
```json
{
  "lobby": {
    "lobby_id": "a1b2c3d4e5f6",
    "name": "Chill Vibes",
    "vibe_tag": "music",
    "created_by": "uuid",
    "capacity": 20,
    "gender_balance_enabled": true,
    "is_system_generated": false,
    "status": "active",
    "created_at": "2026-05-27T10:00:00Z",
    "last_active_at": "2026-05-27T10:30:00Z"
  }
}
```

**Errors:**
- `404`: Lobby not found

---

### `POST /lobbies/create`

Create a new public lobby.

**Request Body:**
```json
{
  "name": "Late Night Hangout",
  "vibeTag": "gaming",
  "capacity": 20,
  "genderBalanceEnabled": true
}
```

**Fields:**
- `name` (optional): Lobby name (max 50 chars)
- `vibeTag` (optional): Mood/theme tag (max 30 chars)
- `capacity` (optional): Max users, 2-50 (default: 20)
- `genderBalanceEnabled` (optional): Enable 10/10 balance (default: true)

**Response:**
```json
{
  "lobby": {
    "lobby_id": "x7y8z9a0b1c2",
    "name": "Late Night Hangout",
    "vibe_tag": "gaming",
    "created_by": "uuid",
    "capacity": 20,
    "gender_balance_enabled": true,
    "is_system_generated": false,
    "status": "active",
    "created_at": "2026-05-27T11:00:00Z",
    "last_active_at": "2026-05-27T11:00:00Z"
  }
}
```

**Errors:**
- `400`: Invalid input (name too long, capacity out of range)
- `403`: Not eligible (incomplete profile)
- `429`: Rate limit exceeded (max 3 lobbies per hour)

---

### `GET /recommended`

Get the recommended lobby for the current user based on gender and activity.

**Response:**
```json
{
  "lobby": {
    "lobby_id": "a1b2c3d4e5f6",
    "name": "Chill Vibes",
    "capacity": 20,
    "current_occupancy": 14,
    "available_seats": 6,
    "status": "active"
  }
}
```

Or if no lobbies available:
```json
{
  "lobby": null,
  "message": "No available lobbies"
}
```

---

### `GET /analytics`

Get lobby analytics (creator or admin only).

**Query Parameters:**
- `lobbyId` (optional): Filter by specific lobby
- `startDate` (optional): ISO date string
- `endDate` (optional): ISO date string

**Response:**
```json
{
  "analytics": [
    {
      "event_type": "join",
      "count": "142",
      "unique_lobbies": "5",
      "unique_users": "87"
    },
    {
      "event_type": "leave",
      "count": "138",
      "unique_lobbies": "5",
      "unique_users": "85"
    },
    {
      "event_type": "create",
      "count": "3",
      "unique_lobbies": "3",
      "unique_users": "3"
    }
  ]
}
```

**Errors:**
- `403`: Forbidden (not creator or admin)
- `404`: Lobby not found

---

### `POST /expire-inactive`

Manually trigger expiry of inactive lobbies (admin/cron only).

**Response:**
```json
{
  "expiredCount": {
    "system": 2,
    "user": 1
  }
}
```

---

## Socket.IO Events

Connect to Socket.IO with authentication token:
```javascript
const socket = io('https://api.example.com', {
  auth: { token: 'your-jwt-token' }
});
```

---

### `lobby:directory`

Get the complete lobby directory (same as REST endpoint).

**Emit:**
```javascript
socket.emit('lobby:directory', {}, (response) => {
  console.log(response.lobbies);
  console.log(response.network_stats);
});
```

**Response:** Same as `GET /directory`

---

### `lobby:network_stats`

Get lightweight network statistics (for frequent polling).

**Emit:**
```javascript
socket.emit('lobby:network_stats', {}, (stats) => {
  console.log(stats);
});
```

**Response:**
```json
{
  "total_users_online": 58,
  "total_lobbies": 3,
  "active_lobbies": 3
}
```

---

### `lobby:join`

Join a lobby (existing event, now with optional lobbyId).

**Emit:**
```javascript
socket.emit('lobby:join', {
  lobbyId: 'a1b2c3d4e5f6',  // Optional: specific lobby to join
  avatarId: 'char_1',
  x: 400,
  y: 300
}, (response) => {
  if (response.ok) {
    console.log('Joined:', response.self.lobbyId);
    console.log('Users:', response.users);
  } else {
    console.error('Error:', response.error);
  }
});
```

**Request:**
- `lobbyId` (optional): Specific lobby to join (omit for auto-assign)
- `avatarId` (required): Avatar identifier
- `x`, `y` (optional): Spawn position

**Response:**
```json
{
  "ok": true,
  "self": {
    "userId": "uuid",
    "lobbyId": "a1b2c3d4e5f6",
    "x": 400,
    "y": 300,
    "displayName": "Alice",
    "avatarId": "char_1",
    "gender": "female"
  },
  "users": [
    {
      "userId": "uuid",
      "displayName": "Bob",
      "x": 450,
      "y": 320,
      "avatarId": "char_2",
      "gender": "male"
    }
  ]
}
```

**Errors:**
```json
{
  "error": "Complete your public profile and community rules before entering the lobby."
}
```

---

### `lobby:user_joined` (receive)

Broadcast when a user joins the lobby.

**Listen:**
```javascript
socket.on('lobby:user_joined', (data) => {
  console.log('User joined:', data.displayName);
});
```

**Data:**
```json
{
  "userId": "uuid",
  "displayName": "Alice",
  "x": 400,
  "y": 300,
  "avatarId": "char_1",
  "gender": "female",
  "lobbyId": "a1b2c3d4e5f6"
}
```

---

### `lobby:user_left` (receive)

Broadcast when a user leaves the lobby.

**Listen:**
```javascript
socket.on('lobby:user_left', (data) => {
  console.log('User left:', data.userId);
});
```

**Data:**
```json
{
  "userId": "uuid"
}
```

---

## Client Integration Examples

### React Hook for Lobby Directory

```javascript
import { useState, useEffect } from 'react';
import { socket } from './socket';

export function useLobbyDirectory() {
  const [directory, setDirectory] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Initial load
    socket.emit('lobby:directory', {}, (response) => {
      setDirectory(response);
      setLoading(false);
    });

    // Poll for updates every 10 seconds
    const interval = setInterval(() => {
      socket.emit('lobby:directory', {}, (response) => {
        setDirectory(response);
      });
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  return { directory, loading };
}
```

### Create Lobby Form

```javascript
async function createLobby(formData) {
  const response = await fetch('/api/lobby/lobbies/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getToken()}`
    },
    body: JSON.stringify({
      name: formData.name,
      vibeTag: formData.vibeTag,
      capacity: parseInt(formData.capacity) || 20,
      genderBalanceEnabled: formData.genderBalance !== false
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error);
  }

  const { lobby } = await response.json();
  
  // Auto-join the created lobby
  socket.emit('lobby:join', {
    lobbyId: lobby.lobby_id,
    avatarId: 'char_1',
    x: 400,
    y: 300
  }, (joinResponse) => {
    if (joinResponse.ok) {
      console.log('Joined your new lobby!');
    }
  });

  return lobby;
}
```

### Network Stats Widget

```javascript
function NetworkStatsWidget() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    const updateStats = () => {
      socket.emit('lobby:network_stats', {}, (data) => {
        setStats(data);
      });
    };

    updateStats();
    const interval = setInterval(updateStats, 5000); // Update every 5s

    return () => clearInterval(interval);
  }, []);

  if (!stats) return <div>Loading...</div>;

  return (
    <div className="network-stats">
      <div className="stat">
        <span className="value">{stats.total_users_online}</span>
        <span className="label">Users Online</span>
      </div>
      <div className="stat">
        <span className="value">{stats.active_lobbies}</span>
        <span className="label">Active Lobbies</span>
      </div>
    </div>
  );
}
```

---

## Rate Limits

- **Lobby creation**: 3 per user per hour
- **Socket events**: Standard rate limits apply
- **Movement**: 20 moves per second per socket
- **Chat**: 6-second slowmode

---

## Error Codes

| Code | Meaning |
|------|---------|
| 400 | Bad Request (invalid input) |
| 403 | Forbidden (not eligible, blocked) |
| 404 | Not Found (lobby doesn't exist) |
| 409 | Conflict (lobby full, user offline) |
| 429 | Too Many Requests (rate limit) |
| 500 | Internal Server Error |

---

## Best Practices

1. **Poll network stats frequently** (5-10s) for live feel
2. **Cache directory data** and refresh every 10-30s
3. **Handle full lobbies gracefully** - auto-redirect is built-in
4. **Show loading states** during lobby operations
5. **Display creator badges** for user-created lobbies
6. **Highlight recommended lobbies** in the UI
7. **Show gender balance visually** (progress bars, icons)
8. **Implement optimistic updates** for better UX
