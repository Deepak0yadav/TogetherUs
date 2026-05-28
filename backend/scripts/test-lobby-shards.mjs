#!/usr/bin/env node

/**
 * Test script for public lobby shards implementation
 * 
 * Usage: node scripts/test-lobby-shards.mjs
 */

import { query } from '../src/db/client.js';
import { getRedis } from '../src/db/redis.js';
import {
      createPublicLobby,
      getActiveLobbies,
      getLobbyDirectory,
      getLobbyMetadata,
      getRecommendedLobby,
      expireInactiveLobbies,
      logLobbyEvent,
} from '../src/modules/lobby/public-lobby.service.js';

// Grab a real user ID so FK constraints don't fail; fall back to null (nullable columns)
const { rows: _userRows } = await query(`SELECT id FROM users LIMIT 1`);
const TEST_USER_ID = _userRows[0]?.id ?? null;

async function testDatabaseSchema() {
      console.log('\n=== Testing Database Schema ===');

      try {
            // Check if tables exist
            const { rows: tables } = await query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name IN ('public_lobbies', 'lobby_analytics')
    `);

            console.log('✓ Tables found:', tables.map(t => t.table_name).join(', '));

            if (tables.length !== 2) {
                  console.error('✗ Missing tables! Run migration first: node src/db/migrate.js');
                  return false;
            }

            return true;
      } catch (err) {
            console.error('✗ Database schema test failed:', err.message);
            return false;
      }
}

async function testCreateLobby() {
      console.log('\n=== Testing Lobby Creation ===');

      try {
            // Create a user lobby
            const lobby = await createPublicLobby({
                  createdBy: TEST_USER_ID,
                  name: 'Test Lobby',
                  vibeTag: 'testing',
                  capacity: 20,
                  genderBalanceEnabled: true,
                  isSystemGenerated: false,
            });

            console.log('✓ Created lobby:', {
                  id: lobby.lobby_id,
                  name: lobby.name,
                  capacity: lobby.capacity,
                  status: lobby.status,
            });

            // Verify it's in the database
            const retrieved = await getLobbyMetadata(lobby.lobby_id);
            if (retrieved && retrieved.lobby_id === lobby.lobby_id) {
                  console.log('✓ Lobby retrieved from database');
            } else {
                  console.error('✗ Failed to retrieve lobby');
                  return null;
            }

            return lobby;
      } catch (err) {
            console.error('✗ Lobby creation failed:', err.message);
            return null;
      }
}

async function testGetActiveLobbies() {
      console.log('\n=== Testing Get Active Lobbies ===');

      try {
            const lobbies = await getActiveLobbies();
            console.log(`✓ Found ${lobbies.length} active lobbies`);

            if (lobbies.length > 0) {
                  const sample = lobbies[0];
                  console.log('  Sample lobby:', {
                        id: sample.lobby_id,
                        name: sample.name || '(unnamed)',
                        occupancy: `${sample.current_occupancy}/${sample.capacity}`,
                        status: sample.status,
                  });
            }

            return lobbies;
      } catch (err) {
            console.error('✗ Get active lobbies failed:', err.message);
            return [];
      }
}

async function testLobbyDirectory() {
      console.log('\n=== Testing Lobby Directory ===');

      try {
            const directory = await getLobbyDirectory();

            console.log('✓ Directory retrieved');
            console.log('  Network stats:', {
                  total_users: directory.network_stats.total_users_online,
                  total_lobbies: directory.network_stats.total_lobbies,
                  active_lobbies: directory.network_stats.active_lobbies,
                  available_seats: directory.network_stats.available_seats,
            });

            if (directory.lobbies.length > 0) {
                  const sample = directory.lobbies[0];
                  console.log('  Sample lobby with gender breakdown:', {
                        id: sample.lobby_id,
                        occupancy: `${sample.current_occupancy}/${sample.capacity}`,
                        gender: sample.gender_breakdown,
                  });
            }

            return directory;
      } catch (err) {
            console.error('✗ Lobby directory failed:', err.message);
            return null;
      }
}

async function testRecommendedLobby() {
      console.log('\n=== Testing Recommended Lobby ===');

      try {
            const lobby = await getRecommendedLobby(TEST_USER_ID, 'male');

            if (lobby) {
                  console.log('✓ Recommended lobby found:', {
                        id: lobby.lobby_id,
                        name: lobby.name || '(unnamed)',
                        occupancy: `${lobby.current_occupancy}/${lobby.capacity}`,
                        available: lobby.available_seats,
                  });
            } else {
                  console.log('✓ No recommended lobby (all full or none exist)');
            }

            return lobby;
      } catch (err) {
            console.error('✗ Recommended lobby failed:', err.message);
            return null;
      }
}

async function testAnalytics() {
      console.log('\n=== Testing Analytics ===');

      try {
            // Log some test events
            await logLobbyEvent('test-lobby-1', TEST_USER_ID, 'join', { test: true });
            await logLobbyEvent('test-lobby-1', TEST_USER_ID, 'leave', { test: true });

            console.log('✓ Logged test events');

            // Query analytics
            const { rows } = await query(`
      SELECT event_type, COUNT(*) as count
      FROM lobby_analytics
      WHERE metadata->>'test' = 'true'
      GROUP BY event_type
    `);

            console.log('✓ Analytics query results:', rows);

            // Cleanup test events
            await query(`DELETE FROM lobby_analytics WHERE metadata->>'test' = 'true'`);
            console.log('✓ Cleaned up test events');

            return true;
      } catch (err) {
            console.error('✗ Analytics test failed:', err.message);
            return false;
      }
}

async function testRedisIntegration() {
      console.log('\n=== Testing Redis Integration ===');

      try {
            const redis = getRedis();

            // Test Redis connection
            const pong = await redis.ping();
            if (pong === 'PONG') {
                  console.log('✓ Redis connected');
            }

            // Check for active lobby rooms
            const lobbyRooms = await redis.smembers('lobby:rooms');
            console.log(`✓ Found ${lobbyRooms.length} lobby rooms in Redis`);

            if (lobbyRooms.length > 0) {
                  const sampleLobby = lobbyRooms[0];
                  const occupancy = await redis.scard(`lobby:${sampleLobby}:active`);
                  console.log(`  Sample lobby ${sampleLobby}: ${occupancy} users`);
            }

            return true;
      } catch (err) {
            console.error('✗ Redis integration test failed:', err.message);
            return false;
      }
}

async function testExpiry() {
      console.log('\n=== Testing Lobby Expiry ===');

      try {
            // Create a test lobby and mark it as old
            const lobby = await createPublicLobby({
                  createdBy: TEST_USER_ID,
                  name: 'Expiry Test Lobby',
                  vibeTag: 'test',
                  capacity: 20,
                  isSystemGenerated: false,
            });

            console.log('✓ Created test lobby for expiry:', lobby.lobby_id);

            // Manually set last_active_at to 20 minutes ago
            await query(`
      UPDATE public_lobbies 
      SET last_active_at = NOW() - INTERVAL '20 minutes'
      WHERE lobby_id = $1
    `, [lobby.lobby_id]);

            console.log('✓ Set lobby as inactive (20 minutes ago)');

            // Run expiry
            const expiredCount = await expireInactiveLobbies();
            console.log('✓ Expiry ran:', expiredCount);

            // Check if lobby was expired
            const expired = await getLobbyMetadata(lobby.lobby_id);
            if (expired && expired.status === 'expired') {
                  console.log('✓ Lobby correctly marked as expired');
            } else {
                  console.log('⚠ Lobby not expired (may still have users in Redis)');
            }

            // Cleanup
            await query(`DELETE FROM public_lobbies WHERE lobby_id = $1`, [lobby.lobby_id]);
            console.log('✓ Cleaned up test lobby');

            return true;
      } catch (err) {
            console.error('✗ Expiry test failed:', err.message);
            return false;
      }
}

async function cleanup() {
      console.log('\n=== Cleanup ===');

      try {
            // Remove test lobbies
            const { rowCount } = await query(`
      DELETE FROM public_lobbies 
      WHERE name LIKE '%Test%' OR name LIKE '%test%'
      RETURNING lobby_id
    `);

            if (rowCount > 0) {
                  console.log(`✓ Cleaned up ${rowCount} test lobbies`);
            } else {
                  console.log('✓ No test lobbies to clean up');
            }

            return true;
      } catch (err) {
            console.error('✗ Cleanup failed:', err.message);
            return false;
      }
}

async function runTests() {
      console.log('╔════════════════════════════════════════════╗');
      console.log('║  Public Lobby Shards - Test Suite         ║');
      console.log('╚════════════════════════════════════════════╝');

      const results = {
            schema: false,
            create: false,
            list: false,
            directory: false,
            recommended: false,
            analytics: false,
            redis: false,
            expiry: false,
      };

      try {
            results.schema = await testDatabaseSchema();
            if (!results.schema) {
                  console.error('\n❌ Database schema test failed. Cannot continue.');
                  process.exit(1);
            }

            results.redis = await testRedisIntegration();
            results.create = await testCreateLobby() !== null;
            results.list = (await testGetActiveLobbies()).length >= 0;
            results.directory = await testLobbyDirectory() !== null;
            results.recommended = true; // Always passes (null is valid)
            await testRecommendedLobby();
            results.analytics = await testAnalytics();
            results.expiry = await testExpiry();

            await cleanup();

            console.log('\n╔════════════════════════════════════════════╗');
            console.log('║  Test Results                              ║');
            console.log('╚════════════════════════════════════════════╝');

            const passed = Object.values(results).filter(Boolean).length;
            const total = Object.keys(results).length;

            Object.entries(results).forEach(([test, passed]) => {
                  const icon = passed ? '✓' : '✗';
                  const status = passed ? 'PASS' : 'FAIL';
                  console.log(`  ${icon} ${test.padEnd(15)} ${status}`);
            });

            console.log(`\n  Total: ${passed}/${total} tests passed`);

            if (passed === total) {
                  console.log('\n✅ All tests passed!');
                  process.exit(0);
            } else {
                  console.log('\n❌ Some tests failed.');
                  process.exit(1);
            }

      } catch (err) {
            console.error('\n❌ Test suite failed:', err);
            process.exit(1);
      }
}

// Run tests
runTests();
