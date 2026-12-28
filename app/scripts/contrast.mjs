// שלב 9: בדיקת ניגודיות WCAG לזוגות טקסט/רקע בשני המצבים. הרצה: node scripts/contrast.mjs  (יוצא עם קוד 1 אם יש כשל)
import fs from 'node:fs';
const css = fs.readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const block = (re) => { const m = css.match(re); return m ? m[1] : ''; };
const parse = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const root = parse(block(/:root,\s*:root\[data-theme='dark'\]\s*\{([\s\S]*?)\n\}/));
const light = { ...root, ...parse(block(/:root\[data-theme='light'\]\s*\{([\s\S]*?)\n\}/)) };
const themes = { dark: root, light };

const hex = (h) => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const parseColor = (v, t) => {
  v = v.trim();
  const ref = v.match(/^var\((--[\w-]+)\)$/); if (ref) return parseColor(t[ref[1]], t);
  if (v.startsWith('#')) return { rgb: hex(v), a: 1 };
  const m = v.match(/rgba?\(([^)]+)\)/); if (m) { const p = m[1].split(',').map(Number); return { rgb: p.slice(0, 3), a: p[3] ?? 1 }; }
  throw new Error('color? ' + v);
};
const over = (fg, bg) => fg.a >= 1 ? fg.rgb : fg.rgb.map((c, i) => c * fg.a + bg[i] * (1 - fg.a));
const lum = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const BG = ['--bg-base', '--surface', '--surface-raised', '--surface-subhead', '--surface-window'];
const TEXT = ['--text-primary', '--text-secondary', '--text-tertiary', '--accent-text', '--sev-critical', '--sev-low', '--sev-medium', '--sev-high'];
const rows = [];
for (const [name, t] of Object.entries(themes)) {
  const pairs = [];
  for (const bg of BG) for (const fg of TEXT) pairs.push([fg, bg, 4.5, 'טקסט']);
  for (const bg of BG) pairs.push(['--border-strong', bg, 3, 'רכיב UI'], ['--focus', bg, 3, 'רכיב UI']);
  pairs.push(['--chart-bar', '--surface', 3, 'רכיב UI'], ['--chart-bar', '--surface-raised', 3, 'רכיב UI']); // שלב 11: עמודות הגרף
  pairs.push(['--bg-base', '--sev-critical', 4.5, 'טקסט'], ['--on-accent', '--accent', 4.5, 'טקסט'], ['--accent-text', '--accent-bg', 4.5, 'טקסט'], ['--text-primary', '--accent-bg', 4.5, 'טקסט']);
  // שלב 10: מספר הכמות בעמודת סוג הקשר: טקסט משני על --fill-ghost-hover מעל --surface (ומעל --bg-base)
  for (const base of ['--surface', '--bg-base', '--surface-raised']) {
    const baseRgb = parseColor(t[base], t).rgb;
    const bgc = over(parseColor(t['--fill-ghost-hover'], t), baseRgb);
    for (const fg of ['--text-secondary', '--text-primary']) {
      const r = ratio(parseColor(t[fg], t).rgb, bgc);
      rows.push({ theme: name, fg, bg: `--fill-ghost-hover על ${base}`, kind: 'טקסט', min: 4.5, ratio: +r.toFixed(2), ok: r >= 4.5 });
    }
  }
  for (const [fg, bg, min, kind] of pairs) {
    const bgc = over(parseColor(t[bg], t), [0, 0, 0]);
    const fgc = over(parseColor(t[fg], t), bgc);
    const r = ratio(fgc, bgc);
    rows.push({ theme: name, fg, bg, kind, min, ratio: +r.toFixed(2), ok: r >= min });
  }
}
const fails = rows.filter((r) => !r.ok);
if (process.argv.includes('--all')) console.table(rows);
console.log(`זוגות: ${rows.length}, עוברים: ${rows.length - fails.length}, נכשלים: ${fails.length}`);
for (const f of fails) console.log(`FAIL [${f.theme}] ${f.fg} על ${f.bg} (${f.kind}, נדרש ${f.min}): ${f.ratio}`);
process.exit(fails.length ? 1 : 0);
