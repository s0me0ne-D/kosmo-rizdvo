// World leaderboard on Supabase (step 16). No accounts: the browser only has the
// public anon/publishable key, reads the `scores` table and writes through the
// validated `submit_score` RPC (see supabase/schema.sql).
//
// Every call resolves (never throws) so the game keeps running offline, without
// keys or when the server is down:
//   startRun()   → Promise<runId | null>  (call when a game starts)
//   fetchTop10() → { ok: true, rows } | { ok: false, error }
//   submit(...)  → { ok: true, id, rank } | { ok: false, error }
// The server only accepts a result with the one-time run id of that game and
// checks its duration against the server's own clock (anti-cheat).
//
// Names come from other players: always render them with textContent, never
// innerHTML. (The server already allows only letters, digits, space, _, - and ').
// error is one of: 'offline' (no keys / no network), 'timeout', 'rate_limited',
// 'invalid_name', 'impossible_result', 'invalid_result', 'server'.
import { Storage } from '../core/Storage.js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const TIMEOUT_MS = 5000;
const TOP = 10;
const KNOWN_ERRORS = ['rate_limited', 'invalid_name', 'impossible_result', 'invalid_result', 'invalid_session', 'invalid_run'];

/** True when the build has Supabase keys; otherwise the leaderboard is offline-only. */
export const leaderboardEnabled = Boolean(URL && KEY);

let clientPromise = null;

/** Loads supabase-js only when it is first needed, so it never slows the game's start. */
function client() {
  if (!leaderboardEnabled) return null;
  clientPromise ??= import('@supabase/supabase-js')
    .then(({ createClient }) =>
      createClient(URL, KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      }),
    )
    .catch(() => {
      clientPromise = null; // allow a retry later (e.g. the chunk failed to load offline)
      return null;
    });
  return clientPromise;
}

/** A random id for this browser, kept in localStorage; the server uses it for rate limits. */
export function sessionId() {
  let id = Storage.get('sessionId');
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) {
    id = newUuid();
    Storage.set('sessionId', id);
  }
  return id;
}

function newUuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  // Fallback for old browsers / insecure origins (e.g. a phone on http://192.168…).
  const b = new Uint8Array(16);
  globalThis.crypto?.getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => (b[i] = (Math.random() * 256) | 0));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Runs a query builder with a 5 s timeout; maps every failure to a short error code. */
async function run(build) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { error: 'offline' };
  const sb = await client();
  if (!sb) return { error: 'offline' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const { data, error } = await build(sb).abortSignal(ctrl.signal);
    if (ctrl.signal.aborted) return { error: 'timeout' };
    if (error) {
      const msg = String(error.message ?? '');
      const code = KNOWN_ERRORS.find((c) => msg.includes(c));
      if (code) return { error: code };
      // supabase-js reports a dropped connection as a "fetch failed"-style message without a status.
      return { error: /fetch|network|load failed/i.test(msg) ? 'offline' : 'server' };
    }
    return { data };
  } catch {
    return { error: ctrl.signal.aborted ? 'timeout' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

/** The world's best 10: most points first, the earlier result wins a tie. */
export async function fetchTop10() {
  const { data, error } = await run((sb) =>
    sb
      .from('scores')
      .select('id, name, score, round_reached, duration_ms, created_at')
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(TOP),
  );
  if (error) return { ok: false, error };
  const rows = (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    score: r.score,
    round: r.round_reached,
    durationMs: r.duration_ms,
    at: Date.parse(r.created_at),
  }));
  return { ok: true, rows };
}

/**
 * Asks the server to start a run when a game begins. Never rejects: resolves to
 * the run id, or null when offline / without keys (that game can't go to the world table).
 */
export function startRun() {
  if (!leaderboardEnabled) return Promise.resolve(null);
  return run((sb) => sb.rpc('start_run', { p_session_id: sessionId() })).then(({ data, error }) =>
    error || typeof data !== 'string' ? null : data,
  );
}

/** Sends a finished game. `run` is the promise from startRun(). The server validates everything again. */
export async function submit({ name, score, round, durationMs, run: runPromise }) {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (clean.length < 2 || clean.length > 16) return { ok: false, error: 'invalid_name' };
  const runId = await runPromise;
  if (!runId) return { ok: false, error: leaderboardEnabled ? 'invalid_run' : 'offline' };
  const { data, error } = await run((sb) =>
    sb.rpc('submit_score', {
      p_name: clean,
      p_score: Math.max(0, Math.floor(score)),
      p_round: Math.max(1, Math.floor(round)),
      p_duration_ms: Math.max(1000, Math.round(durationMs)),
      p_session_id: sessionId(),
      p_run_id: runId,
    }),
  );
  if (error) return { ok: false, error };
  return { ok: true, id: data?.id, rank: data?.rank };
}

export const Leaderboard = { enabled: leaderboardEnabled, startRun, fetchTop10, submit, sessionId };
