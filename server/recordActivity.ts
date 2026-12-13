import { type Pool } from 'pg'

const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

export const recordActivity = async (pool: Pool, session: Buffer, input: unknown) => {
  if (input && typeof input === 'object' && 'id' in input && 'kind' in input &&
    typeof input.id === 'string' && UUID.test(input.id)) {
    const { id, kind } = input

    if (kind === 'presence' && 'seconds' in input && typeof input.seconds === 'number' &&
      Number.isInteger(input.seconds) && input.seconds >= 0 && input.seconds <= 604800) {
      const { rowCount } = await pool.query(`INSERT INTO play_sessions(player_id,id,seconds)
        SELECT player_id,$2,$3 FROM guest_sessions WHERE token_hash=$1 AND expires_at>now()
        ON CONFLICT(player_id,id) DO UPDATE SET last_seen=now(),
        seconds=greatest(play_sessions.seconds,excluded.seconds)`, [session, id, input.seconds])

      return rowCount === 1
    }
    if ((kind === 'quick' || kind === 'campaign') && 'victory' in input &&
      (input.victory === null || typeof input.victory === 'boolean')) {
      const { rowCount } = await pool.query(`WITH actor AS (
          SELECT player_id FROM guest_sessions WHERE token_hash=$1 AND expires_at>now()
        ), battle AS (
          INSERT INTO matches(id,mode,finished_at)
          SELECT $2,$3,CASE WHEN $4::boolean IS NOT NULL THEN now() END FROM actor
          ON CONFLICT(id) DO UPDATE SET finished_at=coalesce(matches.finished_at,excluded.finished_at)
          WHERE matches.mode=excluded.mode AND EXISTS (
            SELECT 1 FROM match_players JOIN actor USING(player_id) WHERE match_id=$2
          ) RETURNING id
        )
        INSERT INTO match_players(match_id,player_id,victory)
        SELECT id,player_id,$4 FROM battle CROSS JOIN actor
        ON CONFLICT(match_id,player_id) DO UPDATE SET victory=coalesce(match_players.victory,excluded.victory)`,
      [session, id, kind, input.victory])

      return rowCount === 1
    }
  }
  return false
}
