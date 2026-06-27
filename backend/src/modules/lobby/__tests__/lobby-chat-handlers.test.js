/**
 * Unit tests for lobby-chat-handlers.js
 *
 * Uses Node.js built-in test runner (no extra dependencies).
 * Run with:
 *   node --test backend/src/modules/lobby/__tests__/lobby-chat-handlers.test.js
 *
 * Node >= 18 required. Node 20.x is confirmed in this project.
 */

import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkSlowmode,
  recordSlowmode,
  clearSlowmodeState,
  registerLobbyChatHandlers,
} from '../lobby-chat-handlers.js';

// ── Test helpers ──────────────────────────────────────────────────────────────

function mockFn() {
  const calls = [];
  const fn = (...args) => { calls.push(args); };
  fn.calls = calls;
  fn.reset = () => calls.splice(0);
  return fn;
}

function makeSocket(overrides = {}) {
  const handlers = {};
  const sock = {
    user: { id: 'user-default', name: 'TestUser', email: 'test@example.com' },
    lobbyId: 'abc123def456',
    lobbyRoomName: 'lobby:abc123def456',
    on: (event, fn) => { handlers[event] = fn; },
    once: (event, fn) => { handlers[`once:${event}`] = fn; },
    emit: mockFn(),
    _handlers: handlers,
    ...overrides,
  };
  return sock;
}

function makeIo(captured = []) {
  return {
    to: (room) => ({
      emit: (event, data) => { captured.push({ room, event, data }); },
    }),
  };
}

function invokeHandler(socket, event, payload, cb) {
  const fn = socket._handlers[event];
  assert.ok(fn, `No handler for "${event}"`);
  return fn(payload, cb);
}

// ── Mock Redis ─────────────────────────────────────────────────────────────────
// Simple in-memory Redis stub: supports get/set/exists/del used by DM handlers.

function makeMockRedis(initialState = {}) {
  const store = new Map(Object.entries(initialState));
  return {
    store,
    async get(key) { return store.get(key) ?? null; },
    async set(key, value, ...args) {
      // accept SET key value EX ttl — just store value
      store.set(key, String(value));
      return 'OK';
    },
    async exists(key) { return store.has(key) ? 1 : 0; },
    async del(...keys) {
      let count = 0;
      for (const k of keys) { if (store.delete(k)) count++; }
      return count;
    },
  };
}

// Mock block service — no DB required
function makeMockBlockSvc(blocksMap = {}) {
  // blocksMap: { userId: [blockedId, ...] }
  const blocked = new Map(Object.entries(blocksMap));
  const blockCalls = [];
  const unblockCalls = [];
  return {
    blockCalls,
    unblockCalls,
    async getBlockList(uid) { return blocked.get(String(uid)) ?? []; },
    async blockUser(blockerId, blockedId) {
      blockCalls.push({ blockerId, blockedId });
      const list = blocked.get(String(blockerId)) ?? [];
      if (!list.includes(blockedId)) list.push(blockedId);
      blocked.set(String(blockerId), list);
    },
    async unblockUser(blockerId, blockedId) {
      unblockCalls.push({ blockerId, blockedId });
      const list = blocked.get(String(blockerId)) ?? [];
      blocked.set(String(blockerId), list.filter((id) => id !== blockedId));
    },
  };
}

function makeDeps(redisOverrides = {}, blocksMap = {}) {
  return {
    redis: makeMockRedis(redisOverrides),
    ...makeMockBlockSvc(blocksMap),
  };
}

// ── Slowmode unit tests ───────────────────────────────────────────────────────

describe('checkSlowmode', () => {
  it('allows the first message from a fresh user', () => {
    clearSlowmodeState('sm-new');
    assert.equal(checkSlowmode('sm-new').allowed, true);
    clearSlowmodeState('sm-new');
  });

  it('blocks a second message sent immediately after recordSlowmode', () => {
    clearSlowmodeState('sm-block');
    recordSlowmode('sm-block');
    const result = checkSlowmode('sm-block');
    assert.equal(result.allowed, false);
    assert.equal(result.code, 429);
    assert.match(result.reason, /slowmode|wait/i);
    assert.ok(result.retryAfterMs > 0);
    clearSlowmodeState('sm-block');
  });

  it('includes a positive retryAfterMs when blocked', () => {
    clearSlowmodeState('sm-retry');
    recordSlowmode('sm-retry');
    const result = checkSlowmode('sm-retry');
    assert.ok(typeof result.retryAfterMs === 'number');
    assert.ok(result.retryAfterMs > 0);
    clearSlowmodeState('sm-retry');
  });

  it('allows each fresh user independently', () => {
    const ids = ['fresh-u0', 'fresh-u1', 'fresh-u2'];
    ids.forEach((id) => {
      clearSlowmodeState(id);
      assert.equal(checkSlowmode(id).allowed, true);
    });
    ids.forEach(clearSlowmodeState);
  });
});

// ── Handler registration ──────────────────────────────────────────────────────

describe('registerLobbyChatHandlers', () => {
  it('registers a lobby:chat:send handler', () => {
    const socket = makeSocket();
    registerLobbyChatHandlers(makeIo(), socket);
    assert.ok(typeof socket._handlers['lobby:chat:send'] === 'function');
  });

  // ── Validation ──────────────────────────────────────────────────────────────

  it('rejects when socket has no lobbyId', async () => {
    const socket = makeSocket({ lobbyId: null, lobbyRoomName: null });
    registerLobbyChatHandlers(makeIo(), socket);
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'hi' }, (a) => { ack = a; });
    assert.equal(ack.code, 403);
  });

  it('rejects when roomId does not match socket.lobbyId', async () => {
    const uid = 'u-mismatch';
    clearSlowmodeState(uid);
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket);
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'wrong-room', text: 'hi' }, (a) => { ack = a; });
    assert.equal(ack.code, 403);
    clearSlowmodeState(uid);
  });

  it('rejects empty / whitespace-only text', async () => {
    const uid = 'u-empty';
    clearSlowmodeState(uid);
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket);
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: '   ' }, (a) => { ack = a; });
    assert.equal(ack.code, 400);
    clearSlowmodeState(uid);
  });

  it('rejects text longer than 300 characters', async () => {
    const uid = 'u-long';
    clearSlowmodeState(uid);
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket);
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'x'.repeat(301) }, (a) => { ack = a; });
    assert.equal(ack.code, 400);
    clearSlowmodeState(uid);
  });

  // ── Immediate delivery ───────────────────────────────────────────────────────

  it('broadcasts lobby:chat:recv immediately — no timer needed', async () => {
    const uid = 'u-immediate';
    clearSlowmodeState(uid);
    const captured = [];
    const socket = makeSocket({ user: { id: uid, name: 'Alice' } });
    registerLobbyChatHandlers(makeIo(captured), socket);

    let ack;
    await invokeHandler(
      socket, 'lobby:chat:send',
      { roomId: 'abc123def456', text: 'hello' },
      (a) => { ack = a; },
    );

    // Captured immediately — no setTimeout patching required
    const recv = captured.find((e) => e.event === 'lobby:chat:recv');
    assert.ok(recv, 'lobby:chat:recv must be emitted immediately');
    assert.equal(recv.room, 'lobby:abc123def456');
    assert.equal(recv.data.message.text, 'hello');
    assert.equal(recv.data.message.user.id, uid);
    assert.equal(recv.data.message.id, ack.messageId);
    assert.ok(typeof recv.data.message.ts === 'number');

    clearSlowmodeState(uid);
  });

  it('ack contains ok:true and a string messageId on success', async () => {
    const uid = 'u-ack';
    clearSlowmodeState(uid);
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket);
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'hi' }, (a) => { ack = a; });
    assert.equal(ack.ok, true);
    assert.ok(typeof ack.messageId === 'string');
    clearSlowmodeState(uid);
  });

  it('trims leading/trailing whitespace before broadcasting', async () => {
    const uid = 'u-trim';
    clearSlowmodeState(uid);
    const captured = [];
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(captured), socket);
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: '  hi  ' }, () => {});
    const recv = captured.find((e) => e.event === 'lobby:chat:recv');
    assert.ok(recv);
    assert.equal(recv.data.message.text, 'hi');
    clearSlowmodeState(uid);
  });

  it('never emits lobby:chat:queued', async () => {
    const uid = 'u-no-queued';
    clearSlowmodeState(uid);
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket);
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'hi' }, () => {});
    const queued = socket.emit.calls.find(([ev]) => ev === 'lobby:chat:queued');
    assert.equal(queued, undefined, 'lobby:chat:queued must never be emitted');
    clearSlowmodeState(uid);
  });

  it('never emits lobby:chat:delete', async () => {
    const uid = 'u-no-delete';
    clearSlowmodeState(uid);
    const captured = [];
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(captured), socket);
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'hi' }, () => {});
    const del = captured.find((e) => e.event === 'lobby:chat:delete');
    assert.equal(del, undefined, 'lobby:chat:delete must never be emitted');
    clearSlowmodeState(uid);
  });

  // ── Slowmode enforcement ────────────────────────────────────────────────────

  it('rejects a second send during slowmode with 429 ack + lobby:chat:error', async () => {
    const uid = 'u-slowmode';
    clearSlowmodeState(uid);
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket);

    // First send — allowed
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'msg1' }, () => {});

    // Second send immediately — blocked by slowmode
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'msg2' }, (a) => { ack = a; });

    assert.equal(ack.code, 429);
    assert.ok(ack.retryAfterMs > 0);

    const errorCall = socket.emit.calls.find(([ev]) => ev === 'lobby:chat:error');
    assert.ok(errorCall, 'Expected socket.emit("lobby:chat:error")');
    assert.equal(errorCall[1].code, 429);

    clearSlowmodeState(uid);
  });

  it('does not broadcast the blocked message', async () => {
    const uid = 'u-no-broadcast-blocked';
    clearSlowmodeState(uid);
    const captured = [];
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(captured), socket);

    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'msg1' }, () => {});
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'msg2' }, () => {});

    // Only the first message should have been broadcast
    const recvAll = captured.filter((e) => e.event === 'lobby:chat:recv');
    assert.equal(recvAll.length, 1, 'Only the first message must be broadcast');
    assert.equal(recvAll[0].data.message.text, 'msg1');

    clearSlowmodeState(uid);
  });

  it('only the sender is slowed; other users can send freely', async () => {
    const uid1 = 'u-sender-a';
    const uid2 = 'u-sender-b';
    clearSlowmodeState(uid1);
    clearSlowmodeState(uid2);

    const captured = [];
    const socketA = makeSocket({ user: { id: uid1, name: 'A' } });
    const socketB = makeSocket({ user: { id: uid2, name: 'B' } });
    const io = makeIo(captured);

    registerLobbyChatHandlers(io, socketA);
    registerLobbyChatHandlers(io, socketB);

    // A sends first
    await invokeHandler(socketA, 'lobby:chat:send', { roomId: 'abc123def456', text: 'from A' }, () => {});

    // B sends right after — different user, must be allowed
    let ackB;
    await invokeHandler(socketB, 'lobby:chat:send', { roomId: 'abc123def456', text: 'from B' }, (a) => { ackB = a; });

    assert.equal(ackB.ok, true, 'User B must not be affected by User A slowmode');
    assert.equal(
      captured.filter((e) => e.event === 'lobby:chat:recv').length,
      2,
      'Both messages must be broadcast',
    );

    clearSlowmodeState(uid1);
    clearSlowmodeState(uid2);
  });
});

// ── Two-client simulation ─────────────────────────────────────────────────────

describe('two-client simulation', () => {
  it('message is in the room immediately; no pending/queued state required', async () => {
    const uid = 'u-two-client';
    clearSlowmodeState(uid);

    const captured = [];
    const socket = makeSocket({ user: { id: uid, name: 'D' } });
    registerLobbyChatHandlers(makeIo(captured), socket);

    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'abc123def456', text: 'hello' }, (a) => { ack = a; });

    // Message is in the room right away — both "clients" (via io.to) can see it
    const recvAll = captured.filter((e) => e.event === 'lobby:chat:recv');
    assert.equal(recvAll.length, 1, 'Exactly one broadcast for the first message');
    assert.equal(recvAll[0].data.message.id, ack.messageId);

    clearSlowmodeState(uid);
  });
});

// ── DM Consent Flow ──────────────────────────────────────────────────────────

describe('lobby:dm:request', () => {
  it('registers handler', () => {
    const socket = makeSocket();
    registerLobbyChatHandlers(makeIo(), socket, makeDeps());
    assert.ok(typeof socket._handlers['lobby:dm:request'] === 'function');
  });

  it('rejects when socket has no lobbyId', async () => {
    const socket = makeSocket({ lobbyId: null, lobbyRoomName: null });
    registerLobbyChatHandlers(makeIo(), socket, makeDeps());
    let ack;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: 'target-1' }, (a) => { ack = a; });
    assert.equal(ack.code, 403);
  });

  it('rejects self-request', async () => {
    const socket = makeSocket({ user: { id: 'self-req', name: 'S' } });
    registerLobbyChatHandlers(makeIo(), socket, makeDeps());
    let ack;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: 'self-req' }, (a) => { ack = a; });
    assert.equal(ack.code, 400);
  });

  it('returns alreadyApproved when approved key exists in Redis', async () => {
    const uid = 'req-approved';
    const targetId = 'target-approved';
    // Pre-seed the approved key
    const { lobbyDmApprovedKey: approvedKey } = await import('../../../db/redis.js');
    const deps = makeDeps({ [approvedKey(uid, targetId)]: '1' });
    const socket = makeSocket({ user: { id: uid, name: 'A' } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: targetId }, (a) => { ack = a; });
    assert.equal(ack.ok, true);
    assert.equal(ack.alreadyApproved, true);
  });

  it('rejects request when sender has blocked target', async () => {
    const uid = 'req-blocker';
    const targetId = 'req-blocked';
    const deps = makeDeps({}, { [uid]: [targetId] });
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: targetId }, (a) => { ack = a; });
    assert.equal(ack.code, 403);
  });

  it('rejects request when target has blocked sender', async () => {
    const uid = 'req-sender-blocked';
    const targetId = 'req-target-blocks';
    const deps = makeDeps({}, { [targetId]: [uid] });
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: targetId }, (a) => { ack = a; });
    assert.equal(ack.code, 403);
  });

  it('stores pending request and emits lobby:dm:request:recv to target', async () => {
    const uid = 'req-sender';
    const targetId = 'req-target';
    const deps = makeDeps();
    const captured = [];
    const socket = makeSocket({ user: { id: uid, name: 'Sender' } });
    registerLobbyChatHandlers(makeIo(captured), socket, deps);
    let ack;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: targetId }, (a) => { ack = a; });
    assert.equal(ack.ok, true);
    assert.equal(ack.pending, true);
    const recv = captured.find((e) => e.event === 'lobby:dm:request:recv');
    assert.ok(recv, 'lobby:dm:request:recv must be emitted');
    assert.equal(recv.room, `user:${targetId}`);
    assert.equal(recv.data.requesterId, uid);
    assert.equal(recv.data.fromDisplayName, 'Sender');
  });

  it('returns pending:true without emitting again when request already pending', async () => {
    const uid = 'req-dup-sender';
    const targetId = 'req-dup-target';
    const { lobbyDmRequestKey: reqKey } = await import('../../../db/redis.js');
    // Pre-seed pending key as if this sender already requested
    const deps = makeDeps({ [reqKey(uid, targetId)]: uid });
    const captured = [];
    const socket = makeSocket({ user: { id: uid, name: 'Dup' } });
    registerLobbyChatHandlers(makeIo(captured), socket, deps);
    let ack;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: targetId }, (a) => { ack = a; });
    assert.equal(ack.ok, true);
    assert.equal(ack.pending, true);
    // Should NOT emit lobby:dm:request:recv again
    const recv = captured.find((e) => e.event === 'lobby:dm:request:recv');
    assert.equal(recv, undefined, 'Should not re-emit lobby:dm:request:recv for duplicate request');
  });
});

describe('lobby:dm:request:respond — accept', () => {
  it('stores approved key and emits lobby:dm:request:accepted to requester', async () => {
    const targetUid = 'resp-target';
    const requesterUid = 'resp-requester';
    const deps = makeDeps();
    const captured = [];
    const socket = makeSocket({ user: { id: targetUid, name: 'Target' } });
    registerLobbyChatHandlers(makeIo(captured), socket, deps);

    let ack;
    await invokeHandler(
      socket, 'lobby:dm:request:respond',
      { requesterId: requesterUid, accept: true },
      (a) => { ack = a; },
    );

    assert.equal(ack.ok, true);
    assert.equal(ack.approved, true);
    assert.equal(ack.peerUserId, requesterUid);

    const accepted = captured.find((e) => e.event === 'lobby:dm:request:accepted');
    assert.ok(accepted, 'lobby:dm:request:accepted must be emitted');
    assert.equal(accepted.room, `user:${requesterUid}`);
    assert.equal(accepted.data.withUserId, targetUid);

    // Approved key must exist in mock Redis
    const { lobbyDmApprovedKey: approvedKey } = await import('../../../db/redis.js');
    const stored = await deps.redis.exists(approvedKey(targetUid, requesterUid));
    assert.equal(stored, 1, 'Approved key must be stored in Redis');
  });
});

describe('lobby:dm:request:respond — decline', () => {
  it('emits lobby:dm:request:declined to requester', async () => {
    const targetUid = 'dec-target';
    const requesterUid = 'dec-requester';
    const deps = makeDeps();
    const captured = [];
    const socket = makeSocket({ user: { id: targetUid } });
    registerLobbyChatHandlers(makeIo(captured), socket, deps);

    let ack;
    await invokeHandler(
      socket, 'lobby:dm:request:respond',
      { requesterId: requesterUid, accept: false },
      (a) => { ack = a; },
    );

    assert.equal(ack.ok, true);
    assert.equal(ack.approved, undefined);

    const declined = captured.find((e) => e.event === 'lobby:dm:request:declined');
    assert.ok(declined, 'lobby:dm:request:declined must be emitted');
    assert.equal(declined.room, `user:${requesterUid}`);
  });
});

describe('lobby:dm:request:block', () => {
  it('calls blockUser, deletes pending key, emits lobby:dm:request:blocked', async () => {
    const targetUid = 'blk-target';
    const requesterUid = 'blk-requester';
    const { lobbyDmRequestKey: reqKey } = await import('../../../db/redis.js');
    // Pre-seed a pending request
    const deps = makeDeps({ [reqKey(requesterUid, targetUid)]: requesterUid });
    const captured = [];
    const socket = makeSocket({ user: { id: targetUid } });
    registerLobbyChatHandlers(makeIo(captured), socket, deps);

    let ack;
    await invokeHandler(
      socket, 'lobby:dm:request:block',
      { requesterId: requesterUid },
      (a) => { ack = a; },
    );

    assert.equal(ack.ok, true);

    // blockUser was called
    assert.equal(deps.blockCalls.length, 1);
    assert.equal(deps.blockCalls[0].blockerId, targetUid);
    assert.equal(deps.blockCalls[0].blockedId, requesterUid);

    // Pending key was deleted
    const stillPending = await deps.redis.exists(reqKey(requesterUid, targetUid));
    assert.equal(stillPending, 0, 'Pending key must be deleted after block');

    // Event emitted to requester
    const blocked = captured.find((e) => e.event === 'lobby:dm:request:blocked');
    assert.ok(blocked, 'lobby:dm:request:blocked must be emitted');
    assert.equal(blocked.room, `user:${requesterUid}`);
    assert.equal(blocked.data.byUserId, targetUid);
  });
});

describe('lobby:dm:send — consent gate', () => {
  it('rejects send when pair is not approved', async () => {
    const uid = 'send-no-approval';
    const targetId = 'send-target-no-approval';
    const deps = makeDeps(); // no approved key
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(
      socket, 'lobby:dm:send',
      { toUserId: targetId, text: 'hello' },
      (a) => { ack = a; },
    );
    assert.equal(ack.code, 403);
    assert.equal(ack.needsRequest, true);
  });

  it('forwards message when pair is approved', async () => {
    const uid = 'send-approved';
    const targetId = 'send-target-approved';
    const { lobbyDmApprovedKey: approvedKey } = await import('../../../db/redis.js');
    const deps = makeDeps({ [approvedKey(uid, targetId)]: '1' });
    const captured = [];
    const socket = makeSocket({ user: { id: uid, name: 'Sender' } });
    registerLobbyChatHandlers(makeIo(captured), socket, deps);
    let ack;
    await invokeHandler(
      socket, 'lobby:dm:send',
      { toUserId: targetId, text: 'hi there' },
      (a) => { ack = a; },
    );
    assert.equal(ack.ok, true);
    assert.ok(ack.message);
    const recv = captured.find((e) => e.event === 'lobby:dm:recv');
    assert.ok(recv, 'lobby:dm:recv must be emitted to target');
    assert.equal(recv.room, `user:${targetId}`);
    assert.equal(recv.data.message.text, 'hi there');
  });

  it('rejects send when sender has blocked target', async () => {
    const uid = 'send-blocker';
    const targetId = 'send-blocked-target';
    const { lobbyDmApprovedKey: approvedKey } = await import('../../../db/redis.js');
    const deps = makeDeps(
      { [approvedKey(uid, targetId)]: '1' },
      { [uid]: [targetId] },
    );
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(
      socket, 'lobby:dm:send',
      { toUserId: targetId, text: 'blocked send' },
      (a) => { ack = a; },
    );
    assert.equal(ack.code, 403);
  });

  it('rejects send when target has blocked sender', async () => {
    const uid = 'send-blocked-sender';
    const targetId = 'send-blocks-sender-target';
    const { lobbyDmApprovedKey: approvedKey } = await import('../../../db/redis.js');
    const deps = makeDeps(
      { [approvedKey(uid, targetId)]: '1' },
      { [targetId]: [uid] },
    );
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(
      socket, 'lobby:dm:send',
      { toUserId: targetId, text: 'blocked receive' },
      (a) => { ack = a; },
    );
    assert.equal(ack.code, 403);
  });

  it('rejects self-send', async () => {
    const uid = 'send-self';
    const deps = makeDeps();
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(
      socket, 'lobby:dm:send',
      { toUserId: uid, text: 'hi me' },
      (a) => { ack = a; },
    );
    assert.equal(ack.code, 400);
  });
});

describe('lobby:dm:block — in-chat block', () => {
  it('registers handler', () => {
    const socket = makeSocket();
    registerLobbyChatHandlers(makeIo(), socket, makeDeps());
    assert.ok(typeof socket._handlers['lobby:dm:block'] === 'function');
  });

  it('calls blockUser, removes approved key, emits lobby:dm:blocked to target', async () => {
    const uid = 'inchat-blocker';
    const targetId = 'inchat-blocked';
    const { lobbyDmApprovedKey: approvedKey } = await import('../../../db/redis.js');
    const deps = makeDeps({ [approvedKey(uid, targetId)]: '1' });
    const captured = [];
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(captured), socket, deps);

    let ack;
    await invokeHandler(socket, 'lobby:dm:block', { toUserId: targetId }, (a) => { ack = a; });

    assert.equal(ack.ok, true);

    // blockUser called
    assert.equal(deps.blockCalls.length, 1);
    assert.equal(deps.blockCalls[0].blockerId, uid);
    assert.equal(deps.blockCalls[0].blockedId, targetId);

    // Approved key removed
    const stillApproved = await deps.redis.exists(approvedKey(uid, targetId));
    assert.equal(stillApproved, 0, 'Approved key must be deleted on in-chat block');

    // Target notified
    const blocked = captured.find((e) => e.event === 'lobby:dm:blocked');
    assert.ok(blocked, 'lobby:dm:blocked must be emitted to target');
    assert.equal(blocked.room, `user:${targetId}`);
    assert.equal(blocked.data.byUserId, uid);
  });

  it('rejects self-block', async () => {
    const uid = 'inchat-self';
    const deps = makeDeps();
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);
    let ack;
    await invokeHandler(socket, 'lobby:dm:block', { toUserId: uid }, (a) => { ack = a; });
    assert.equal(ack.code, 400);
  });
});

// ── Block / Unblock reversibility tests ──────────────────────────────────────
//
// These tests verify that blocking is reversible and that state is consistent
// after block and unblock operations.

describe('block/unblock — mock service reversibility', () => {
  it('blockUser creates an active restriction visible via getBlockList', async () => {
    const svc = makeMockBlockSvc();
    await svc.blockUser('userA', 'userB');
    const list = await svc.getBlockList('userA');
    assert.ok(list.includes('userB'), 'userB must appear in userA block list after block');
  });

  it('unblockUser removes the restriction from getBlockList', async () => {
    const svc = makeMockBlockSvc({ userA: ['userB'] });
    await svc.unblockUser('userA', 'userB');
    const list = await svc.getBlockList('userA');
    assert.ok(!list.includes('userB'), 'userB must not appear in userA block list after unblock');
  });

  it('duplicate blockUser is idempotent — target appears exactly once', async () => {
    const svc = makeMockBlockSvc();
    await svc.blockUser('userA', 'userB');
    await svc.blockUser('userA', 'userB');
    const list = await svc.getBlockList('userA');
    assert.equal(list.filter((id) => id === 'userB').length, 1, 'Duplicate block must not add duplicates');
  });

  it('duplicate unblockUser is idempotent — safe to call when not blocked', async () => {
    const svc = makeMockBlockSvc({ userA: ['userB'] });
    await svc.unblockUser('userA', 'userB');
    // Second unblock on an already-removed entry must not throw
    await svc.unblockUser('userA', 'userB');
    const list = await svc.getBlockList('userA');
    assert.ok(!list.includes('userB'), 'Block list must remain clean after double unblock');
  });

  it('block is directional — blocking A→B does not block B→A', async () => {
    const svc = makeMockBlockSvc();
    await svc.blockUser('userA', 'userB');
    const listB = await svc.getBlockList('userB');
    assert.ok(!listB.includes('userA'), 'B→A direction must be unaffected by A blocking B');
  });
});

describe('lobby:dm:request — DM restored after unblock', () => {
  it('rejects DM while block is active, then allows it after unblock', async () => {
    const uid = 'unblock-dm-sender';
    const targetId = 'unblock-dm-target';

    // Target blocks sender
    const svc = makeMockBlockSvc({ [targetId]: [uid] });
    const deps = { redis: makeMockRedis(), ...svc };
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);

    // First request — must be rejected (target blocks sender)
    let ack1;
    await invokeHandler(socket, 'lobby:dm:request', { toUserId: targetId }, (a) => { ack1 = a; });
    assert.equal(ack1.code, 403, 'DM must be rejected while block is active');

    // Simulate unblock
    await svc.unblockUser(targetId, uid);

    // Register fresh handler on same socket so the new getBlockList call sees the updated state
    const socket2 = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket2, deps);

    let ack2;
    await invokeHandler(socket2, 'lobby:dm:request', { toUserId: targetId }, (a) => { ack2 = a; });
    assert.ok(ack2.ok || ack2.pending, 'DM must be allowed after unblock');
  });
});

describe('lobby:dm:block — unblockUser is not called by block handler (unblock is REST-only)', () => {
  it('block handler populates blockCalls but not unblockCalls', async () => {
    const uid = 'block-handler-check';
    const targetId = 'block-handler-target';
    const { lobbyDmApprovedKey: approvedKey } = await import('../../../db/redis.js');
    const svc = makeMockBlockSvc({ [uid]: [] });
    const deps = { redis: makeMockRedis({ [approvedKey(uid, targetId)]: '1' }), ...svc };
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket, deps);

    await invokeHandler(socket, 'lobby:dm:block', { toUserId: targetId }, () => {});

    assert.equal(svc.blockCalls.length, 1, 'blockUser must be called once');
    assert.equal(svc.unblockCalls.length, 0, 'unblockUser must not be called by the block handler');
  });
});

after(() => {
  // Nothing to clean up globally; each test clears its own slowmode state.
});
