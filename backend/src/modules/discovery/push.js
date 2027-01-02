import { Router } from 'express';
import { setVapidDetails, sendNotification } from 'web-push';
import { query } from '../../db/client.js';
import { eligibleProfiles, notBlocked } from './discovery.service.js';

const router = Router();

function publicKey() {
  const { VAPID_PUBLIC_KEY: key, VAPID_PRIVATE_KEY: secret, VAPID_SUBJECT: subject } = process.env;
  if (!key || !secret) return null;
  try {
    setVapidDetails(subject || 'https://www.togetherus.in', key, secret);
    return key;
  } catch {
    return null;
  }
}

// Never forward requests to arbitrary URLs supplied by a client.
function validEndpoint(value) {
  if (typeof value !== 'string' || value.length > 4096) return false;
  try {
    const { protocol, hostname, port, username, password, hash, pathname } = new URL(value);
    if (protocol !== 'https:' || port || username || password || hash || pathname === '/') return false;
    return hostname === 'fcm.googleapis.com' || hostname === 'updates.push.services.mozilla.com'
      || hostname.endsWith('.push.apple.com') || hostname.endsWith('.notify.windows.com');
  } catch {
    return false;
  }
}

function validKey(value, size) {
  if (typeof value !== 'string' || !/^[\w-]{1,90}$/.test(value)) return false;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length === size && bytes.toString('base64url') === value && (size !== 65 || bytes[0] === 4);
}

router.get('/config', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT id FROM push_subscriptions WHERE user_id = $1', [req.user.id]);
    res.json({ publicKey: publicKey(), devices: rows.map(row => row.id) });
  } catch (error) { next(error); }
});

router.post('/subscribe', async (req, res, next) => {
  const { endpoint, keys } = req.body ?? {};
  if (!publicKey()) return res.status(503).json({ error: 'Browser notifications are unavailable.' });
  if (!validEndpoint(endpoint) || !validKey(keys?.p256dh, 65) || !validKey(keys?.auth, 16)) {
    return res.status(400).json({ error: 'This browser subscription is invalid or unsupported.' });
  }
  try {
    const { rows } = await query(
      'SELECT 1 ' + eligibleProfiles + ' AND p.user_id = $1', [req.user.id]);
    if (!rows.length) return res.status(403).json({ error: 'Enable Discover to turn on notifications.' });
    const result = await query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth_secret)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth_secret = EXCLUDED.auth_secret,
         id = CASE WHEN push_subscriptions.user_id = EXCLUDED.user_id THEN push_subscriptions.id
                   ELSE gen_random_uuid() END
       RETURNING id`, [req.user.id, endpoint, keys.p256dh, keys.auth]);
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

router.post('/unsubscribe', async (req, res, next) => {
  const { id } = req.body ?? {};
  if (typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
    return res.status(400).json({ error: 'Invalid subscription.' });
  }
  try {
    await query('DELETE FROM push_subscriptions WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

export default router;

async function deliver(recipient, actor, kind, send) {
  if (!publicKey()) return;
  const { rows } = await query(`
    SELECT s.id, s.endpoint, s.p256dh, s.auth_secret FROM push_subscriptions s
    WHERE s.user_id = $1
      AND EXISTS (SELECT 1 ${eligibleProfiles} AND p.user_id = $1)
      AND EXISTS (SELECT 1 ${eligibleProfiles} AND p.user_id = $2 AND ${notBlocked})
      AND (CASE WHEN $3 = 'like' THEN NOT EXISTS (
        SELECT FROM discovery_actions WHERE actor_id = $1 AND target_id = $2
          AND action = 'skip' AND created_at > NOW() - INTERVAL '7 days'
      ) ELSE EXISTS (
        SELECT FROM matches WHERE user_low = LEAST($1::uuid, $2::uuid)
          AND user_high = GREATEST($1::uuid, $2::uuid) AND ended_at IS NULL
      ) END)`, [recipient, actor, kind]);

  await Promise.all(rows.map(async device => {
    if (!validEndpoint(device.endpoint)) return;
    const subscription = { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth_secret } };
    // The lock screen never receives the message text, profile name, or any room code.
    const payload = { device: device.id, kind };
    if (kind === 'message' || kind === 'invite') payload.peer = actor;
    try {
      await send(subscription, JSON.stringify(payload), { TTL: 3600, timeout: 8000 });
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) {
        await query('DELETE FROM push_subscriptions WHERE id = $1 AND user_id = $2', [device.id, recipient]);
      } else {
        console.warn('[push] Delivery failed', err.statusCode || 'network error');
      }
    }
  }));
}

// Best effort, after the action commits. Push provider downtime must not fail a chat.
export function notifyPush(req, recipient, kind) {
  const send = req.app.get('sendPush') || sendNotification;
  void deliver(recipient, req.user.id, kind, send).catch(() => console.warn('[push] Unable to dispatch notification'));
}
