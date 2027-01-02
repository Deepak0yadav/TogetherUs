import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { postgresUrl } from './connection.js';

test('cloud URIs preserve the PostgreSQL endpoint, encoded credentials and options with verified TLS', () => {
  for (const suffix of ['', '&sslmode=require', '&sslmode=disable']) {
    const uri = postgresUrl('postgresql://app%40user:p%23%2F%25@db.example.test:6543/app?application_name=togetherus' + suffix);
    // Construct a client to test pg parsing without opening a network connection.
    const client = new pg.Client({ connectionString: uri });
    assert.equal(client.host, 'db.example.test');
    assert.equal(client.port, 6543);
    assert.equal(client.user, 'app@user');
    assert.equal(client.password, 'p#/%');
    assert.equal(client.database, 'app');
    assert.equal(client.connectionParameters.application_name, 'togetherus');
    assert.equal(new URL(uri).searchParams.get('sslmode'), 'verify-full');
    assert.ok(client.ssl);
    assert.notEqual(client.ssl.rejectUnauthorized, false);
  }
});

test('local and bundled PostgreSQL retain their original connection settings', () => {
  for (const host of ['localhost:55432', '127.0.0.1:55432', '[::1]:55432', 'postgres:5432']) {
    const uri = 'postgres://app:secret@' + host + '/app';
    assert.equal(postgresUrl(uri), uri);
  }
});

test('invalid URLs fail without displaying the secret', () => {
  for (const uri of ['', 'mysql://user:secret@host/app', 'tidb://host/app', 'postgres://secret@host:bad/app']) {
    assert.throws(() => postgresUrl(uri), err => /DATABASE_URL/.test(err.message) && !err.message.includes('secret'));
  }
});

test('PostgreSQL schema initializes twice without installing extensions', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  await db.exec(schema);
  const { rows } = await db.query("INSERT INTO users (email) VALUES ('local@example.test') RETURNING id");
  assert.match(rows[0].id, /^[0-9a-f-]{36}$/);
});
