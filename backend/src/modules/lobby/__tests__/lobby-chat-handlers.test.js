/**
 * Unit tests for lobby-chat-handlers.js — Discord-like slowmode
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
    lobbyId: 'main-abc123',
    lobbyRoomName: 'lobby:main-abc123',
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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'hi' }, (a) => { ack = a; });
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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: '   ' }, (a) => { ack = a; });
    assert.equal(ack.code, 400);
    clearSlowmodeState(uid);
  });

  it('rejects text longer than 300 characters', async () => {
    const uid = 'u-long';
    clearSlowmodeState(uid);
    const socket = makeSocket({ user: { id: uid } });
    registerLobbyChatHandlers(makeIo(), socket);
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'x'.repeat(301) }, (a) => { ack = a; });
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
      { roomId: 'main-abc123', text: 'hello' },
      (a) => { ack = a; },
    );

    // Captured immediately — no setTimeout patching required
    const recv = captured.find((e) => e.event === 'lobby:chat:recv');
    assert.ok(recv, 'lobby:chat:recv must be emitted immediately');
    assert.equal(recv.room, 'lobby:main-abc123');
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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'hi' }, (a) => { ack = a; });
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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: '  hi  ' }, () => {});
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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'hi' }, () => {});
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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'hi' }, () => {});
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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'msg1' }, () => {});

    // Second send immediately — blocked by slowmode
    let ack;
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'msg2' }, (a) => { ack = a; });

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

    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'msg1' }, () => {});
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'msg2' }, () => {});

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
    await invokeHandler(socketA, 'lobby:chat:send', { roomId: 'main-abc123', text: 'from A' }, () => {});

    // B sends right after — different user, must be allowed
    let ackB;
    await invokeHandler(socketB, 'lobby:chat:send', { roomId: 'main-abc123', text: 'from B' }, (a) => { ackB = a; });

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
    await invokeHandler(socket, 'lobby:chat:send', { roomId: 'main-abc123', text: 'hello' }, (a) => { ack = a; });

    // Message is in the room right away — both "clients" (via io.to) can see it
    const recvAll = captured.filter((e) => e.event === 'lobby:chat:recv');
    assert.equal(recvAll.length, 1, 'Exactly one broadcast for the first message');
    assert.equal(recvAll[0].data.message.id, ack.messageId);

    clearSlowmodeState(uid);
  });
});

after(() => {
  // Nothing to clean up globally; each test clears its own slowmode state.
});
