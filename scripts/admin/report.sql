SET TIME ZONE 'Europe/Moscow';
WITH events AS (
  SELECT happened_at AS ts, kind, visitor AS browser, NULL::uuid AS player,
    NULL::integer AS seconds, NULL::boolean AS victory, false AS returning_player FROM visits
  UNION ALL
  SELECT created_at,'new',NULL,id,NULL,NULL,false FROM players
  UNION ALL
  SELECT s.started_at,'session',NULL,p.id,s.seconds,NULL,p.created_at::date<s.started_at::date
  FROM play_sessions s JOIN players p ON p.id=s.player_id
  UNION ALL
  SELECT m.started_at,m.mode,NULL,r.player_id,NULL,r.victory,false
  FROM matches m JOIN match_players r ON r.match_id=m.id
), periods AS (
  SELECT days,events.*,
    CASE WHEN days=1 THEN date_trunc('hour',ts)
         ELSE date_trunc('day',ts) END AS bucket
  FROM events CROSS JOIN (VALUES (1),(7),(30),(0)) AS ranges(days)
  WHERE days=0 OR ts>=current_date-(days-1)
), stats AS (
  SELECT days, bucket,
    count(*) FILTER (WHERE kind='site') AS site,
    count(*) FILTER (WHERE kind='game') AS game,
    count(DISTINCT browser) FILTER (WHERE kind='site') AS visitors,
    count(DISTINCT browser) FILTER (WHERE kind='game') AS launches,
    count(DISTINCT browser) AS browsers,
    count(*) FILTER (WHERE kind='new') AS created,
    count(DISTINCT player) FILTER (WHERE kind='session') AS active,
    count(DISTINCT player) FILTER (WHERE returning_player) AS returned,
    round(avg(seconds)) AS duration,
    count(*) FILTER (WHERE kind='quick') AS quick,
    count(*) FILTER (WHERE kind='campaign') AS campaign,
    count(*) FILTER (WHERE victory) AS wins,
    count(*) FILTER (WHERE NOT victory) AS losses,
    count(*) FILTER (WHERE kind='campaign' AND victory) AS completed,
    count(DISTINCT player) FILTER (WHERE kind='campaign' AND victory) AS finishers
  FROM periods GROUP BY GROUPING SETS ((days),(days,bucket))
)
SELECT json_build_object(
  'online',(SELECT count(DISTINCT player_id) FROM play_sessions WHERE last_seen>=now()-interval '90 seconds'),
  'total',(SELECT count(*) FROM players),
  'stats',coalesce((SELECT json_agg(stats ORDER BY days,bucket DESC NULLS FIRST) FROM stats),'[]')
);
