import { generateVAPIDKeys, generateRequestDetails } from 'web-push';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import express from 'express';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pool } from '../../db/client.js';
import { createToken } from '../auth/jwt.js';
import { upsertProfile } from '../public-room/publicProfile.service.js';
import { getRoomAccess, getRoomIdForUser } from '../room/service.js';
import roomRoutes from '../room/routes.js';
import discovery from './discovery.routes.js';

test('discovery API with isolated PostgreSQL and no sockets', async t => {
  const db = new PGlite({ extensions: { pgcrypto } });
  t.after(() => db.close());
  const schema = await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  t.mock.method(pool, 'query', (sql, params) =>
    params ? db.query(sql, params.map(v => v ?? null)) : db.exec(sql));
  t.mock.method(pool, 'connect', async () => ({
    query: (sql, params) => pool.query(sql, params),
    release() {},
  }));
  const app = express();
  app.use(express.json());
  app.use('/api/discovery', discovery);
  app.use('/api/discovery/rooms', roomRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());

  async function request(user, path = '', patch, expected = 200) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/discovery' + path, {
      method: !patch ? 'GET' : path === '/settings' ? 'PATCH' : 'POST',
      headers: { ...(user && { Authorization: 'Bearer ' + createToken(user) }), 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const result = await response.text();
    assert.equal(response.status, expected, result);
    return JSON.parse(result);
  }

  const create = async (name, gender, interested) => {
    const { rows } = await db.query(
      'INSERT INTO users(email, is_verified) VALUES ($1, true) RETURNING id', [name + '@example.test']);
    const id = rows[0].id;
    await upsertProfile(id, {
      gender, display_name: name, date_of_birth: '2000-01-01', age: 81,
      bio: 'Hello', city_region: 'Mumbai', interests: ['Music', 'Movies', 'Games'],
      avatar_url: 'https://example.test/avatar.jpg', personality: 'Ambivert',
      interested_in: [interested], relationship_intent: 'Serious relationship',
      community_rules_accepted: true,
    });
    return id;
  };
  const a = await create('Alex', 'male', 'Women');
  const b = await create('Blair', 'female', 'Men');
  const c = await create('Casey', 'female', 'Men');
  const show = { isDiscoverable: true };
  const pause = { isDiscoverable: false };
  const settings = '/settings';
  const ids = async () => (await request(a)).profiles.map(p => p.user_id);

  await t.test('preview only shows the signed-in member and leaves discovery paused', async () => {
    await request(null, '/preview', undefined, 401);
    const { profile } = await request(a, '/preview?user_id=' + b);
    assert.equal(profile.user_id, a);
    assert.notEqual(profile.age, 81);
    assert.deepEqual(profile.shared_interests, []);
    assert.ok(!('date_of_birth' in profile));
    assert.equal((await request(a, settings)).isDiscoverable, false);
  });

  await t.test('migration preserves profiles, requires authentication and explicit consent', async () => {
    await db.exec(schema);
    await request(null, '', undefined, 401);
    const initial = await request(a, settings);
    assert.equal(initial.isDiscoverable, false);
    assert.deepEqual(initial.interestedIn, ['Women']);
    assert.equal(initial.relationshipIntent, 'Serious relationship');
    await request(a, '', undefined, 403);
    await request(a, settings, show);
    assert.deepEqual(await ids(), []);
    await request(b, settings, show);
    const [card] = (await request(a)).profiles;
    assert.equal(card.user_id, b);
    assert.notEqual(card.age, 81);
    assert.equal(card.shared_interests.length, 3);
    for (const field of ['email', 'date_of_birth', 'score', 'interested_in', 'last_active_at']) {
      assert.ok(!(field in card));
    }
    await request(b, settings, pause);
    assert.deepEqual(await ids(), []);
    await request(b, settings, show);
  });

  await t.test('eligibility is rechecked on every read and enable', async () => {
    for (const update of [
      "UPDATE public_profiles SET date_of_birth = CURRENT_DATE - INTERVAL '18 years' + INTERVAL '1 day' WHERE user_id = $1",
      'UPDATE public_profiles SET is_complete = false WHERE user_id = $1',
      'UPDATE public_profiles SET community_rules_accepted = false WHERE user_id = $1',
      'UPDATE users SET is_verified = false WHERE id = $1',
    ]) {
      await db.exec('BEGIN');
      try {
        await db.query(update, [b]);
        assert.deepEqual(await ids(), []);
        await request(b, '', undefined, 403);
        await request(b, settings, pause);
        await request(b, settings, show, 403);
      } finally {
        await db.exec('ROLLBACK');
      }
    }
  });

  await t.test('mutual preferences, inactivity, blocks and action exclusions', async () => {
    for (const sql of [
      "UPDATE public_profiles SET interested_in = ARRAY['Women'] WHERE user_id = $2",
      "UPDATE public_profiles SET interested_in = ARRAY['Men'] WHERE user_id = $1",
      "UPDATE public_profiles SET relationship_intent = 'New friends first' WHERE user_id = $2",
      "UPDATE public_profiles SET last_active_at = NOW() - INTERVAL '31 days' WHERE user_id = $2",
      'UPDATE public_profiles SET comfortable_age_min = 80 WHERE user_id = $1',
      'UPDATE public_profiles SET comfortable_age_max = 18 WHERE user_id = $2',
      'INSERT INTO blocks(blocker_id, blocked_id) VALUES ($1, $2)',
      'INSERT INTO blocks(blocker_id, blocked_id) VALUES ($2, $1)',
      "INSERT INTO discovery_actions(actor_id, target_id, action) VALUES ($1, $2, 'like')",
      "INSERT INTO discovery_actions(actor_id, target_id, action) VALUES ($1, $2, 'skip')",
      'INSERT INTO matches(user_low, user_high) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid))',
    ]) {
      await db.exec('BEGIN');
      try {
        if (sql.startsWith('UPDATE')) await db.query(sql.replace('$2', '$1'), [sql.includes('$2') ? b : a]);
        else await db.query(sql, [a, b]);
        assert.deepEqual(await ids(), [], sql);
      } finally {
        await db.exec('ROLLBACK');
      }
    }
    await db.query("INSERT INTO discovery_actions VALUES ($1, $2, 'skip', NOW() - INTERVAL '8 days')", [a,b]);
    assert.deepEqual(await ids(), [b]);
  });

  await t.test('preference labels, precise age limits and partial profile edits', async () => {
    await db.exec('BEGIN');
    try {
      await upsertProfile(a, { gender: 'other', interested_in: ['Everyone'], relationship_intent: 'Open to see where it goes' });
      assert.deepEqual(await ids(), []);
      await upsertProfile(b, { interested_in: ['Other'] });
      await db.query("UPDATE public_profiles SET date_of_birth = CURRENT_DATE - INTERVAL '18 years' WHERE user_id = $1", [b]);
      await request(a, settings, { ageMin: 18, ageMax: 18 });
      await upsertProfile(a, { bio: 'Updated', comfortable_age_min: undefined });
      assert.equal((await request(a, settings)).ageMin, 18);
      assert.deepEqual(await ids(), [b]);
      await request(a, settings, { ageMin: 19, ageMax: null });
      assert.deepEqual(await ids(), []);
    } finally {
      await db.exec('ROLLBACK');
    }
  });

  await t.test('settings validation, ranking, pagination and pause between pages', async () => {
    await request(a, settings, { ageMin: 30, ageMax: 21 }, 400);
    await request(a, settings, { isDiscoverable: 'true' }, 400);
    await request(a, settings, { ageMin: 18, ageMax: 65 });
    assert.equal((await request(a, settings)).ageMax, 65);
    await request(a, '?limit=21', undefined, 400);
    await request(a, '?cursor=bad', undefined, 400);
    await request(c, settings, show);
    await db.query("UPDATE public_profiles SET interests = ARRAY['Sun','Sea','Sand'] WHERE user_id = $1", [c]);
    const first = await request(a, '?limit=1');
    assert.equal(first.profiles[0].user_id, b);
    const path = '?limit=1&cursor=' + first.nextCursor;
    const second = await request(a, path);
    assert.equal(second.profiles[0].user_id, c);
    assert.equal(second.nextCursor, null);
    await request(c, settings, pause);
    assert.deepEqual((await request(a, path)).profiles, []);
  });

  const act = (user, target, action, status, reason) =>
    request(user, '/' + target + '/actions', { action, reason }, status);

  await t.test('filters, stale cards, saving and removing from saved', async () => {
    await request(a, '?gender=invalid', undefined, 400);
    assert.deepEqual((await request(a, '?gender=male')).profiles, []);
    assert.deepEqual((await request(a, '?intent=Casual%20dating')).profiles, []);
    await act(a, a, 'like', 400);
    await act(a, b, 'unknown', 400);
    await act(a, c, 'like', 409);
    await act(a, b, 'save');
    assert.deepEqual(await ids(), []);
    const saved = '?view=saved&gender=female';
    assert.equal((await request(a, saved)).profiles[0].user_id, b);
    await request(b, settings, pause);
    assert.deepEqual((await request(a, saved)).profiles, []);
    await act(a, b, 'like', 409);
    await request(b, settings, show);
    await act(a, b, 'unsave');
    assert.deepEqual(await ids(), [b]);
  });

  await t.test('reciprocal likes create exactly one match, including from saved', async () => {
    await act(a, b, 'save');
    assert.equal((await act(a, b, 'like')).matched, false);
    assert.deepEqual((await request(a, '?view=saved')).profiles, []);
    await act(a, b, 'like', 409);
    assert.equal((await act(b, a, 'like')).matched, true);
    await act(b, a, 'like', 409);
    assert.equal((await db.query('SELECT * FROM matches')).rows.length, 1);
    assert.deepEqual(await ids(), []);
  });

  const inbox = (user, view = 'received') => request(user, '/likes?view=' + view);

  await t.test('inbox validation and privacy for an existing match', async () => {
    await request(null, '/likes', undefined, 401);
    await request(a, '/likes?view=all', undefined, 400);
    await request(a, '/likes?limit=21', undefined, 400);
    await request(a, '/likes?cursor=bad', undefined, 400);
    await request(c, '/likes', undefined, 403);
    assert.deepEqual((await inbox(a)).counts, { received: 0, sent: 0, matches: 1 });
    assert.deepEqual((await inbox(b, 'sent')).profiles, []);
    const [card] = (await inbox(a, 'matches')).profiles;
    assert.equal(card.user_id, b);
    assert.equal(card.shared_interests.length, 3);
    for (const key of ['email', 'date_of_birth', 'last_active_at', 'interested_in', 'stamp']) {
      assert.ok(!(key in card));
    }
    await request(b, settings, pause);
    assert.deepEqual((await inbox(a, 'matches')).profiles, []);
    await request(b, settings, show);
    await act(c, a, 'unmatch', 409);
    assert.equal((await inbox(b, 'matches')).profiles[0].user_id, a);
    await act(b, a, 'unmatch');
    await act(a, b, 'unmatch', 409);
    assert.deepEqual((await inbox(a)).counts, { received: 0, sent: 0, matches: 0 });
    assert.deepEqual((await inbox(b, 'matches')).profiles, []);
    assert.deepEqual(await ids(), []);
  });

  await t.test('likes are private, paginated, and move to matches for both users', async () => {
    const viewer = await create('Jess', 'other', 'Other');
    const one = await create('Taylor', 'other', 'Other');
    const two = await create('Jay', 'other', 'Other');
    for (const id of [viewer, one, two]) await request(id, settings, show);
    await act(one, viewer, 'like');
    await act(two, viewer, 'like');
    await db.query("UPDATE discovery_actions SET created_at = NOW() WHERE target_id=$1", [viewer]);
    const first = await inbox(viewer, 'received&limit=1');
    assert.deepEqual(first.counts, { received: 2, sent: 0, matches: 0 });
    const next = await inbox(viewer, 'received&limit=1&cursor=' + first.nextCursor);
    assert.equal(next.nextCursor, null);
    assert.deepEqual([first.profiles[0].user_id, next.profiles[0].user_id].sort(), [one, two].sort());
    assert.equal((await inbox(one, 'sent')).profiles[0].user_id, viewer);
    assert.deepEqual((await inbox(a)).profiles, []);
    await request(one, settings, pause);
    assert.equal((await inbox(viewer)).counts.received, 1);
    await request(one, settings, show);
    await request(viewer, settings, { ageMin: 90, ageMax: null });
    assert.deepEqual((await inbox(viewer)).profiles, []);
    await request(viewer, settings, { ageMin: null, ageMax: null });
    await act(viewer, one, 'skip');
    assert.equal((await inbox(one, 'sent')).counts.sent, 1);
    assert.deepEqual((await inbox(viewer)).profiles.map(p => p.user_id), [two]);
    assert.equal((await act(viewer, two, 'like')).matched, true);
    for (const id of [two, viewer]) {
      assert.deepEqual((await inbox(id)).counts, { received: 0, sent: 0, matches: 1 });
    }
    await act(two, viewer, 'block');
    assert.equal((await inbox(viewer)).counts.matches, 0);
    assert.equal((await inbox(two)).counts.matches, 0);
    await act(one, viewer, 'block');
    assert.equal((await inbox(one)).counts.sent, 0);
  });

  await t.test('reporting blocks in both directions, skipping hides the card', async () => {
    await request(c, settings, show);
    await act(a, c, 'report', 400);
    await act(a, c, 'block');
    await act(a, c, 'report', 200, 'Spam');
    assert.equal((await db.query('SELECT reason FROM reports')).rows[0].reason, 'Spam');
    await act(c, a, 'like', 409);
    assert.deepEqual(await ids(), []);
    const d = await create('Drew', 'female', 'Men');
    await request(d, settings, show);
    await act(a, d, 'skip');
    assert.deepEqual(await ids(), []);
    await act(d, a, 'block');
    assert.deepEqual((await request(d)).profiles, []);
  });

  await t.test('like limit leaves the card available for other actions', async () => {
    for (let i = 0; i < 5; i++) {
      const id = await create('Person' + i, 'female', 'Men');
      await request(id, settings, show);
      await act(a, id, 'like', i === 4 ? 429 : 200);
      if (i === 4) {
        assert.deepEqual(await ids(), [id]);
        await act(a, id, 'save');
      }
    }
  });

  await t.test('only active matches can exchange messages, page history and acknowledge received messages', async () => {
    const sender = await create('Alice', 'other', 'Other');
    const receiver = await create('Ellis', 'other', 'Other');
    const stranger = await create('Chris', 'other', 'Other');
    for (const id of [sender, receiver, stranger]) await request(id, settings, show);
    const history = peer => '/chats/' + peer + '/messages';
    const read = peer => '/chats/' + peer + '/read';
    const send = body => request(sender, history(receiver), { body }, 201);
    const unread = async user => (await request(user, '/chats/unread')).unread;
    await request(null, '/chats', undefined, 401);
    await request(sender, history(sender), undefined, 400);
    await request(sender, history('bad'), undefined, 400);
    await act(sender, receiver, 'like');
    await request(sender, history(receiver), { body: 'No match yet' }, 404);
    await act(receiver, sender, 'like');
    assert.deepEqual((await request(sender, history(receiver))).messages, []);
    const [empty] = (await request(receiver, '/chats')).chats;
    assert.equal(empty.user_id, sender);
    assert.equal(empty.preview, null);
    for (const body of ['  ', 'x'.repeat(2001), 1, 'bad\0text']) {
      await request(sender, history(receiver), { body }, 400);
    }
    const first = await send('  Hello  ');
    assert.equal(first.body, 'Hello');
    assert.equal(first.mine, true);
    const second = await send('How are you?');
    const list = await request(receiver, '/chats');
    assert.equal(list.chats[0].preview, second.body);
    assert.equal(list.chats[0].unread, 2);
    assert.equal(list.unread, 2);
    assert.equal(await unread(sender), 0);
    assert.equal(await unread(stranger), 0);
    await request(stranger, history(sender), undefined, 404);
    await request(stranger, history(receiver), { body: 'Blocked' }, 404);
    await request(stranger, read(sender), { through: first.id }, 404);
    await request(sender, read(receiver), { through: first.id }, 404);
    const page = await request(receiver, history(sender));
    assert.deepEqual(page.messages.map(m => m.id), [first.id, second.id]);
    assert.ok(page.messages.every(m => !m.mine));
    assert.equal(await unread(receiver), 2);
    await request(receiver, read(sender), { through: first.id });
    assert.equal(await unread(receiver), 1);
    assert.equal((await request(receiver, read(sender), { through: first.id })).changed, 0);
    await request(receiver, read(sender), { through: second.id });
    assert.equal(await unread(receiver), 0);
    await db.query(`INSERT INTO match_messages (match_id, sender_id, body)
      SELECT m.id, $1, i::text FROM matches m CROSS JOIN generate_series(1, 40) i
      WHERE user_low = LEAST($1::uuid,$2::uuid) AND user_high = GREATEST($1::uuid,$2::uuid)`,
      [sender, receiver]);
    const recent = await request(receiver, history(sender));
    assert.equal(recent.messages.length, 40);
    assert.equal(recent.hasOlder, true);
    const older = await request(receiver, history(sender) + '?before=' + recent.messages[0].id);
    assert.deepEqual(older.messages, page.messages);
    assert.equal(older.hasOlder, false);
    await request(receiver, settings, pause);
    assert.equal(await unread(receiver), 0);
    assert.deepEqual((await request(sender, '/chats')).chats, []);
    await request(sender, history(receiver), undefined, 404);
    await request(sender, history(receiver), { body: 'Hidden' }, 404);
    await request(receiver, settings, show);
    assert.equal(await unread(receiver), 40);
    await act(receiver, sender, 'unmatch');
    await request(sender, history(receiver), undefined, 404);
    await request(receiver, history(sender), { body: 'Ended' }, 404);
    assert.equal(await unread(receiver), 0);

    await act(sender, stranger, 'like');
    await act(stranger, sender, 'like');
    await request(stranger, read(sender), { through: first.id }, 404);
    await db.query('INSERT INTO blocks (blocker_id, blocked_id) VALUES ($1,$2)', [sender, stranger]);
    await request(sender, history(stranger), undefined, 404);
    await request(stranger, history(sender), { body: 'Blocked' }, 404);
    assert.deepEqual((await request(stranger, '/chats')).chats, []);
  });

  await t.test('room invites require consent, isolate existing rooms and stop working after unmatch', async () => {
    const host = await create('Hal', 'other', 'Other');
    const guest = await create('Gale', 'other', 'Other');
    const other = await create('Oli', 'other', 'Other');
    for (const id of [host, guest, other]) await request(id, settings, show);
    const respond = (user, peer, action, inviteId, status) =>
      request(user, '/chats/' + peer + '/room-invite', { action, inviteId }, status);
    const history = (id, peer) => request(id, '/chats/' + peer + '/messages');
    await db.query(`WITH c AS (INSERT INTO couples(invite_code) VALUES ('original') RETURNING id),
      member AS (INSERT INTO couple_members(couple_id, user_id) SELECT id, $1 FROM c)
      INSERT INTO rooms(couple_id) SELECT id FROM c`, [host]);
    const existing = await getRoomIdForUser(host);
    assert.ok(existing);
    await respond(host, guest, 'invite', null, 404);
    await act(host, guest, 'like');
    await act(guest, host, 'like');
    await act(other, guest, 'like');
    await act(guest, other, 'like');
    await respond(guest, host, 'accept', 'bad', 400);
    const { id } = await respond(host, guest, 'invite');
    assert.equal((await history(guest, host)).invitation.mine, false);
    assert.equal((await history(host, guest)).invitation.mine, true);
    assert.equal((await history(host, guest)).roomId, null);
    await respond(guest, host, 'invite', null, 409);
    await respond(other, guest, 'accept', id, 409);
    await respond(host, guest, 'accept', id, 409);
    await respond(guest, host, 'cancel', id, 409);
    await respond(host, guest, 'cancel', id);
    await respond(guest, host, 'accept', id, 409);
    const second = await respond(host, guest, 'invite');
    await respond(guest, host, 'decline', second.id);
    assert.equal((await history(host, guest)).invitation, null);
    const stale = await respond(host, guest, 'invite');
    await db.query("UPDATE match_messages SET created_at=NOW()-INTERVAL '25 hours' WHERE id=$1", [stale.id]);
    await respond(guest, host, 'accept', stale.id, 409);
    const last = await respond(host, guest, 'invite');
    await request(guest, settings, pause);
    await respond(guest, host, 'accept', last.id, 404);
    await request(guest, settings, show);
    const { roomId } = await respond(guest, host, 'accept', last.id);
    assert.ok(roomId);
    await respond(guest, host, 'accept', last.id, 409);
    assert.equal(await getRoomIdForUser(host), existing);
    assert.equal(await getRoomIdForUser(guest), undefined);
    assert.equal((await getRoomAccess(host, existing)).matchName, null);
    assert.equal((await getRoomAccess(host, roomId)).matchName, 'Hal');
    assert.equal((await getRoomAccess(guest, roomId)).matchName, 'Gale');
    for (const [user, peer] of [[host, guest], [guest, host]]) {
      const state = await history(user, peer);
      assert.equal(state.roomId, roomId);
      assert.equal(state.invitation, null);
      assert.equal((await request(user, '/rooms/' + roomId)).id, roomId);
    }
    assert.equal((await db.query('SELECT invite_code FROM couples c JOIN rooms r ON c.id=r.couple_id WHERE r.id=$1', [roomId])).rows[0].invite_code, null);
    await request(other, '/rooms/' + roomId, undefined, 403);
    await request(guest, '/rooms/' + existing, undefined, 403);
    await db.query('DELETE FROM rooms WHERE id=$1', [roomId]);
    const fresh = await respond(guest, host, 'invite');
    const renewed = await respond(host, guest, 'accept', fresh.id);
    assert.notEqual(renewed.roomId, roomId);
    await act(guest, host, 'block');
    await request(guest, '/rooms/' + renewed.roomId, undefined, 403);
    await request(host, '/rooms/' + renewed.roomId, undefined, 403);
    assert.equal(await getRoomIdForUser(host), existing);
  });

  await t.test('push opt-in, private event payloads, account isolation and expired devices', async () => {
    const oldEnv = { ...process.env };
    const sent = [];
    app.set('sendPush', async (subscription, json, options) => {
      // Exercise the real library up to the provider boundary, without sending anything.
      const request = generateRequestDetails(subscription, json, options);
      sent.push({ endpoint: subscription.endpoint, payload: JSON.parse(json), size: request.body.length });
      if (subscription.endpoint.endsWith('gone')) throw Object.assign(new Error(), { statusCode: 410 });
    });
    try {
      delete process.env.VAPID_PRIVATE_KEY;
      const sam = await create('Sami', 'other', 'Other');
      const lee = await create('Lee', 'other', 'Other');
      const config = '/push/config';
      const subscribe = '/push/subscribe';
      const unsubscribe = '/push/unsubscribe';
      const sample = {
        endpoint: 'https://fcm.googleapis.com/fcm/send/device',
        keys: { p256dh: generateVAPIDKeys().publicKey, auth: Buffer.alloc(16, 7).toString('base64url') },
      };
      await request(null, config, undefined, 401);
      assert.equal((await request(sam, config)).publicKey, null);
      await request(sam, subscribe, sample, 503);
      const pair = generateVAPIDKeys();
      process.env.VAPID_PUBLIC_KEY = pair.publicKey;
      process.env.VAPID_PRIVATE_KEY = pair.privateKey;
      process.env.VAPID_SUBJECT = 'https://example.test';
      await request(sam, subscribe, sample, 403);
      await request(sam, settings, show);
      await request(lee, settings, show);
      for (const endpoint of ['https://localhost/send', 'https://fcm.googleapis.com.example.test/x', 'http://fcm.googleapis.com/x']) {
        await request(sam, subscribe, { ...sample, endpoint }, 400);
      }
      await request(sam, subscribe, { ...sample, keys: {} }, 400);
      const samDevice = await request(sam, subscribe, sample);
      assert.deepEqual(await request(sam, subscribe, sample), samDevice);
      await request(lee, unsubscribe, samDevice);
      assert.deepEqual(await request(sam, config), { publicKey: pair.publicKey, devices: [samDevice.id] });
      const leeDevice = await request(lee, subscribe, { ...sample, endpoint: sample.endpoint + '2' });
      await act(sam, lee, 'like');
      await act(lee, sam, 'like');
      const chat = '/chats/' + lee;
      await request(sam, chat + '/messages', { body: 'Private content' }, 201);
      await request(sam, chat + '/room-invite', { action: 'invite' });
      await request(lee, config);
      assert.deepEqual(sent.map(r => r.payload), [
        { device: leeDevice.id, kind: 'like' },
        { device: samDevice.id, kind: 'match' },
        { device: leeDevice.id, kind: 'message', peer: sam },
        { device: leeDevice.id, kind: 'invite', peer: sam },
      ]);
      assert.ok(sent.every(r => r.size > 0));
      await request(lee, unsubscribe, leeDevice);
      await request(sam, chat + '/messages', { body: 'No push' }, 201);
      await request(lee, subscribe, { ...sample, endpoint: sample.endpoint + 'gone' });
      await request(sam, chat + '/messages', { body: 'Expired device' }, 201);
      assert.deepEqual((await request(lee, config)).devices, []);
      assert.equal(sent.length, 5);
      const replacement = await request(lee, subscribe, sample);
      assert.notEqual(replacement.id, samDevice.id);
      assert.deepEqual((await request(sam, config)).devices, []);
      const hidden = await create('Hidden', 'other', 'Other');
      await request(hidden, settings, show);
      await act(lee, hidden, 'skip');
      await act(hidden, lee, 'like');
      await request(lee, config);
      assert.equal(sent.length, 5, 'a skipped profile must not trigger an alert');
    } finally {
      for (const key of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']) {
        if (oldEnv[key] === undefined) delete process.env[key];
        else process.env[key] = oldEnv[key];
      }
    }
  });
});
