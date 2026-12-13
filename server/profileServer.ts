import { createHash, randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { Pool } from 'pg'

import { recordActivity } from '#activity'
import { linkProfile } from '#link-profile'
import { allowProfileRequest } from '#profile-limits'
import { parseProfile, type RobotProfile } from '#robot-profile'

const { ORIGIN, PORT = '18642' } = process.env
const SESSION_SECONDS = 180 * 86400
const pool = new Pool({ max: 8, connectionTimeoutMillis: 3000, statement_timeout: 4000 })
const reply = (response: ServerResponse, status: number, profile?: RobotProfile | { code: string }) => {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(profile ?? null))
}

const setSession = (response: ServerResponse, secret: string) => {
  const secure = ORIGIN?.startsWith('https://') ? '; Secure' : ''

  response.setHeader('Set-Cookie', `vibe_guest=${secret}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure}`)
}

const synchronize = async (request: IncomingMessage, response: ServerResponse) => {
  const { headers, method, url } = request
  const token = headers.cookie?.match(/(?:^|;\s*)vibe_guest=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1]
  const address = String(headers['x-profile-address'] ?? request.socket.remoteAddress)
  const activity = url === '/api/profile/activity' && method === 'POST'
  const linking = url === '/api/profile/link' && method === 'POST'
  const editing = method === 'PUT'
  const length = Number(headers['content-length'])

  if ((activity || linking || (url === '/api/profile' && (method === 'POST' || editing))) && headers.origin === ORIGIN &&
    headers['content-type'] === 'application/json' && length > 0 && length <= 1024) {
    if (allowProfileRequest(address, 'requests')) {
      return processProfile(request, response, token, linking, editing, address)
    }
    return reply(response, 429)
  }
  return reply(response, 403)
}

const processProfile = async (request: IncomingMessage, response: ServerResponse, token: string | undefined, linking: boolean, editing: boolean, address: string) => {
  let body = ''
  let input: unknown

  request.setEncoding('utf8')
  for await (const chunk of request) {
    body += chunk
  }
  try {
    input = JSON.parse(body)
  } catch {
    return reply(response, 400)
  }

  const session = token ? createHash('sha256').update(token).digest() : undefined
  const profile = parseProfile(input)

  if (request.url === '/api/profile/activity') {
    const accepted = session && await recordActivity(pool, session, input)

    return reply(response, accepted ? 200 : 400)
  }

  if (linking) {
    if (allowProfileRequest(address, 'links')) {
      const result = await linkProfile(pool, session, input, SESSION_SECONDS)

      if (result?.secret) {
        setSession(response, result.secret)
        return reply(response, 200, result.profile)
      }
      if (result?.code) {
        return reply(response, 200, { code: result.code })
      }
      return reply(response, 400)
    }
    return reply(response, 429)
  }

  if (profile || (input === null && editing === false)) {
    if (session) {
      const query = editing && profile
        ? await pool.query<RobotProfile>(`UPDATE players p SET name=$2, model=$3, updated_at=now()
            FROM guest_sessions s WHERE p.id=s.player_id AND s.token_hash=$1 AND s.expires_at>now()
            RETURNING p.name, p.model`, [session, profile.name, profile.model])
        : await pool.query<RobotProfile>(`SELECT p.name, p.model FROM players p JOIN guest_sessions s
            ON p.id=s.player_id WHERE s.token_hash=$1 AND s.expires_at>now()`, [session])
      const [current] = query.rows

      if (current) {
        return reply(response, 200, current)
      }
    }
    if (profile && allowProfileRequest(address, 'guests')) {
      const secret = randomBytes(32).toString('base64url')

      await pool.query(`WITH created AS (
        INSERT INTO players(name, model) VALUES ($1, $2) RETURNING id
      ) INSERT INTO guest_sessions(token_hash, player_id, expires_at)
        SELECT $3, id, now() + $4 * interval '1 second' FROM created`,
      [profile.name, profile.model, createHash('sha256').update(secret).digest(), SESSION_SECONDS])
      setSession(response, secret)
      return reply(response, 201, profile)
    }
    return reply(response, profile ? 429 : 200)
  }
  return reply(response, 400)
}

const server = createServer((request, response) => {
  synchronize(request, response).catch(error => {
    console.error('Profile request failed', error.code)
    reply(response, 503)
  })
})

if (ORIGIN && new URL(ORIGIN).origin === ORIGIN) {
  pool.on('error', error => console.error(error.message))
  await pool.query('DELETE FROM guest_sessions WHERE expires_at <= now()')
  server.listen(Number(PORT), '127.0.0.1', () => console.log('Profile API ready', server.address()))
} else {
  throw new Error('Set ORIGIN to the game origin')
}
