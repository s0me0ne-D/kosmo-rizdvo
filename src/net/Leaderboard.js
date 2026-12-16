// World leaderboard on Supabase (steps 16-17). No accounts: the browser only has
// the public anon/publishable key, reads the `scores` table and writes through
// the validated `start_run` / `submit_score` RPCs (see supabase/schema.sql).
//
// Every call resolves (never throws) so the game keeps running offline, without
// keys or when the server is down:
//   startRun()       → Run (call when a game starts; finish() it at game over)
//   fetchTop10()     → { ok: true, rows } | { ok: false, error }
//   submitResult(..) → { ok: true, id, rank } | { ok: false, error, queued }
//   flushPending()   → sends results that failed earlier because of the network
// The server only accepts a result with the one-time run id of that game and
// checks its duration against the server's own clock (anti-cheat).
//
// Names come from other players: always render them with textContent, never
// innerHTML. (The server already allows only letters, digits, space, _, - and ').
// error is one of: 'offline' (no keys / no network), 'timeout', 'rate_limited',
// 'invalid_name', 'impossible_result', 'invalid_result', 'invalid_run', 'no_run', 'server'.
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
        // No silent retries: the game has its own 5 s timeout and offline queue,
        // and the "no connection" message should appear at once.
        db: { retry: false },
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

/** Asks the server for a one-time run id; null when that fails. */
async function requestRun() {
  const { data, error } = await run((sb) => sb.rpc('start_run', { p_session_id: sessionId() }));
  return error || typeof data !== 'string' ? null : data;
}

const RUN_RETRY_MS = 15000;

/**
 * The server-side clock of one game. It asks for a run id at once and, if the
 * network is down, keeps retrying every 15 s while the game goes on. The server
 * allows at most the time since it created the run, measured when the result
 * arrives; a run that started late covers less, so ticket() trims the duration
 * to the time since the id came back (never more than the server allows).
 */
export class Run {
  constructor() {
    this.id = null;
    this.startedAt = 0; // Date.now() when the id came back (the server's run started before that)
    this.endedAt = 0;
    this.timer = 0;
    this.pending = null;
    if (leaderboardEnabled) this.#try();
  }

  #try() {
    if (this.endedAt || this.id) return;
    this.pending = requestRun().then((id) => {
      this.pending = null;
      if (id) {
        // Kept even if it arrives after the game ended: the server measures up to the submit.
        this.id = id;
        this.startedAt = Date.now();
      } else if (!this.endedAt) {
        this.timer = setTimeout(() => this.#try(), RUN_RETRY_MS);
      }
    });
  }

  /** The game is over: stop retrying. */
  finish() {
    if (!this.endedAt) this.endedAt = Date.now();
    clearTimeout(this.timer);
  }

  /** { runId, durationMs } for submit, or null when this game has no usable run. */
  ticket(durationMs) {
    if (!this.id) return null;
    const wall = Date.now() - this.startedAt;
    const ms = Math.min(Math.round(durationMs), wall);
    return ms >= 1000 ? { runId: this.id, durationMs: ms } : null;
  }
}

export function startRun() {
  return new Run();
}

/** Sends one result. The server validates everything again. */
async function submit({ name, score, round, durationMs, runId }) {
  const { data, error } = await run((sb) =>
    sb.rpc('submit_score', {
      p_name: name,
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

// ---- Offline queue: results that could not be sent wait in localStorage ----
const PENDING = 'pendingScores';
const PENDING_MAX = 10;
const PENDING_TTL_MS = 23 * 60 * 60 * 1000; // the server forgets runs after 24 h
const RETRYABLE = ['offline', 'timeout', 'server'];

function pending() {
  const list = Storage.get(PENDING, []);
  return Array.isArray(list) ? list.filter((p) => p && typeof p.runId === 'string' && Date.now() - p.at < PENDING_TTL_MS) : [];
}

function savePending(list) {
  Storage.set(PENDING, list.slice(-PENDING_MAX));
}

/** How many results are waiting to be sent. */
export function pendingCount() {
  return pending().length;
}

let flushing = null;
let flushTimer = 0;

/** Sends waiting results one by one; stops at the first network problem. */
export function flushPending() {
  if (!leaderboardEnabled || flushing) return flushing ?? Promise.resolve(0);
  flushing = (async () => {
    let sent = 0;
    let list = pending();
    while (list.length) {
      const res = await submit(list[0]);
      if (!res.ok && RETRYABLE.includes(res.error)) break;
      if (!res.ok && res.error === 'rate_limited') {
        clearTimeout(flushTimer);
        flushTimer = setTimeout(() => flushPending(), 35000); // the per-session cooldown is 30 s
        break;
      }
      if (res.ok) sent++;
      list = pending().filter((p) => p.runId !== list[0].runId); // sent, or rejected for good
      savePending(list);
    }
    savePending(list);
    return sent;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/**
 * Sends a finished game: { name, score, round, durationMs, run }.
 * If the network fails, the result waits in the queue (queued: true) and goes
 * out on the next 'online' event or the next start of the game.
 */
export async function submitResult({ name, score, round, durationMs, run: gameRun }) {
  const clean = cleanName(name);
  if (!isValidName(clean)) return { ok: false, error: 'invalid_name', queued: false };
  if (!leaderboardEnabled) return { ok: false, error: 'offline', queued: false };
  await gameRun?.pending; // a run id that is on its way
  const t = gameRun?.ticket(durationMs);
  if (!t) return { ok: false, error: 'no_run', queued: false };
  const entry = { name: clean, score, round, durationMs: t.durationMs, runId: t.runId, at: Date.now() };
  const res = await submit(entry);
  if (!res.ok && RETRYABLE.includes(res.error)) {
    savePending([...pending().filter((p) => p.runId !== entry.runId), entry]);
    return { ...res, queued: true };
  }
  if (res.ok) flushPending(); // the network is fine: send what waited
  return { ...res, queued: false };
}

/** Starts the offline queue: try now and whenever the browser is back online. */
export function initLeaderboard() {
  if (!leaderboardEnabled) return;
  window.addEventListener('online', () => flushPending());
  if (pendingCount()) setTimeout(() => flushPending(), 2000);
}

// ---- Names ----
export const NAME_MIN = 2;
export const NAME_MAX = 16;
const NAME_RE = /^[A-Za-zА-Яа-яҐЄІЇґєії0-9 _'ʼ-]+$/;

/** Trims and collapses spaces (the server does the same). */
export function cleanName(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ');
}

/** Same rule as the server: 2-16 Ukrainian/Latin letters, digits, space, _, - and the apostrophe. */
export function isValidName(name) {
  return name.length >= NAME_MIN && name.length <= NAME_MAX && NAME_RE.test(name);
}
