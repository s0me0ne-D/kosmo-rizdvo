/**
 * The how-to-play rules, pressed into the snow: every letter and icon is a
 * groove with a soft shadow inside (light comes from the top left) and a
 * bright rim of packed snow along its lower edge. Icons get a faint tint, as
 * if the snow there is a little coloured. Everything is drawn on a canvas.
 */

const FONT = 'Rubik, system-ui, sans-serif';
const GROOVE = '#7487b6'; // bottom of a groove: shaded snow
const SHADOW = 'rgba(30, 45, 95, 0.7)'; // inner shadow at the upper edge
const RIM = 'rgba(255, 255, 255, 1)'; // packed snow along the lower edge

const TITLE = 'Як грати';
const RULES = [
  { icon: 'keys', head: 'Рух', text: 'Стрілки або WASD: одне натискання, одна клітинка. Затисни, щоб іти далі.' },
  { icon: 'gift', head: 'Мета', text: 'Збери всі подаруночки, вони полетять під ялинку. Цукерки дають очки.' },
  { icon: 'spiky', head: 'Колючки', text: 'Не торкайся їх, бо втратиш життя.' },
  { icon: 'hat', head: 'Сварлюк', text: 'Краде подарунки з-під ялинки. Влуч у нього, щоб повернути.' },
  { icon: 'star', head: 'Зірка', text: 'Дає силу: Турбо-двигун, Святковий дух, Магніт або Ракетницю.' },
  { icon: 'space', head: 'Пробіл', text: 'З Ракетницею стріляє цукеркою. Esc або P: пауза.' },
];
const FOOTER = 'Сварлюк теж тут. Клікни по снігу, якщо не боїшся.';

const TINT = { gift: '#e8384f', star: '#ffc94a', spiky: '#2e8a3a', hat: '#e8384f', keys: null, space: null };

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/** Word-wrap `text` to `width` pixels with the current ctx font. */
function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/* ---------- icons: drawn as solid shapes in a size × size box at (x, y) ---------- */

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function keyCap(ctx, x, y, s, label, w = s) {
  ctx.save();
  roundRect(ctx, x, y, w, s, s * 0.22);
  // Label cut out of the key.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.font = `800 ${s * 0.55}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + s * 0.54);
  ctx.restore();
}

function arrow(ctx, cx, cy, s, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.22);
  ctx.lineTo(s * 0.2, s * 0.06);
  ctx.lineTo(-s * 0.2, s * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function starPath(ctx, cx, cy, outer, inner, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

const ICONS = {
  keys(ctx, x, y, s) {
    // Arrow keys: one on top, three below, with arrows cut out.
    const k = s * 0.44;
    const g = s * 0.06;
    const top = [x + s / 2 - k / 2, y + s * 0.04];
    const row = y + s * 0.04 + k + g;
    const keys = [[...top, 0], [x + s / 2 - k * 1.5 - g, row, -Math.PI / 2], [x + s / 2 - k / 2, row, Math.PI], [x + s / 2 + k / 2 + g, row, Math.PI / 2]];
    for (const [kx, ky, a] of keys) {
      ctx.save();
      roundRect(ctx, kx, ky, k, k, k * 0.22);
      ctx.globalCompositeOperation = 'destination-out';
      arrow(ctx, kx + k / 2, ky + k / 2, k, a);
      ctx.restore();
    }
  },
  gift(ctx, x, y, s) {
    const bx = x + s * 0.12;
    const by = y + s * 0.36;
    const bw = s * 0.76;
    ctx.save();
    roundRect(ctx, bx, by, bw, s * 0.58, s * 0.06); // box
    roundRect(ctx, bx - s * 0.05, by - s * 0.14, bw + s * 0.1, s * 0.16, s * 0.04); // lid
    // Ribbon cut through box and lid.
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(x + s / 2 - s * 0.05, by - s * 0.14, s * 0.1, s * 0.72);
    ctx.restore();
    // Bow: two loops.
    ctx.save();
    ctx.lineWidth = s * 0.07;
    ctx.strokeStyle = ctx.fillStyle;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + s / 2 + side * s * 0.13, by - s * 0.24, s * 0.12, s * 0.08, side * 0.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  },
  spiky(ctx, x, y, s) {
    // A round Koliuchka with spikes and two eyes cut out.
    starPath(ctx, x + s / 2, y + s / 2, s * 0.48, s * 0.32, 11);
    ctx.fill();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + s / 2 + side * s * 0.11, y + s * 0.47, s * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
  hat(ctx, x, y, s) {
    // A Christmas hat with a floppy tip and a pompom.
    ctx.beginPath();
    ctx.moveTo(x + s * 0.12, y + s * 0.72);
    ctx.quadraticCurveTo(x + s * 0.3, y + s * 0.08, x + s * 0.7, y + s * 0.12);
    ctx.quadraticCurveTo(x + s * 0.86, y + s * 0.2, x + s * 0.84, y + s * 0.42);
    ctx.quadraticCurveTo(x + s * 0.74, y + s * 0.3, x + s * 0.62, y + s * 0.36);
    ctx.quadraticCurveTo(x + s * 0.8, y + s * 0.5, x + s * 0.88, y + s * 0.72);
    ctx.closePath();
    ctx.fill();
    roundRect(ctx, x + s * 0.04, y + s * 0.68, s * 0.92, s * 0.2, s * 0.1); // band
    ctx.beginPath();
    ctx.arc(x + s * 0.86, y + s * 0.5, s * 0.1, 0, Math.PI * 2); // pompom
    ctx.fill();
  },
  star(ctx, x, y, s) {
    starPath(ctx, x + s / 2, y + s * 0.52, s * 0.48, s * 0.2);
    ctx.fill();
  },
  space(ctx, x, y, s) {
    keyCap(ctx, x - s * 0.2, y + s * 0.3, s * 0.42, '', s * 1.4);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(x + s * 0.15, y + s * 0.47, s * 0.7, s * 0.06);
    ctx.restore();
  },
};

/** A six-armed snowflake made of strokes. */
function snowflake(ctx, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineWidth = r * 0.16;
  ctx.strokeStyle = ctx.fillStyle;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(r * 0.25, -r * 0.78);
    ctx.moveTo(0, -r * 0.55);
    ctx.lineTo(-r * 0.25, -r * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Turns a white-on-transparent mask into grooves pressed into the snow.
 * `depth` is the size of the shading in pixels.
 */
function engrave(mask, depth) {
  const { width: w, height: h } = mask;
  const [out, ctx] = canvas(w, h);

  // 1. Bright rim of packed snow: the shape nudged down-right, blurred a little.
  ctx.save();
  ctx.filter = `blur(${depth * 0.35}px)`;
  ctx.globalAlpha = 0.95;
  ctx.drawImage(mask, depth * 0.45, depth * 0.6);
  ctx.restore();
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = RIM;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  // 2. The groove itself.
  const [groove, g] = canvas(w, h);
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = GROOVE;
  g.fillRect(0, 0, w, h);

  // 3. Inner shadow along the upper-left edges: everything outside the
  //    shape, shifted down-right and blurred, kept only inside the shape.
  const [shade, sh] = canvas(w, h);
  sh.fillStyle = SHADOW;
  sh.fillRect(0, 0, w, h);
  sh.globalCompositeOperation = 'destination-out';
  sh.drawImage(mask, -depth * 0.35, -depth * 0.5);
  const [soft, so] = canvas(w, h);
  so.filter = `blur(${depth * 0.45}px)`;
  so.drawImage(shade, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.drawImage(soft, 0, 0);

  ctx.drawImage(groove, 0, 0);
  return out;
}

/**
 * Rules canvas of `w` × `h` pixels (transparent background), laid out to fit:
 * a title between two snowflakes, a dotted divider, one row per rule with an
 * icon, a bold heading and the text, and a playful footer.
 */
export function snowRulesCanvas(w, h) {
  const [mask, m] = canvas(w, h);
  const [tint, t] = canvas(w, h);
  m.fillStyle = '#fff';
  m.textBaseline = 'alphabetic';
  const pad = w * 0.03;

  // Find the largest text size at which everything fits.
  let size = Math.floor(w / 16);
  let rows;
  let total;
  const measure = (sz) => {
    const icon = sz * 2.1;
    const textX = icon + sz * 0.8;
    const width = w - pad * 2 - textX;
    m.font = `500 ${sz}px ${FONT}`;
    const out = RULES.map((r) => {
      m.font = `800 ${sz}px ${FONT}`;
      const headW = m.measureText(`${r.head}  `).width;
      m.font = `500 ${sz}px ${FONT}`;
      // The first line starts after the heading.
      const words = wrap(m, `${' '.repeat(Math.ceil(headW / m.measureText(' ').width))}${r.text}`, width);
      const lines = Math.max(words.length, 1);
      return { r, words, headW, height: Math.max(icon, lines * sz * 1.3), icon, textX };
    });
    m.font = `500 ${sz * 0.9}px ${FONT}`;
    const foot = wrap(m, FOOTER, w - pad * 2);
    const head = sz * 2.6;
    const body = out.reduce((a, r) => a + r.height, 0) + (out.length - 1) * sz * 0.55;
    return { out, foot, head, body, total: head + sz * 1.2 + body + sz * 1.1 + foot.length * sz * 1.2 };
  };
  for (; size > 8; size -= 1) {
    const l = measure(size);
    if (l.total <= h - pad * 2) {
      rows = l;
      total = l.total;
      break;
    }
  }
  if (!rows) return mask;

  let y = (h - total) / 2;
  // Title with a snowflake on each side.
  m.font = `800 ${size * 2.2}px ${FONT}`;
  m.textAlign = 'center';
  const titleW = m.measureText(TITLE).width;
  m.fillText(TITLE, w / 2, y + size * 2.0);
  for (const side of [-1, 1]) snowflake(m, w / 2 + side * (titleW / 2 + size * 1.2), y + size * 1.25, size * 0.75);
  y += rows.head;

  // Dotted divider with a little star in the middle.
  for (let x = w * 0.18; x <= w * 0.82; x += size * 0.55) {
    if (Math.abs(x - w / 2) < size * 0.8) continue;
    m.beginPath();
    m.arc(x, y, size * 0.09, 0, Math.PI * 2);
    m.fill();
  }
  starPath(m, w / 2, y, size * 0.35, size * 0.15);
  m.fill();
  y += size * 1.2;

  // Rules: icon on the left, bold heading and text on the right.
  m.textAlign = 'left';
  for (const row of rows.out) {
    const ix = pad;
    const iy = y + (row.height - row.icon) / 2;
    ICONS[row.r.icon](m, ix, iy, row.icon);
    if (TINT[row.r.icon]) {
      t.fillStyle = TINT[row.r.icon];
      ICONS[row.r.icon](t, ix, iy, row.icon);
    }
    const textH = row.words.length * size * 1.3;
    let ty = y + (row.height - textH) / 2 + size;
    const tx = pad + row.textX;
    m.font = `800 ${size}px ${FONT}`;
    m.fillText(row.r.head, tx, ty);
    m.font = `500 ${size}px ${FONT}`;
    row.words.forEach((line, i) => {
      m.fillText(i === 0 ? line.replace(/^ +/, '') : line, i === 0 ? tx + row.headW : tx, ty);
      ty += size * 1.3;
    });
    y += row.height + size * 0.55;
  }

  // Footer.
  y += size * 0.55;
  m.font = `italic 500 ${size * 0.9}px ${FONT}`;
  m.textAlign = 'center';
  for (const line of rows.foot) {
    m.fillText(line, w / 2, y + size * 0.9);
    y += size * 1.2;
  }

  const out = engrave(mask, Math.max(2, size * 0.14));
  // A faint tint inside the coloured icons.
  const o = out.getContext('2d');
  o.globalAlpha = 0.45;
  o.globalCompositeOperation = 'source-atop';
  o.drawImage(tint, 0, 0);
  return out;
}
