CREATE TABLE IF NOT EXISTS players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 20),
  model text NOT NULL CHECK (model IN ('Argus', 'Scout', 'Assault')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS guest_sessions (
  token_hash bytea PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS guest_expiry ON guest_sessions (expires_at);

ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS link_hash bytea;
ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS link_until timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS guest_link ON guest_sessions (link_hash) WHERE link_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS visits (
  event_key text PRIMARY KEY,
  happened_at timestamptz NOT NULL,
  kind text NOT NULL CHECK (kind IN ('site','game')),
  visitor text
);
CREATE INDEX IF NOT EXISTS visits_time ON visits (happened_at);

CREATE TABLE IF NOT EXISTS play_sessions (
  id uuid NOT NULL,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  seconds integer NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id,id)
);
CREATE INDEX IF NOT EXISTS play_seen ON play_sessions (last_seen);

CREATE TABLE IF NOT EXISTS matches (
  id uuid PRIMARY KEY,
  mode text NOT NULL CHECK (mode IN ('campaign','quick')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE TABLE IF NOT EXISTS match_players (
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  victory boolean,
  PRIMARY KEY (match_id,player_id)
);
CREATE INDEX IF NOT EXISTS match_started ON matches (started_at);
