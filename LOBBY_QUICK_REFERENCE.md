# Lobby Shards - Quick Reference Card

## 🚀 Quick Start

```bash
# 1. Run migration
cd backend && node src/db/migrate.js

# 2. Run tests
node scripts/test-lobby-shards.mjs

# 3. Restart server
npm start
```

## 📊 Key Numbers

- **Capacity**: 20 seats per lobby (default)
- **Gender Balance**: 10 male / 10 female (soft)
- **Expiry**: 15 minutes of inactivity
- **Worker Interval**: 5 minutes
- **Rate Limit**: 3 lobbies per user per hour
- **Position TTL**: 5 minutes (300 seconds)

## 🔌 REST Endpoints

```
GET    /api/lobby/directory              # Full directory + stats
GET    /api/lobby/lobbies                # List active lobbies
GET    /api/lobby/lobbies/:lobbyId       # Get specific lobby
POST   /api/lobby/lobbies/create         # Create new lobby
GET    /api/lobby/recommended            # Get recommended lobby
GET    /api/lobby/analytics              # Get analytics
POST   /api/lobby/expire-inactive        # Trigger expiry
```

## 🔄 Socket Events

```javascript
// Get directory
socket.emit('lobby:directory', {}, callback);

// Get stats (lightweight)
socket.emit('lobby:network_stats', {}, callback);

// Join lobby (existing, now with optional lobbyId)
socket.emit('lobby:join', { lobbyId, avatarId, x, y }, callback);

// Receive events
socket.on('lobby:user_joined', handler);
socket.on('lobby:user_left', handler);
```

## 💾 Database Tables

### `public_lobbies`
```
lobby_id              TEXT (unique)
name                  TEXT (nullable)
vibe_tag              TEXT (nullable)
created_by            UUID (FK to users)
capacity              INTEGER (default 20)
gender_balance_enabled BOOLEAN (default true)
is_system_generated   BOOLEAN (default false)
status                TEXT (active/full/expired)
created_at            TIMESTAMPTZ
last_active_at        TIMESTAMPTZ
expired_at            TIMESTAMPTZ (nullable)
```

### `lobby_analytics`
```
lobby_id     TEXT
user_id      UUID (FK to users)
event_type   TEXT (join/leave/create)
metadata     JSONB
created_at   TIMESTAMPTZ
```

## 🛠️ Service Functions

```javascript
import {
  createPublicLobby,
  getActiveLobbies,
  getLobbyDirectory,
  getLobbyMetadata,
  getRecommendedLobby,
  expireInactiveLobbies,
  logLobbyEvent,
  ensureLobbyInDb,
  touchLobbyActivity,
} from './modules/lobby/public-lobby.service.js';
```

## 📝 Create Lobby Example

```javascript
const lobby = await createPublicLobby({
  createdBy: userId,
  name: 'Chill Vibes',
  vibeTag: 'music',
  capacity: 20,
  genderBalanceEnabled: true,
  isSystemGenerated: false,
});
```

## 🔍 Common Queries

```sql
-- Active lobbies
SELECT COUNT(*) FROM public_lobbies WHERE status = 'active';

-- User's lobbies
SELECT * FROM public_lobbies WHERE created_by = 'user-uuid';

-- Hourly joins
SELECT DATE_TRUNC('hour', created_at) as hour, COUNT(*)
FROM lobby_analytics WHERE event_type = 'join'
GROUP BY hour ORDER BY hour DESC LIMIT 24;

-- Most popular lobbies
SELECT lobby_id, COUNT(*) as joins
FROM lobby_analytics WHERE event_type = 'join'
GROUP BY lobby_id ORDER BY joins DESC LIMIT 10;
```

## 🐛 Debugging

```bash
# Check tables exist
psql $DATABASE_URL -c "\dt public_lobbies"

# Check Redis
redis-cli ping
redis-cli SMEMBERS lobby:rooms

# Check worker logs
tail -f logs/app.log | grep lobby-expiry-worker

# Run tests
node scripts/test-lobby-shards.mjs
```

## ⚡ Performance Tips

1. **Cache directory data** - refresh every 10-30s
2. **Poll stats frequently** - every 5-10s for live feel
3. **Use Redis for real-time** - occupancy, positions
4. **Use DB for metadata** - names, creators, analytics
5. **Index analytics** - by lobby_id, user_id, created_at

## 🔐 Security

- All endpoints require authentication
- Rate limit: 3 lobbies per user per hour
- Block system applies to lobby interactions
- Report system available for moderation

## 📈 Monitoring

```javascript
// Network stats
socket.emit('lobby:network_stats', {}, (stats) => {
  console.log(stats.total_users_online);
  console.log(stats.active_lobbies);
});

// Analytics
const analytics = await getLobbyAnalytics({
  lobbyId: 'optional',
  startDate: new Date('2026-05-01'),
  endDate: new Date('2026-05-31'),
});
```

## 🎨 UI Components Needed

- [ ] Lobby Directory Panel
- [ ] Create Lobby Dialog
- [ ] Lobby Card Component
- [ ] Network Stats Widget
- [ ] Join Transition Modal
- [ ] Gender Balance Indicator

## 🔄 Lobby Lifecycle

```
Created (active)
  ↓
Users join
  ↓
Reaches capacity (full)
  ↓
Users leave
  ↓
Empty for 15 min (expired)
```

## 🎯 Business Rules

### Gender Balance
- Target: 10/10 male/female
- Soft enforcement (allows overflow)
- "Other" doesn't count toward buckets

### Auto-Scaling
- New shard created when all full
- Empty shards expire after 15 min
- System-generated shards auto-recycled

### Placement Priority
1. Friend's lobby (if space)
2. Busiest non-full lobby
3. Gender-balanced lobby
4. Create new shard

## 📦 Response Formats

### Directory Response
```json
{
  "lobbies": [{
    "lobby_id": "abc123",
    "name": "Chill Vibes",
    "current_occupancy": 14,
    "capacity": 20,
    "is_full": false,
    "available_seats": 6,
    "gender_breakdown": { "male": 7, "female": 6, "other": 1 }
  }],
  "network_stats": {
    "total_users_online": 58,
    "total_lobbies": 3,
    "active_lobbies": 3
  }
}
```

### Create Response
```json
{
  "lobby": {
    "lobby_id": "xyz789",
    "name": "Late Night Crew",
    "capacity": 20,
    "status": "active",
    "created_at": "2026-05-27T10:00:00Z"
  }
}
```

## ⚠️ Error Codes

| Code | Meaning |
|------|---------|
| 400  | Invalid input |
| 403  | Not eligible / blocked |
| 404  | Lobby not found |
| 429  | Rate limit exceeded |
| 500  | Server error |

## 🔧 Configuration

```javascript
// In public-lobby.service.js
const LOBBY_EXPIRY_MINUTES = 15;
const MAX_LOBBY_NAME_LENGTH = 50;
const MAX_VIBE_TAG_LENGTH = 30;

// In lobby-expiry-worker.js
const EXPIRY_CHECK_INTERVAL_MS = 5 * 60 * 1000;

// In lobby-handlers.js
const LOBBY_MAX_USERS = 20;
const LOBBY_TARGET_MALE = 10;
const LOBBY_TARGET_FEMALE = 10;
const POSITION_TTL = 300;
```

## 📚 Documentation Files

- `LOBBY_SHARDS_IMPLEMENTATION.md` - Full technical docs
- `LOBBY_API_REFERENCE.md` - API endpoints & examples
- `LOBBY_MIGRATION_GUIDE.md` - Migration steps
- `LOBBY_SHARDS_SUMMARY.md` - High-level overview
- `LOBBY_QUICK_REFERENCE.md` - This file

## ✅ Checklist

### Deployment
- [ ] Run migration
- [ ] Run tests (8/8 pass)
- [ ] Restart server
- [ ] Verify worker started
- [ ] Test API endpoints
- [ ] Test socket events
- [ ] Monitor for 24h

### Development
- [ ] Read implementation docs
- [ ] Understand API reference
- [ ] Review service functions
- [ ] Check database schema
- [ ] Test locally
- [ ] Write UI components

## 🆘 Common Issues

**Migration fails**: Check DB permissions, connection string  
**Tests fail**: Ensure Redis running, DB connected  
**Worker not starting**: Check import in socket.js  
**API 404**: Restart server, check routes registered  
**Empty directory**: Create a lobby or join one  
**Expiry not working**: Check worker logs, verify interval  

## 🎓 Learning Path

1. Read `LOBBY_SHARDS_SUMMARY.md` (overview)
2. Read `LOBBY_API_REFERENCE.md` (API details)
3. Run `test-lobby-shards.mjs` (hands-on)
4. Review `public-lobby.service.js` (implementation)
5. Build UI components (practice)

---

**Quick Links**:
- Test Suite: `backend/scripts/test-lobby-shards.mjs`
- Service: `backend/src/modules/lobby/public-lobby.service.js`
- Routes: `backend/src/modules/lobby/lobby.routes.js`
- Worker: `backend/src/modules/lobby/lobby-expiry-worker.js`
- Schema: `backend/src/db/schema.sql`
