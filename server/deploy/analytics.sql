GRANT SELECT, INSERT, UPDATE ON play_sessions, matches, match_players TO vibe_api;
GRANT SELECT, INSERT ON visits TO caddy;
GRANT SELECT (id, created_at) ON players TO caddy;
GRANT SELECT ON play_sessions, matches, match_players TO caddy;
