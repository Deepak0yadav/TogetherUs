# Lobby Shards Migration Guide

## Prerequisites

- PostgreSQL database running
- Redis server running
- Node.js environment configured
- Database connection string in `.env`

## Step 1: Backup Database

Before running any migrations, create a backup:

```bash
# Using pg_dump
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d_%H%M%S).sql

# Or using psql
psql $DATABASE_URL -c "\copy (SELECT * FROM public_profiles) TO 'profiles_backup.csv' CSV HEADER"
```

## Step 2: Run Database Migration

The migration adds two new tables and their indexes.

```bash
cd backend
node src/db/migrate.js
```

**Expected output:**
```
Running migration...
✓ Created table: public_lobbies
✓ Created table: lobby_analytics
✓ Created indexes
Migration completed successfully
```

**What gets created:**

1. **`public_lobbies` table**:
   - Stores lobby metadata (name, capacity, creator, status)
   - Tracks activity timestamps for expiry
   - Supports both system-generated and user-created lobbies

2. **`lobby_analytics` table**:
   - Logs join/leave/create events
   - Enables analytics and reporting
   - Stores metadata as JSONB for flexibility

3. **Indexes**:
   - `idx_public_lobbies_status` - Fast status filtering
   - `idx_public_lobbies_created_by` - User's lobbies lookup
   - `idx_public_lobbies_last_active` - Expiry queries
   - `idx_public_lobbies_lobby_id` - Primary lookup
   - `idx_lobby_analytics_lobby_id` - Analytics by lobby
   - `idx_lobby_analytics_user_id` - Analytics by user
   - `idx_lobby_analytics_event_type` - Event filtering
   - `idx_lobby_analytics_created_at` - Time-based queries

## Step 3: Verify Migration

Check that tables were created:

```bash
psql $DATABASE_URL -c "\dt public_lobbies"
psql $DATABASE_URL -c "\dt lobby_analytics"
```

Check table structure:

```bash
psql $DATABASE_URL -c "\d public_lobbies"
```

Expected columns:
- id (UUID, primary key)
- lobby_id (TEXT, unique)
- name (TEXT, nullable)
- vibe_tag (TEXT, nullable)
- created_by (UUID, foreign key to users)
- capacity (INTEGER, default 20)
- gender_balance_enabled (BOOLEAN, default true)
- is_system_generated (BOOLEAN, default false)
- status (TEXT, check constraint)
- created_at (TIMESTAMPTZ)
- last_active_at (TIMESTAMPTZ)
- expired_at (TIMESTAMPTZ, nullable)

## Step 4: Test the Implementation

Run the test suite:

```bash
cd backend
node scripts/test-lobby-shards.mjs
```

**Expected output:**
```
╔════════════════════════════════════════════╗
║  Public Lobby Shards - Test Suite         ║
╚════════════════════════════════════════════╝

=== Testing Database Schema ===
✓ Tables found: public_lobbies, lobby_analytics

=== Testing Lobby Creation ===
✓ Created lobby: { id: 'a1b2c3...', name: 'Test Lobby', ... }
✓ Lobby retrieved from database

=== Testing Get Active Lobbies ===
✓ Found 1 active lobbies

=== Testing Lobby Directory ===
✓ Directory retrieved
  Network stats: { total_users: 0, total_lobbies: 1, ... }

=== Testing Recommended Lobby ===
✓ Recommended lobby found: { id: 'a1b2c3...', ... }

=== Testing Analytics ===
✓ Logged test events
✓ Analytics query results: [ { event_type: 'join', count: '1' } ]
✓ Cleaned up test events

=== Testing Redis Integration ===
✓ Redis connected
✓ Found 0 lobby rooms in Redis

=== Testing Lobby Expiry ===
✓ Created test lobby for expiry: x7y8z9...
✓ Set lobby as inactive (20 minutes ago)
✓ Expiry ran: { system: 0, user: 1 }
✓ Lobby correctly marked as expired
✓ Cleaned up test lobby

=== Cleanup ===
✓ Cleaned up 1 test lobbies

╔════════════════════════════════════════════╗
║  Test Results                              ║
╚════════════════════════════════════════════╝
  ✓ schema          PASS
  ✓ create          PASS
  ✓ list            PASS
  ✓ directory       PASS
  ✓ recommended     PASS
  ✓ analytics       PASS
  ✓ redis           PASS
  ✓ expiry          PASS

  Total: 8/8 tests passed

✅ All tests passed!
```

## Step 5: Restart Backend Server

The backend needs to be restarted to:
1. Load the new service modules
2. Register new API routes
3. Start the lobby expiry worker

```bash
# Stop the current server (Ctrl+C)

# Start the server
cd backend
npm start
```

**Look for these log messages:**
```
[lobby-expiry-worker] Starting lobby expiry worker
Server running on port 3000
```

## Step 6: Verify API Endpoints

Test the new endpoints:

```bash
# Get directory (requires auth token)
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:3000/api/lobby/directory

# Get network stats via socket
# (Use a Socket.IO client or browser console)
socket.emit('lobby:network_stats', {}, console.log);
```

## Step 7: Monitor Background Worker

The expiry worker runs every 5 minutes. Check logs:

```bash
# Look for expiry messages
tail -f logs/app.log | grep lobby-expiry-worker
```

Expected output every 5 minutes:
```
[lobby-expiry-worker] Expired 2 system lobbies and 1 user lobbies
```

Or if no lobbies expired:
```
(no output - worker runs silently)
```

## Rollback Procedure

If you need to rollback the migration:

```sql
-- Drop tables (this will delete all lobby data!)
DROP TABLE IF EXISTS lobby_analytics CASCADE;
DROP TABLE IF EXISTS public_lobbies CASCADE;

-- Restore from backup
psql $DATABASE_URL < backup_YYYYMMDD_HHMMSS.sql
```

**Warning**: This will delete all lobby data. Only use if necessary.

## Post-Migration Checklist

- [ ] Database tables created successfully
- [ ] Indexes created (check with `\di` in psql)
- [ ] Test suite passes (8/8 tests)
- [ ] Backend server restarted
- [ ] Expiry worker started (check logs)
- [ ] API endpoints responding
- [ ] Socket events working
- [ ] Redis integration working
- [ ] No errors in server logs

## Troubleshooting

### Migration fails with "relation already exists"

The tables already exist. Either:
1. Drop them manually and re-run migration
2. Skip migration (tables are already created)

```sql
-- Check if tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('public_lobbies', 'lobby_analytics');
```

### Test suite fails on "schema" test

The migration didn't run successfully. Check:
1. Database connection string is correct
2. User has CREATE TABLE permissions
3. No syntax errors in schema.sql

### Expiry worker not starting

Check:
1. `startLobbyExpiryWorker()` is called in `socket.js`
2. No import errors in the module
3. Server logs for error messages

### Redis connection errors

Ensure Redis is running:
```bash
redis-cli ping
# Should return: PONG
```

Check Redis URL in `.env`:
```
REDIS_URL=redis://localhost:6379
```

### API endpoints return 404

Check:
1. Routes are registered in `app.js`
2. Server was restarted after code changes
3. Correct base path: `/api/lobby/...`

## Performance Considerations

### Database Indexes

The migration creates 8 indexes. Monitor query performance:

```sql
-- Check index usage
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE tablename IN ('public_lobbies', 'lobby_analytics')
ORDER BY idx_scan DESC;
```

### Redis Memory

Monitor Redis memory usage as lobbies scale:

```bash
redis-cli info memory
```

Expected memory per lobby:
- Metadata: ~1 KB
- 20 users × 500 bytes = ~10 KB per full lobby
- Total: ~11 KB per active lobby

### Background Worker

The expiry worker runs every 5 minutes. Adjust if needed:

```javascript
// In lobby-expiry-worker.js
const EXPIRY_CHECK_INTERVAL_MS = 5 * 60 * 1000; // Change this
```

## Data Retention

### Analytics Data

Analytics events are stored indefinitely. Consider archiving:

```sql
-- Archive old analytics (older than 90 days)
CREATE TABLE lobby_analytics_archive AS
SELECT * FROM lobby_analytics
WHERE created_at < NOW() - INTERVAL '90 days';

DELETE FROM lobby_analytics
WHERE created_at < NOW() - INTERVAL '90 days';
```

### Expired Lobbies

Expired lobbies are kept for analytics. Clean up periodically:

```sql
-- Delete expired lobbies older than 30 days
DELETE FROM public_lobbies
WHERE status = 'expired'
AND expired_at < NOW() - INTERVAL '30 days';
```

## Monitoring Queries

### Active Lobbies Count

```sql
SELECT COUNT(*) FROM public_lobbies WHERE status = 'active';
```

### User-Created vs System Lobbies

```sql
SELECT 
  is_system_generated,
  COUNT(*) as count,
  AVG(capacity) as avg_capacity
FROM public_lobbies
WHERE status = 'active'
GROUP BY is_system_generated;
```

### Most Active Lobbies

```sql
SELECT 
  pl.lobby_id,
  pl.name,
  COUNT(la.id) as event_count
FROM public_lobbies pl
LEFT JOIN lobby_analytics la ON la.lobby_id = pl.lobby_id
WHERE pl.status = 'active'
GROUP BY pl.lobby_id, pl.name
ORDER BY event_count DESC
LIMIT 10;
```

### Hourly Join Rate

```sql
SELECT 
  DATE_TRUNC('hour', created_at) as hour,
  COUNT(*) as joins
FROM lobby_analytics
WHERE event_type = 'join'
AND created_at > NOW() - INTERVAL '24 hours'
GROUP BY hour
ORDER BY hour DESC;
```

## Next Steps

After successful migration:

1. **Monitor for 24 hours**: Watch logs, check for errors
2. **Gather metrics**: Track lobby creation, join rates, expiry
3. **Tune parameters**: Adjust expiry time, capacity limits
4. **Build UI**: Implement lobby directory, create lobby form
5. **Add features**: Search, filters, lobby themes

## Support

If you encounter issues:

1. Check server logs: `tail -f logs/app.log`
2. Check database logs: `psql $DATABASE_URL -c "SELECT * FROM pg_stat_activity"`
3. Check Redis: `redis-cli monitor`
4. Run test suite: `node scripts/test-lobby-shards.mjs`
5. Review implementation docs: `LOBBY_SHARDS_IMPLEMENTATION.md`
