import { Storage } from '../core/Storage.js';

const KEY = 'records';
const KEEP = 10;

/** Top 10 results on this device, best first: [{score, round, at}]. */
export function localRecords() {
  const list = Storage.get(KEY, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => Number.isFinite(r?.score) && Number.isFinite(r?.round) && Number.isFinite(r?.at))
    .sort((a, b) => b.score - a.score)
    .slice(0, KEEP);
}

/** Saves a finished game; returns the best score before it. */
export function addLocalRecord(score, round) {
  const list = localRecords();
  const best = Math.max(Storage.get('best', 0) || 0, list[0]?.score ?? 0);
  if (score > 0) {
    list.push({ score, round, at: Date.now() });
    list.sort((a, b) => b.score - a.score);
    Storage.set(KEY, list.slice(0, KEEP));
  }
  if (score > best) Storage.set('best', score);
  return best;
}
