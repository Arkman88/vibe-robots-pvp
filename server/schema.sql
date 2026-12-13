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
