import { query } from '../../db/client.js';

export async function incrementMatchedPairs() {
  await query(
    `
    UPDATE matched_pairs_stats
    SET
      total_pairs_matched = total_pairs_matched + 1,
      last_updated_at = NOW()
    WHERE id = 1
    `
  );
}

export async function getMatchedPairsCount() {
  const result = await query(
    `
    SELECT total_pairs_matched
    FROM matched_pairs_stats
    WHERE id = 1
    `
  );
  return Number(result.rows[0]?.total_pairs_matched ?? 0);
}

export async function incrementLobbyMatchedPairs(lobbyId) {
  if (!lobbyId) return;

  await query(
    `
    INSERT INTO public_room_pair_stats (lobby_id, total_pairs_matched, last_updated_at)
    VALUES ($1, 1, NOW())
    ON CONFLICT (lobby_id) DO UPDATE
    SET
      total_pairs_matched = public_room_pair_stats.total_pairs_matched + 1,
      last_updated_at = NOW()
    `,
    [String(lobbyId)]
  );
}

export async function getLobbyMatchedPairsCount(lobbyId) {
  if (!lobbyId) return 0;

  const result = await query(
    `
    SELECT total_pairs_matched
    FROM public_room_pair_stats
    WHERE lobby_id = $1
    `,
    [String(lobbyId)]
  );

  return Number(result.rows[0]?.total_pairs_matched ?? 0);
}
