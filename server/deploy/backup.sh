#!/bin/bash
set -euo pipefail
archive="profiles-$(date -u +%Y%m%d-%H%M%S).dump"
psql -X -v ON_ERROR_STOP=1 -d vibe_profiles -c 'DELETE FROM guest_sessions WHERE expires_at <= now()'
pg_dump -Fc -d vibe_profiles -f "$archive.tmp"
pg_restore -l "$archive.tmp" >/dev/null
mv "$archive.tmp" "$archive"
find . -maxdepth 1 -type f -name 'profiles-*.dump' -mtime +14 -delete
