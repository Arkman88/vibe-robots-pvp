import { createHash, randomBytes } from 'node:crypto'
import { type Pool } from 'pg'

import { type RobotProfile } from '#robot-profile'

export const linkProfile = async (pool: Pool, session: Buffer | undefined, input: unknown, sessionSeconds: number) => {
  if (input === null && session) {
    const code = randomBytes(10).toString('hex').toUpperCase()
    const hash = createHash('sha256').update(code).digest()
    const { rowCount } = await pool.query(`UPDATE guest_sessions
      SET link_hash=$2, link_until=now()+interval '10 minutes'
      WHERE token_hash=$1 AND expires_at>now()`, [session, hash])

    if (rowCount) {
      return { code }
    }
  } else if (typeof input === 'string' && /^[0-9A-F]{20}$/.test(input)) {
    const secret = randomBytes(32).toString('base64url')
    const hash = createHash('sha256').update(input).digest()
    const token = createHash('sha256').update(secret).digest()
    const { rows } = await pool.query<RobotProfile>(`WITH claimed AS (
        UPDATE guest_sessions SET link_hash=NULL, link_until=NULL
        WHERE link_hash=$1 AND link_until>now() AND expires_at>now() RETURNING player_id
      ), linked AS (
        INSERT INTO guest_sessions(token_hash, player_id, expires_at)
        SELECT $2, player_id, now()+$3 * interval '1 second' FROM claimed RETURNING player_id
      ) SELECT p.name, p.model FROM players p JOIN linked ON p.id=linked.player_id`,
    [hash, token, sessionSeconds])
    const [profile] = rows

    if (profile) {
      return { secret, profile }
    }
  }
}
