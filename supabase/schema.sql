-- Kosmo-Rizdvo world leaderboard (Supabase / Postgres).
--
-- Run once in the Supabase dashboard: SQL Editor → New query → paste this file → Run.
-- It is safe to run again: it replaces the functions and keeps the tables and their data.
--
-- Security model (no accounts, the browser only has the anon/publishable key):
--   * RLS is on. The public (anon) can only SELECT a few columns of `scores`.
--   * Nobody can INSERT/UPDATE/DELETE directly. The only way in is the
--     `submit_score` function, which validates every field and applies caps.
--   * `session_id` (a random id the game keeps in localStorage) is never readable.
--   * Each game gets a one-time run id from `start_run`, so results are checked
--     against the server's clock, not only the numbers the browser sends.
--   * Names allow only letters, digits, space, _, - and the apostrophe, so they
--     can never carry HTML or script. The UI must still render them as text.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table if not exists public.scores (
  id            bigint generated always as identity primary key,
  name          text        not null check (char_length(name) between 2 and 24),
  score         integer     not null check (score >= 0),
  round_reached integer     not null check (round_reached >= 1),          -- endless game: no upper bound
  duration_ms   integer     not null check (duration_ms between 1000 and 10800000), -- 1 s .. 3 h, pauses excluded
  session_id    uuid        not null,
  created_at    timestamptz not null default now()
);

-- Names were 2-16 characters at first; databases created then get the new limit here.
alter table public.scores drop constraint if exists scores_name_check;
alter table public.scores add constraint scores_name_check check (char_length(name) between 2 and 24);

comment on table public.scores is 'Kosmo-Rizdvo world leaderboard. Written only through submit_score().';

-- Top 10 = most points first; an earlier result wins a tie.
create index if not exists scores_rank_idx    on public.scores (score desc, created_at asc);
create index if not exists scores_session_idx on public.scores (session_id, created_at desc);
create index if not exists scores_created_idx on public.scores (created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security and grants
-- ---------------------------------------------------------------------------
alter table public.scores enable row level security;

-- Start from nothing, then grant only what the game needs.
revoke all on table public.scores from anon, authenticated;
grant select (id, name, score, round_reached, duration_ms, created_at)
  on table public.scores to anon, authenticated;

drop policy if exists "scores are public to read" on public.scores;
create policy "scores are public to read"
  on public.scores for select
  to anon, authenticated
  using (true);
-- No insert/update/delete policies: direct writes are rejected.

-- ---------------------------------------------------------------------------
-- Runs: the server's own clock for every game
-- ---------------------------------------------------------------------------
-- When a game starts, the client calls start_run() and gets a one-time run id.
-- submit_score() accepts a result only with an unused run id of the same
-- session, and only if the claimed duration is not longer than the real time
-- since that run started. So a cheater cannot claim a long game (and a big
-- score) without actually waiting that long, and every run counts once.
create table if not exists public.runs (
  id         uuid        primary key default gen_random_uuid(),
  session_id uuid        not null,
  started_at timestamptz not null default now(),
  used       boolean     not null default false
);

comment on table public.runs is 'Kosmo-Rizdvo game runs (server start time). Private: only the RPC functions touch it.';

create index if not exists runs_started_idx on public.runs (started_at);
create index if not exists runs_session_idx on public.runs (session_id, started_at desc);

alter table public.runs enable row level security;
revoke all on table public.runs from anon, authenticated;
-- No policies and no grants: the API cannot read or write this table directly.

create or replace function public.start_run(p_session_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_keep              constant interval := interval '24 hours';
  c_session_per_min   constant integer  := 10;
  c_global_per_minute constant integer  := 600;
  v_id uuid;
begin
  if p_session_id is null then
    raise exception 'invalid_session' using errcode = '22023';
  end if;

  -- Old runs are useless (a game lasts at most 3 h): keep the table small.
  delete from public.runs r where r.started_at < now() - c_keep;

  if (select count(*) from public.runs r
      where r.session_id = p_session_id and r.started_at > now() - interval '1 minute') >= c_session_per_min
     or (select count(*) from public.runs r
      where r.started_at > now() - interval '1 minute') >= c_global_per_minute then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  insert into public.runs (session_id) values (p_session_id) returning id into v_id;
  return v_id;
end;
$$;

comment on function public.start_run(uuid) is 'Starts a Kosmo-Rizdvo game run; returns its one-time id for submit_score().';

revoke all on function public.start_run(uuid) from public;
grant execute on function public.start_run(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- submit_score: the only way to add a result
-- ---------------------------------------------------------------------------
-- Anti-cheat caps, taken from the balance in src/config.js (step 16; level 1 only):
--
--   * Points per second. The fastest scoring is candies + gifts with the x4 combo
--     on the turbo rocket: 5.6 cells/s x 1.6 = ~9 cells/s, 20-40 points a cell
--     => ~200 points/s. Festive spirit knocks give at most 200+400+800+1600+1600
--     = 4600 points per star, and stars come every 20-25 s => ~230 points/s.
--     Both together stay under 450 points/s, so the cap is 500 points/s.
--   * Points per round on top of that: Svarliuk's defeat (1000), stars (50) and
--     launcher hits (100) => 2000 per reached round.
--   * Easter egg: the gift buried under the info page's snow gives 10000 points
--     once per game (CONFIG.score.secretGift), so that much more is allowed.
--   * Rounds per time. Clearing level 1 (57 candies + 4 gifts) needs at least
--     ~11 s of flying even on turbo, plus the 3 s "round complete" screen, so a
--     new round cannot come faster than every 8 s.
--   * Duration up to 3 hours (pauses are not counted by the game).
--   * Rate limit: one result per 3 s from the same session_id (a double click),
--     and at most 120 results a minute from everyone (stops scripted floods).
--     Each game can be sent only once anyway (one-time run id), so short games
--     right after each other are fine. Names don't have to be unique.
--   * Run: an unused run id from start_run() of the same session, and the claimed
--     duration may not exceed the server time since that run started (+5 s slack).
--
-- Step 21 (five levels, cycle multipliers, cycle bonus) must raise these caps.
-- The first version had no run id; remove it so it cannot be used any more.
drop function if exists public.submit_score(text, integer, integer, integer, uuid);

create or replace function public.submit_score(
  p_name        text,
  p_score       integer,
  p_round       integer,
  p_duration_ms integer,
  p_session_id  uuid,
  p_run_id      uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_points_per_second constant integer := 500;
  c_points_per_round  constant integer := 2000;
  c_secret_bonus      constant integer := 10000;
  c_seconds_per_round constant integer := 8;
  c_max_duration_ms   constant integer := 3 * 60 * 60 * 1000;
  c_session_cooldown  constant interval := interval '3 seconds';
  c_global_per_minute constant integer := 120;
  c_clock_slack_ms    constant integer := 5000;

  v_name    text;
  v_seconds numeric;
  v_id      bigint;
  v_rank    bigint;
  v_started timestamptz;
begin
  -- Name: trim, collapse inner spaces, then allow only Ukrainian/Latin letters,
  -- digits, space, _, - and the apostrophe (2-24 characters).
  v_name := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  if char_length(v_name) < 2 or char_length(v_name) > 24
     or v_name !~ '^[A-Za-zА-Яа-яҐЄІЇґєії0-9 _''ʼ-]+$' then
    raise exception 'invalid_name' using errcode = '22023';
  end if;

  if p_session_id is null then
    raise exception 'invalid_session' using errcode = '22023';
  end if;

  if p_run_id is null then
    raise exception 'invalid_run' using errcode = '22023';
  end if;

  if p_score is null or p_round is null or p_duration_ms is null
     or p_score < 0 or p_round < 1
     or p_duration_ms < 1000 or p_duration_ms > c_max_duration_ms then
    raise exception 'invalid_result' using errcode = '22023';
  end if;

  v_seconds := p_duration_ms / 1000.0;

  if p_round > 1 + floor(v_seconds / c_seconds_per_round) then
    raise exception 'impossible_result' using errcode = '22023';
  end if;

  if p_score > c_points_per_second * v_seconds + c_points_per_round * p_round + c_secret_bonus then
    raise exception 'impossible_result' using errcode = '22023';
  end if;

  -- Rate limits (checked before the run, so a flood cannot burn run ids).
  if exists (
    select 1 from public.scores s
    where s.session_id = p_session_id
      and s.created_at > now() - c_session_cooldown
  ) then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if (select count(*) from public.scores s where s.created_at > now() - interval '1 minute')
     >= c_global_per_minute then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  -- The run: started on the server, by this session, not used yet, and long enough ago.
  select r.started_at into v_started
  from public.runs r
  where r.id = p_run_id and r.session_id = p_session_id and not r.used
  for update;
  if v_started is null then
    raise exception 'invalid_run' using errcode = '22023';
  end if;
  if p_duration_ms > extract(epoch from (now() - v_started)) * 1000 + c_clock_slack_ms then
    raise exception 'impossible_result' using errcode = '22023';
  end if;
  update public.runs set used = true where id = p_run_id;

  insert into public.scores (name, score, round_reached, duration_ms, session_id)
  values (v_name, p_score, p_round, p_duration_ms, p_session_id)
  returning id into v_id;

  -- 1-based place in the world table (ties: the earlier result is higher).
  select count(*) + 1 into v_rank
  from public.scores s
  where s.score > p_score or (s.score = p_score and s.id < v_id);

  return jsonb_build_object('id', v_id, 'rank', v_rank);
end;
$$;

comment on function public.submit_score(text, integer, integer, integer, uuid, uuid)
  is 'Validates and stores a Kosmo-Rizdvo result; returns {id, rank}.';

revoke all on function public.submit_score(text, integer, integer, integer, uuid, uuid) from public;
grant execute on function public.submit_score(text, integer, integer, integer, uuid, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Housekeeping
-- ---------------------------------------------------------------------------
-- Tables and functions created later in `public` must not be open to the API
-- by default; every grant has to be written out like the ones above.
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;

-- Projects created with "auto-enable RLS" get an event-trigger helper in
-- `public`. It is not meant to be called over the API, so close it there.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
