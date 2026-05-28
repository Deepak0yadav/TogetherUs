# Lobby System Capacity Analysis

## TL;DR - Maximum Capacity

**Current Configuration:**
- **Single Server**: ~2,000-5,000 concurrent users
- **With Redis Cluster**: ~10,000-20,000 concurrent users
- **Multi-Server (Horizontal Scaling)**: ~100,000+ concurrent users

## Detailed Breakdown

### Per-Lobby Capacity

**Single Lobby (20 seats):**
- Redis memory: ~11 KB
  - Metadata: ~1 KB
  - 20 users × 500 bytes position data = ~10 KB
- Socket.IO room overhead: ~2 KB
- **Total per lobby**: ~13 KB

**100 Active Lobbies:**
- Redis: 1.3 MB
- Socket.IO: 200 KB
- **Total**: ~1.5 MB

**1,000 Active Lobbies (20,000 users):**
- Redis: 13 MB
- Socket.IO: 2 MB
- **Total**: ~15 MB

### Single Server Limits

#### Node.js Process
- **Memory limit**: 4 GB (default, can increase to 8-16 GB)
- **CPU**: Single-threaded event loop
- **Socket.IO connections**: ~10,000 concurrent (with tuning)

#### Bottlenecks
1. **Socket.IO connections**: ~5,000-10,000 per process
2. **Event loop**: Movement updates, snapshots, broadcasts
3. **Memory**: Position data, socket state, user sessions

#### Realistic Single Server Capacity
```
Conservative: 2,000 concurrent users (100 lobbies)
Optimistic:   5,000 concurrent users (250 lobbies)
Maximum:      10,000 concurrent users (500 lobbies) with tuning
```

### Redis Capacity

#### Memory Usage
```
Per user position data: 500 bytes
Per lobby metadata:     1 KB

1,000 users:    500 KB
10,000 users:   5 MB
100,000 users:  50 MB
1,000,000 users: 500 MB
```

#### Redis Limits
- **Single instance**: 256 GB RAM (AWS ElastiCache)
- **Theoretical max users**: ~500 million (memory only)
- **Practical limit**: ~10 million concurrent users per instance
- **With Redis Cluster**: Unlimited (horizontal scaling)

**Redis is NOT the bottleneck.**

### PostgreSQL Capacity

#### Write Load
```
Per user join:  2 writes (lobby metadata + analytics)
Per user leave: 1 write (analytics)

1,000 joins/min:  2,000 writes/min = 33 writes/sec
10,000 joins/min: 20,000 writes/min = 333 writes/sec
```

#### Database Limits
- **PostgreSQL**: 10,000+ writes/sec (properly indexed)
- **Connection pool**: 100-500 connections
- **Read replicas**: Scale reads infinitely

**PostgreSQL is NOT the bottleneck.**

### Network Bandwidth

#### Per User
```
Position updates: 20/sec × 100 bytes = 2 KB/sec
Snapshot (join):  20 users × 500 bytes = 10 KB
Chat messages:    ~1 KB/message (slowmode: 1 per 6s)

Average per user: 3-5 KB/sec
Peak per user:    10-15 KB/sec
```

#### Server Bandwidth
```
1,000 users:   3-5 MB/sec   (24-40 Mbps)
5,000 users:   15-25 MB/sec (120-200 Mbps)
10,000 users:  30-50 MB/sec (240-400 Mbps)
```

**1 Gbps network**: ~20,000 users max
**10 Gbps network**: ~200,000 users max

### CPU Usage

#### Per User Operations
- Position updates: ~0.1ms CPU
- Snapshot generation: ~5ms CPU
- Movement broadcast: ~0.5ms CPU per recipient

#### Server CPU
```
1,000 users:  ~20% CPU (4-core server)
5,000 users:  ~60% CPU (4-core server)
10,000 users: ~100% CPU (4-core server) - MAXED OUT
```

**CPU is the PRIMARY bottleneck for single server.**

## Scaling Strategies

### Vertical Scaling (Single Server)

**Current → Optimized Single Server:**
```
Hardware:
- 8-core CPU (from 4-core)
- 16 GB RAM (from 8 GB)
- 10 Gbps network (from 1 Gbps)

Capacity: 2,000 → 10,000 concurrent users
Cost: $200/month → $800/month (AWS c6i.2xlarge)
```

**Optimizations:**
1. Enable Node.js clustering (8 workers)
2. Increase Socket.IO transports
3. Optimize Redis pipelining
4. Add Redis connection pooling
5. Enable gzip compression

### Horizontal Scaling (Multi-Server)

**Architecture:**
```
Load Balancer (sticky sessions)
    ↓
Backend Server 1 (5,000 users)
Backend Server 2 (5,000 users)
Backend Server 3 (5,000 users)
    ↓
Redis Cluster (shared state)
    ↓
PostgreSQL (shared database)
```

**Capacity per configuration:**
```
2 servers:  10,000 users
5 servers:  25,000 users
10 servers: 50,000 users
20 servers: 100,000 users
```

**Already Implemented:**
- ✅ Redis adapter for Socket.IO (cross-server events)
- ✅ Stateless backend (no local state)
- ✅ Shared Redis for positions
- ✅ Shared PostgreSQL for metadata

**What's needed:**
- Load balancer with sticky sessions (NGINX/AWS ALB)
- Multiple backend instances
- Redis Cluster (optional, for >50k users)

### Geographic Scaling (Multi-Region)

**For global users:**
```
US-East Region:  20,000 users
EU-West Region:  20,000 users
Asia Region:     20,000 users

Total: 60,000 concurrent users
```

**Benefits:**
- Lower latency (<50ms)
- Regional data compliance
- Disaster recovery

**Complexity:**
- Cross-region Redis replication
- Database replication
- CDN for static assets

## Real-World Capacity Estimates

### Current Setup (Single Server)
```
Conservative: 2,000 concurrent users
- 100 active lobbies
- ~40% CPU usage
- ~2 GB RAM
- ~20 Mbps bandwidth
```

### Optimized Single Server
```
Realistic: 5,000 concurrent users
- 250 active lobbies
- ~80% CPU usage
- ~4 GB RAM
- ~50 Mbps bandwidth

Cost: ~$400/month (AWS c6i.xlarge)
```

### Small Multi-Server (2-3 servers)
```
Capacity: 10,000-15,000 concurrent users
- 500-750 active lobbies
- 2-3 backend servers
- 1 Redis instance
- 1 PostgreSQL instance

Cost: ~$1,200/month
```

### Medium Multi-Server (5-10 servers)
```
Capacity: 25,000-50,000 concurrent users
- 1,250-2,500 active lobbies
- 5-10 backend servers
- Redis Cluster (3 nodes)
- PostgreSQL with read replicas

Cost: ~$3,000-5,000/month
```

### Large Multi-Server (20+ servers)
```
Capacity: 100,000+ concurrent users
- 5,000+ active lobbies
- 20+ backend servers
- Redis Cluster (6+ nodes)
- PostgreSQL cluster with replicas
- Multi-region deployment

Cost: ~$10,000-20,000/month
```

## Bottleneck Analysis

### Current Bottlenecks (Priority Order)

1. **CPU (Event Loop)** ⚠️ PRIMARY
   - Movement updates (20/sec per user)
   - Snapshot broadcasts
   - JSON serialization/deserialization
   - **Solution**: Horizontal scaling, clustering

2. **Socket.IO Connections** ⚠️ SECONDARY
   - ~10,000 connections per process
   - Memory per connection: ~10 KB
   - **Solution**: Multiple processes, load balancing

3. **Network Bandwidth** ⚠️ TERTIARY
   - ~5 KB/sec per user
   - 1 Gbps = ~20,000 users
   - **Solution**: 10 Gbps network, CDN

4. **Redis** ✅ NOT A BOTTLENECK
   - Can handle millions of users
   - ~50 MB per 100k users
   - **Solution**: Already sufficient

5. **PostgreSQL** ✅ NOT A BOTTLENECK
   - Writes are infrequent (join/leave only)
   - Reads are cached in Redis
   - **Solution**: Already sufficient

## Performance Optimizations

### Immediate (No Code Changes)
1. **Increase Node.js memory**: `--max-old-space-size=8192`
2. **Enable compression**: gzip for Socket.IO
3. **Tune Redis**: `maxmemory-policy allkeys-lru`
4. **Database indexes**: Already implemented ✅

### Short-term (Minor Code Changes)
1. **Implement clustering**: Use Node.js cluster module
2. **Batch updates**: Group position updates (10ms window)
3. **Lazy snapshots**: Only send visible users (viewport)
4. **Throttle broadcasts**: Reduce update frequency to 10/sec

### Long-term (Architecture Changes)
1. **Horizontal scaling**: Multiple backend servers
2. **Redis Cluster**: Shard data across nodes
3. **CDN**: Offload static assets
4. **WebRTC**: Peer-to-peer for voice/video

## Cost Analysis

### Per-User Cost (Monthly)

**Single Server (2,000 users):**
```
Server: $200/month
Redis: $50/month
Database: $100/month
Total: $350/month

Cost per user: $0.175/month
```

**Multi-Server (20,000 users):**
```
Servers (4×): $800/month
Redis Cluster: $300/month
Database: $200/month
Load Balancer: $50/month
Total: $1,350/month

Cost per user: $0.068/month
```

**Large Scale (100,000 users):**
```
Servers (20×): $4,000/month
Redis Cluster: $1,000/month
Database Cluster: $1,000/month
Load Balancer: $100/month
Monitoring: $200/month
Total: $6,300/month

Cost per user: $0.063/month
```

**Economies of scale**: Cost per user decreases as you scale.

## Monitoring & Alerts

### Key Metrics to Track

1. **Concurrent Users**
   - Current: Socket.IO connection count
   - Target: <80% of capacity

2. **CPU Usage**
   - Current: Process CPU %
   - Alert: >80%

3. **Memory Usage**
   - Current: Process RSS
   - Alert: >80% of limit

4. **Redis Memory**
   - Current: `INFO memory`
   - Alert: >70% of maxmemory

5. **Event Loop Lag**
   - Current: `process.hrtime()`
   - Alert: >100ms

6. **Socket.IO Latency**
   - Current: Ping/pong time
   - Alert: >200ms

### Scaling Triggers

**Scale Up (Add Server) When:**
- CPU >80% for 5 minutes
- Socket connections >8,000
- Event loop lag >100ms
- Response time >500ms

**Scale Down (Remove Server) When:**
- CPU <30% for 30 minutes
- Socket connections <2,000
- Cost optimization needed

## Recommendations

### For 0-5,000 Users (Current)
✅ **Single optimized server is sufficient**
- 4-8 core CPU
- 8-16 GB RAM
- 1 Gbps network
- Cost: ~$400/month

### For 5,000-20,000 Users
✅ **Horizontal scaling (2-4 servers)**
- Load balancer with sticky sessions
- Redis adapter (already implemented)
- 2-4 backend servers
- Cost: ~$1,500/month

### For 20,000-100,000 Users
✅ **Multi-server cluster**
- 5-20 backend servers
- Redis Cluster
- PostgreSQL read replicas
- Multi-region deployment
- Cost: ~$5,000-15,000/month

### For 100,000+ Users
✅ **Enterprise architecture**
- 20+ backend servers
- Redis Cluster (6+ nodes)
- PostgreSQL cluster
- Multi-region deployment
- CDN for static assets
- Dedicated monitoring
- Cost: ~$20,000+/month

## Conclusion

**Current Capacity**: 2,000-5,000 concurrent users (single server)

**With Horizontal Scaling**: 100,000+ concurrent users

**Bottleneck**: CPU (event loop), not Redis or PostgreSQL

**Next Steps**:
1. Monitor CPU and connection count
2. Implement clustering when >3,000 users
3. Add horizontal scaling when >5,000 users
4. Consider multi-region when >50,000 users

**The system is designed to scale horizontally and can handle millions of users with proper infrastructure.**
