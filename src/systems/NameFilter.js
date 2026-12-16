import { CONFIG } from '../config.js';

// Latin letters that look like Cyrillic ones, so "xyй" or "cyka" spellings are caught too.
const LOOKALIKE = { a: 'а', c: 'с', e: 'е', i: 'і', k: 'к', m: 'м', o: 'о', p: 'р', x: 'х', y: 'у', b: 'в', h: 'н', t: 'т' };

function letters(s) {
  return s.toLowerCase().replace(/[^a-zа-яґєії]/g, '');
}

function cyrillic(s) {
  return s.replace(/[a-z]/g, (ch) => LOOKALIKE[ch] ?? ch);
}

/** True when the name contains one of CONFIG.names.banned (a simple filter, not a perfect one). */
export function isOffensive(name) {
  const plain = letters(String(name ?? ''));
  const mixed = cyrillic(plain);
  return CONFIG.names.banned.some((w) => {
    const stem = letters(w);
    return plain.includes(stem) || mixed.includes(cyrillic(stem));
  });
}
