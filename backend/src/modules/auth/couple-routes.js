import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query, pool } from '../../db/client.js';
import { getIO } from '../../socket.js';
import { requireAuth } from './auth-middleware.js';
import * as roomService from '../room/service.js';
import { deleteRoomImmediately } from '../room/lifecycle.service.js';
import { PRIVATE_ROOM_EMPTY_GRACE_SECONDS } from '../room/constants.js';
import { authLimiter } from '../../middleware/rate-limit.js';

const router = Router();
const DEFAULT_FRONTEND_URL = 'https://togetherus.in';
let coupleSchemaReadyPromise = null;

async function ensureCoupleSchema() {
  if (!coupleSchemaReadyPromise) {
    coupleSchemaReadyPromise = query(`
      CREATE TABLE IF NOT EXISTS couples (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        invite_code TEXT UNIQUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS couple_members (
        couple_id UUID NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT DEFAULT 'member',
        joined_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (couple_id, user_id),
        UNIQUE (user_id)
      );

      CREATE TABLE IF NOT EXISTS rooms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        couple_id UUID NOT NULL UNIQUE REFERENCES couples(id) ON DELETE CASCADE,
        layout_json JSONB NOT NULL DEFAULT '{"furniture":[],"theme":"night"}',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      ALTER TABLE couples ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
      ALTER TABLE couples ADD COLUMN IF NOT EXISTS invite_code TEXT;
      ALTER TABLE couples ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE couple_members ADD COLUMN IF NOT EXISTS couple_id UUID;
      ALTER TABLE couple_members ADD COLUMN IF NOT EXISTS user_id UUID;
      ALTER TABLE couple_members ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'member';
      ALTER TABLE couple_members ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid();
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS couple_id UUID;
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS layout_json JSONB NOT NULL DEFAULT '{"furniture":[],"theme":"night"}';
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
      ALTER TABLE rooms ADD COLUMN IF NOT EXISTS empty_since TIMESTAMPTZ;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'couples_invite_code_key'
        ) THEN
          ALTER TABLE couples ADD CONSTRAINT couples_invite_code_key UNIQUE (invite_code);
        END IF;
      END $$;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_couples_invite_code ON couples(invite_code);
      CREATE INDEX IF NOT EXISTS idx_couple_members_user_id ON couple_members(user_id);
      CREATE INDEX IF NOT EXISTS idx_couple_members_couple_id ON couple_members(couple_id);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_rooms_couple_id ON rooms(couple_id);
    `).catch((error) => {
      coupleSchemaReadyPromise = null;
      throw error;
    });
  }

  await coupleSchemaReadyPromise;
}

function resolveFrontendUrl(req) {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (origin && !/localhost|127\.0\.0\.1/i.test(origin)) {
    return origin.replace(/\/$/, '');
  }
  const envFrontendUrl = typeof process.env.FRONTEND_URL === 'string'
    ? process.env.FRONTEND_URL.trim()
    : '';
  if (envFrontendUrl) {
    return envFrontendUrl.replace(/\/$/, '');
  }
  return DEFAULT_FRONTEND_URL;
}

async function createFreshRoomForCouple(coupleId) {
  try {
    return await roomService.createRoomForCouple(coupleId, { furniture: [], theme: 'night' });
  } catch (error) {
    if (error?.code === '23505') {
      // Concurrent recreate request won the race.
      return roomService.getRoomByCoupleId(coupleId);
    }
    throw error;
  }
}

async function ensureActiveRoomForCouple(coupleId) {
  const activeRoom = await roomService.getRoomByCoupleId(coupleId);
  if (activeRoom) return activeRoom;

  const staleRoom = await roomService.getAnyRoomByCoupleId(coupleId);
  if (staleRoom?.id) {
    await deleteRoomImmediately(staleRoom.id, 'recreate_after_expiry');
  }

  return createFreshRoomForCouple(coupleId);
}

router.use(requireAuth);

router.post('/create', async (req, res) => {
  try {
    await ensureCoupleSchema();
    const userId = req.user.id;
    const { rows: existing } = await query(
      `
        SELECT c.id, c.invite_code, r.id as room_id
        FROM couple_members cm
        JOIN couples c ON c.id = cm.couple_id
        LEFT JOIN rooms r
          ON r.couple_id = c.id
         AND (
           r.empty_since IS NULL
           OR r.empty_since > NOW() - make_interval(secs => $2::double precision)
         )
        WHERE cm.user_id = $1
      `,
      [userId, PRIVATE_ROOM_EMPTY_GRACE_SECONDS]
    );

    if (existing.length > 0) {
      if (!existing[0].room_id) {
        const room = await ensureActiveRoomForCouple(existing[0].id);
        return res.status(201).json({
          couple_id: existing[0].id,
          invite_code: existing[0].invite_code,
          invite_link: `${resolveFrontendUrl(req)}/invite/${existing[0].invite_code}`,
          room_id: room?.id || null,
        });
      }

      const coupleId = existing[0].id;
      await query('DELETE FROM couple_members WHERE user_id = $1', [userId]);

      const { rows: remainingMembers } = await query(
        'SELECT user_id FROM couple_members WHERE couple_id = $1',
        [coupleId]
      );
      if (remainingMembers.length === 0) {
        await query('DELETE FROM couples WHERE id = $1', [coupleId]);
      }
    }

    const inviteCode = uuidv4().replace(/-/g, '').slice(0, 12);
    const coupleId = uuidv4();
    const roomId = uuidv4();

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('INSERT INTO couples (id, invite_code) VALUES ($1, $2)', [coupleId, inviteCode]);
      await client.query('INSERT INTO couple_members (couple_id, user_id) VALUES ($1, $2)', [coupleId, userId]);
      await client.query(
        'INSERT INTO rooms (id, couple_id, layout_json) VALUES ($1, $2, $3)',
        [roomId, coupleId, JSON.stringify({ furniture: [], theme: 'night' })]
      );
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    res.status(201).json({
      couple_id: coupleId,
      invite_code: inviteCode,
      invite_link: `${resolveFrontendUrl(req)}/invite/${inviteCode}`,
      room_id: roomId,
    });
  } catch (e) {
    console.error('[couples/create] failed', e);
    res.status(500).json({ error: e.message });
  }
});

router.post('/join', authLimiter, async (req, res) => {
  try {
    await ensureCoupleSchema();
    const { invite_code } = req.body;
    const userId = req.user.id;
    if (!invite_code) return res.status(400).json({ error: 'invite_code required' });

    const { rows: couples } = await query('SELECT id FROM couples WHERE invite_code = $1', [invite_code]);
    if (!couples.length) return res.status(404).json({ error: 'Invalid invite code' });

    const coupleId = couples[0].id;
    const { rows: members } = await query('SELECT user_id FROM couple_members WHERE couple_id = $1', [coupleId]);

    if (members.some((m) => m.user_id === userId)) {
      const existingRoom = await ensureActiveRoomForCouple(coupleId);
      return res.json({
        message: 'Already in couple',
        couple_id: coupleId,
        room_id: existingRoom?.id || null,
      });
    }

    if (members.length >= 2) {
      const io = getIO();
      const activeMembers = new Set();
      if (io) {
        const room = await roomService.getRoomByCoupleId(coupleId);
        const roomId = room?.id;
        if (roomId) {
          const roomSockets = await io.in(String(roomId)).fetchSockets();
          for (const s of roomSockets) {
            if (members.some((m) => m.user_id === s.user?.id)) {
              activeMembers.add(s.user.id);
            }
          }
        }
      }

      if (activeMembers.size >= 2) {
        return res.status(400).json({ error: 'Room is full - both members are online' });
      }

      for (const member of members) {
        if (!activeMembers.has(member.user_id)) {
          await query('DELETE FROM couple_members WHERE user_id = $1', [member.user_id]);
        }
      }
    }

    await query('DELETE FROM couple_members WHERE user_id = $1', [userId]);
    await query('INSERT INTO couple_members (couple_id, user_id) VALUES ($1, $2)', [coupleId, userId]);

    const room = await ensureActiveRoomForCouple(coupleId);
    res.json({ couple_id: coupleId, room_id: room?.id || null });
  } catch (e) {
    console.error('[couples/join] failed', e);
    res.status(500).json({ error: e.message });
  }
});

router.delete('/leave', async (req, res) => {
  let client;
  try {
    await ensureCoupleSchema();
    client = await pool.connect();
    const userId = req.user.id;
    await client.query('BEGIN');

    const { rows: memberships } = await client.query(
      'SELECT couple_id FROM couple_members WHERE user_id = $1 LIMIT 1',
      [userId]
    );

    if (!memberships.length) {
      await client.query('COMMIT');
      return res.json({ ok: true, left: false });
    }

    const coupleId = memberships[0].couple_id;

    await client.query('DELETE FROM couple_members WHERE user_id = $1', [userId]);

    const { rows: remainingMembers } = await client.query(
      'SELECT user_id FROM couple_members WHERE couple_id = $1',
      [coupleId]
    );

    if (remainingMembers.length === 0) {
      await client.query('DELETE FROM couples WHERE id = $1', [coupleId]);
    }

    await client.query('COMMIT');
    return res.json({ ok: true, left: true });
  } catch (e) {
    console.error('[couples/leave] failed', e);
    await client?.query('ROLLBACK').catch(() => {});
    return res.status(500).json({ error: e.message });
  } finally {
    client?.release();
  }
});

router.get('/my', async (req, res) => {
  try {
    await ensureCoupleSchema();
    const userId = req.user.id;
    const { rows } = await query(
      `
        SELECT c.id as couple_id, c.invite_code, r.id as room_id, r.layout_json
        FROM couple_members cm
        JOIN couples c ON c.id = cm.couple_id
        LEFT JOIN rooms r
          ON r.couple_id = c.id
         AND (
           r.empty_since IS NULL
           OR r.empty_since > NOW() - make_interval(secs => $2::double precision)
         )
        WHERE cm.user_id = $1
      `,
      [userId, PRIVATE_ROOM_EMPTY_GRACE_SECONDS]
    );

    if (!rows.length) return res.json({ couple: null, room: null, partner: null });
    const { couple_id, invite_code, room_id, layout_json } = rows[0];

    const { rows: partnerRows } = await query(
      `SELECT u.id, u.name, u.email
       FROM couple_members cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.couple_id = $1 AND cm.user_id != $2
       LIMIT 1`,
      [couple_id, userId]
    );

    res.json({
      couple: { id: couple_id, invite_code },
      room: room_id ? { id: room_id, layout_json } : null,
      partner: partnerRows.length ? partnerRows[0] : null,
    });
  } catch (e) {
    console.error('[couples/my] failed', e);
    res.status(500).json({ error: e.message });
  }
});

export default router;
