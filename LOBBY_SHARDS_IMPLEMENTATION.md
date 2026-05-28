# Public Lobby Shards Implementation

## Overview

This implementation adds a public lobby system with auto-scaling shards, gender balance, network activity tracking, and user-created lobbies. All lobbies are public and discoverable.

## Features Implemented

### 1. **Database Schema** (`backend/src/db/schema.sql`)

Added two new tables:

- **`public_lobbies`**: Tracks lobby metadata
  - `lobby_id`: Unique identifier for each shard
  - `name`: Optional user-provided name
  - `vibe_tag`: Optional mood/theme tag
  - `created_by`: User who created the lobby (NULL for system-generated)
  - `capacity`: Max users (default 20)
  - `gender_balance_enabled`: Whether to enforce 10/10 balance
  - `is_system_generated`: TRUE for auto-created shards
  - `status`: 'active', 'full', or 'expired'
  - `last_active_at`: Timestamp for expiry tracking

- **`lobby_analytics`**: Event tracking
  - `lobby_id`: Which lobby
  - `user_id`: Which user
  - `event_type`: 'join', 'leave', or 'create'
  - `metadata`: JSON with additional context

### 2. **Backend Service** (`backend/src/modules/lobby/public-lobby.service.js`)

Core functions:

- **`createPublicLobby()`**: Create user or system lobbies
- **`getActiveLobbies()`**: List all active lobbies with real-time occupancy
- **`getLobbyDirectory()`**: Full directory with network stats
- **`getLobbyGenderBreakdown()`**: Get male/female/other counts per lobby
- **`getRecommendedLobby()`**: Smart placement (busiest non-full, gender-balanced)
- **`expireInactiveLobbies()`**: Clean up empty lobbies after 15 minutes
- **`logLobbyEvent()`**: Track analytics events
- **`ensureLobbyInDb()`**: Auto-create DB records for system shards

### 3. **REST API Endpoints** (`backend/src/modules/lobby/lobby.routes.js`)

New routes under `/api/lobby`:

- **`GET /directory`**: Full lobby directory with network stats
  ```json
  {
    "lobbies": [
      {
        "lobby_id": "a1b2c3d4e5f6",
        "name": "Chill Vibes",
        "vibe_tag": "music",
        "created_by": "uuid",
        "creator_name": "Alice",
        "capacity": 20,
        "current_occupancy": 14,
        "is_full": false,
        "available_seats": 6,
        "gender_breakdown": { "male": 7, "female": 6, "other": 1 },
        "status": "active",
        "created_at": "2026-05-27T10:00:00Z",
        "last_active_at": "2026-05-27T10:30:00Z"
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

- **`GET /lobbies`**: List all active lobbies (lighter weight)
- **`GET /lobbies/:lobbyId`**: Get specific lobby metadata
- **`POST /lobbies/create`**: Create a new public lobby
  ```json
  {
    "name": "Late Night Hangout",
    "vibeTag": "gaming",
    "capacity": 20,
    "genderBalanceEnabled": true
  }
  ```
  Rate limit: 3 lobbies per user per hour

- **`GET /recommended`**: Get recommended lobby for current user
- **`GET /analytics`**: Get lobby analytics (creator or admin only)
- **`POST /expire-inactive`**: Manually trigger expiry (admin/cron)

### 4. **Socket.IO Events** (`backend/src/modules/lobby/lobby-handlers.js`)

New real-time events:

- **`lobby:directory`**: Get full directory (same as REST endpoint)
  ```javascript
  socket.emit('lobby:directory', {}, (response) => {
    console.log(response.lobbies, response.network_stats);
  });
  ```

- **`lobby:network_stats`**: Lightweight stats for frequent polling
  ```javascript
  socket.emit('lobby:network_stats', {}, (stats) => {
    console.log(stats.total_users_online); // 58
  });
  ```

### 5. **Background Worker** (`backend/src/modules/lobby/lobby-expiry-worker.js`)

- Runs every 5 minutes
- Expires lobbies empty for >15 minutes
- Removes from Redis and marks as 'expired' in DB
- Logs count of expired system vs user lobbies

### 6. **Integration Points**

Updated files:

- **`backend/src/modules/lobby/lobby-handlers.js`**:
  - Added `ensureLobbyInDb()` call on join
  - Added `touchLobbyActivity()` to update last_active_at
  - Added `logLobbyEvent()` for join/leave tracking
  - Added socket events for directory and stats

- **`backend/src/socket.js`**:
  - Imported and started `startLobbyExpiryWorker()`

## User Flows

### Auto-Join Flow (Default)

1. User clicks "Enter Lobby"
2. System calls `assignLobby()` which:
   - Finds busiest non-full shard with gender balance
   - Creates new shard if all are full
   - Places user in recommended shard
3. User sees lobby with other users
4. Network stats show "58 users online, 3 lobbies active"

### Browse & Pick Flow

1. User opens lobby directory
2. Sees list: `[Lobby 1 - 20/20] [Lobby 2 - 14/20] [Chill Vibes - 8/20]`
3. Clicks "Join" on "Chill Vibes"
4. System places them in that specific shard

### Create Lobby Flow

1. User clicks "Create Lobby"
2. Fills form:
   - Name: "Late Night Crew" (optional)
   - Vibe: "gaming" (optional)
   - Capacity: 20 (default)
   - Gender balance: ON (default)
3. System creates public lobby
4. User auto-joins as first member
5. Lobby appears in directory for others to join

### Full Lobby Behavior

1. User tries to join full lobby (20/20)
2. System automatically redirects to next available shard
3. Toast shows: "Lobby full — placing you in Lobby #4 (14/20)"
4. User seamlessly joins alternative lobby

## Business Rules

### Gender Balance (Soft Enforcement)

- Target: 10 male / 10 female per 20-seat lobby
- If male bucket full (10/10), place in next shard
- If female bucket full (10/10), place in next shard
- "Other" gender doesn't count toward either bucket
- Allow overflow if lobby <75% full (graceful degradation)

### Lobby Expiry

- Empty lobbies expire after 15 minutes of inactivity
- System-generated lobbies: auto-recycled
- User-created lobbies: marked expired, preserved for analytics
- Background worker runs every 5 minutes

### Rate Limits

- Lobby creation: 3 per user per hour
- Movement: 20 moves per second per socket
- Chat: 6-second slowmode (existing)

## Analytics & Metrics

Track via `lobby_analytics` table:

- **Total lobbies created**: System vs user-created
- **Occupancy trends**: Average users per lobby over time
- **Join/leave patterns**: Peak hours, churn rate
- **Gender distribution**: Balance effectiveness
- **User engagement**: Time in lobby, invites sent

Query examples:

```sql
-- Lobbies created in last 24h
SELECT COUNT(*) FROM lobby_analytics 
WHERE event_type = 'create' 
AND created_at > NOW() - INTERVAL '24 hours';

-- Average occupancy per lobby
SELECT lobby_id, COUNT(*) as joins
FROM lobby_analytics
WHERE event_type = 'join'
GROUP BY lobby_id;
```

## Moderation & Safety

Existing systems apply:

- **Block system**: Blocked users filtered from snapshots
- **Report system**: Users can report others
- **Rate limiting**: Prevents spam/abuse
- **Session tracking**: Monitor time spent

Future enhancements:

- Lobby-level moderation flags
- Auto-scan for abuse patterns
- Temporary lobby locks by moderators

## Monetization Hooks

Potential premium features:

- **Priority placement**: Premium users join busiest lobbies first
- **Reserved names**: Premium users can reserve lobby names
- **Custom capacity**: Premium users can create 30+ seat lobbies
- **Cosmetic badges**: Show premium status in directory
- **Analytics access**: Creators see detailed stats for their lobbies

## Edge Cases Handled

1. **Race condition on last slot**: Redis atomic operations prevent overfill
2. **Stale lobby counts**: Real-time Redis queries ensure accuracy
3. **Reconnect/refresh**: User rejoins same shard, position restored
4. **Multiple tabs**: Only one socket per user counts toward occupancy
5. **Network drop**: Position preserved for 5 minutes (POSITION_TTL)
6. **Empty shard cleanup**: Background worker removes after 15 min
7. **Gender balance overflow**: Gracefully allows imbalance if needed

## Testing Checklist

### Backend Tests

- [ ] Create system-generated lobby
- [ ] Create user lobby with name/vibe
- [ ] Rate limit: 4th lobby creation fails
- [ ] Get directory with accurate occupancy
- [ ] Get recommended lobby (gender-balanced)
- [ ] Join specific lobby by ID
- [ ] Auto-redirect when lobby full
- [ ] Expire empty lobbies after 15 min
- [ ] Analytics tracking (join/leave/create)
- [ ] Gender breakdown calculation

### Socket Tests

- [ ] `lobby:directory` returns full data
- [ ] `lobby:network_stats` returns counts
- [ ] Real-time occupancy updates
- [ ] Join event logs to analytics
- [ ] Leave event logs to analytics

### Integration Tests

- [ ] User joins auto-assigned shard
- [ ] User creates lobby and joins
- [ ] User browses directory and picks lobby
- [ ] Full lobby redirects to alternative
- [ ] Reconnect restores position
- [ ] Background worker expires lobbies

## Migration Steps

1. **Run database migration**:
   ```bash
   cd backend
   node src/db/migrate.js
   ```

2. **Restart backend server**:
   - Worker starts automatically
   - Existing lobbies auto-registered in DB

3. **Verify**:
   ```bash
   # Check tables created
   psql $DATABASE_URL -c "\dt public_lobbies"
   
   # Check worker running
   # Look for: "[lobby-expiry-worker] Starting lobby expiry worker"
   ```

## API Examples

### Create a Lobby

```javascript
const response = await fetch('/api/lobby/lobbies/create', {
  method: 'POST',
  headers: { 
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  },
  body: JSON.stringify({
    name: 'Chill Vibes',
    vibeTag: 'music',
    capacity: 20,
    genderBalanceEnabled: true
  })
});

const { lobby } = await response.json();
console.log(lobby.lobby_id); // "a1b2c3d4e5f6"
```

### Get Directory

```javascript
const response = await fetch('/api/lobby/directory', {
  headers: { 'Authorization': `Bearer ${token}` }
});

const { lobbies, network_stats } = await response.json();
console.log(`${network_stats.total_users_online} users online`);
```

### Join Specific Lobby (Socket)

```javascript
socket.emit('lobby:join', {
  lobbyId: 'a1b2c3d4e5f6',
  avatarId: 'char_1',
  x: 400,
  y: 300
}, (response) => {
  if (response.ok) {
    console.log('Joined lobby:', response.self.lobbyId);
  }
});
```

## Performance Considerations

- **Redis**: All real-time data (positions, occupancy)
- **PostgreSQL**: Metadata and analytics only
- **Indexes**: Added on lobby_id, status, last_active_at
- **TTLs**: Position data expires after 5 minutes
- **Pagination**: Directory endpoint supports pagination (future)

## Future Enhancements

1. **Lobby themes**: Visual customization per lobby
2. **Scheduled lobbies**: Create lobbies for future times
3. **Private lobbies**: Invite-only mode (currently all public)
4. **Lobby chat rooms**: Persistent chat per lobby
5. **Lobby events**: Host mini-events within lobbies
6. **Lobby leaderboards**: Most active, most popular
7. **Lobby search**: Filter by vibe, occupancy, creator
8. **Lobby notifications**: Alert when friends join a lobby

## Files Changed/Created

### Created
- `backend/src/modules/lobby/public-lobby.service.js` (370 lines)
- `backend/src/modules/lobby/lobby-expiry-worker.js` (50 lines)
- `LOBBY_SHARDS_IMPLEMENTATION.md` (this file)

### Modified
- `backend/src/db/schema.sql` (added 2 tables, 8 indexes)
- `backend/src/modules/lobby/lobby-handlers.js` (added 3 socket events, analytics tracking)
- `backend/src/modules/lobby/lobby.routes.js` (added 7 REST endpoints)
- `backend/src/socket.js` (started expiry worker)

## Summary

This implementation provides a complete public lobby system with:

✅ Auto-scaling shards (20 seats each)  
✅ Gender balance (10/10 soft enforcement)  
✅ User-created public lobbies  
✅ Real-time network activity stats  
✅ Lobby directory with occupancy  
✅ Smart placement algorithm  
✅ Auto-expiry of empty lobbies  
✅ Analytics tracking  
✅ REST + Socket.IO APIs  
✅ Background worker  
✅ Edge case handling  

All lobbies are public and discoverable. No private-only creation mode.
