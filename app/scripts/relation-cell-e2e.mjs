// שלב 10: בדיקת e2e לתא "סוג הקשר" (עד 3 סוגים, "+N", Popover). שימוש: node relation-cell-e2e.mjs <outDir>
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out = process.argv[2] ?? '.'; fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'http://localhost:5173';
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const ORDER = ['בעלים רשום', 'מפעיל', 'מנהל ISM', 'מנהל טכני', 'מנהל מסחרי', 'בעלים נהנה', 'סוכן'];
const rowOf = (name) => `(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes(${JSON.stringify(name)})))()`;

for (const w of [1280, 1920]) for (const th of ['dark', 'light']) {
  await p.setViewport({ width: w, height: 900 });
  await p.evaluateOnNewDocument((t) => { try { localStorage.setItem('sea-theme', t); } catch {} }, th);
  await p.goto(`${base}/companies?fmin=0&size=50`, { waitUntil: 'networkidle0' });
  await p.evaluate((t) => (document.documentElement.dataset.theme = t), th); await wait(900);
  const tag = `[${w} ${th}]`;
  const info = await p.evaluate((rowsJs) => {
    const get = (name) => { const r = eval(rowsJs.replace('NAME', name)); const c = r.querySelector('.rel-types'); const m = c.querySelector('.rel-more');
      return { visible: [...c.querySelectorAll('.rel-text > span')].length, more: m?.textContent ?? null, label: m?.getAttribute('aria-label') ?? null, title: c.getAttribute('title'), h: Math.round(r.getBoundingClientRect().height), one: c.getBoundingClientRect().height <= 24, cut: c.querySelector('.rel-text').scrollWidth > c.querySelector('.rel-text').clientWidth, text: c.querySelector('.rel-text').textContent.replace(/\s+/g, ' ') }; };
    return { two: get('Aegean Bulk'), five: get('Atlantic Maritime'), seven: get('Universal Ship') };
  }, "(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes('NAME')))()");
  console.log(tag, JSON.stringify(info));
  ok(info.two.more === null && info.two.visible === 2, `${tag} 2 types: both visible, no +N`);
  ok(info.five.visible === 3 && info.five.more === '+2' && info.five.label === 'עוד 2 סוגי קשר', `${tag} 5 types: 3 visible, +2, aria-label`);
  ok(info.seven.visible === 3 && info.seven.more === '+4' && info.seven.label === 'עוד 4 סוגי קשר', `${tag} 7 types: 3 visible, +4, aria-label`);
  ok([info.two, info.five, info.seven].every((x) => x.title === null && x.one && x.h === 44), `${tag} no title, one line, row height 44`);
  const fixed = info.seven.text.indexOf('בעלים רשום') < info.seven.text.indexOf('מפעיל') && info.seven.text.indexOf('מפעיל') < info.seven.text.indexOf('מנהל ISM');
  ok(fixed, `${tag} fixed order in the cell`);
  // keyboard: focus +N of the 7-types row, Enter opens, Esc closes, Space opens, outside click closes
  const btn = await p.evaluateHandle(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes('Universal Ship')).querySelector('.rel-more'));
  await btn.evaluate((e) => e.scrollIntoView({ block: 'center' })); await btn.focus();
  await p.keyboard.press('Enter'); await wait(200);
  const pop = await p.$$eval('.rel-pop li', (a) => a.map((li) => li.textContent.trim()));
  ok(pop.length === 7 && ORDER.every((t, i) => pop[i].startsWith(t)), `${tag} popover lists all 7 in fixed order with counts: ${pop.join(' | ')}`);
  ok(await p.$eval('.ui-pop[role=dialog]', (e) => e.getAttribute('aria-label') === 'סוגי הקשר של החברה'), `${tag} popover dialog`);
  ok(await btn.evaluate((e) => e.getAttribute('aria-expanded') === 'true'), `${tag} aria-expanded`);
  ok(await p.$eval('.ui-pop[role=dialog]', (e) => { const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && e.contains(top); }), `${tag} popover fully visible (not clipped by the table)`);
  if (th === 'dark' || w === 1920) await p.screenshot({ path: `${out}/popover-open-${w}-${th}.png` });
  await p.keyboard.press('Escape'); await wait(150);
  ok(!(await p.$('.rel-pop')), `${tag} Esc closes`);
  await p.keyboard.press('Space'); await wait(150);
  ok(!!(await p.$('.rel-pop')), `${tag} Space opens`);
  await p.mouse.click(20, 20); await wait(150);
  ok(!(await p.$('.rel-pop')), `${tag} outside click closes`);
  // screenshot: rows with 2, 5 and 7 types
  await p.evaluate(() => [...document.querySelectorAll('tbody tr')].find((r) => r.textContent.includes('Universal Ship')).scrollIntoView({ block: 'end' })); await wait(200);
  await p.screenshot({ path: `${out}/rows-2-5-7-${w}-${th}.png` });
}
// סינון: הנבחרים תמיד גלויים (סוכן אצל Universal), בלי הדגשה
await p.setViewport({ width: 1920, height: 900 });
await p.goto(`${base}/companies?rel=${encodeURIComponent('סוכן')}`, { waitUntil: 'networkidle0' }); await wait(800);
const filt = await p.$$eval('tbody tr', (rows) => rows.map((r) => ({ n: r.children[0].textContent, t: r.querySelector('.rel-text')?.textContent.replace(/\s+/g, ' '), w: getComputedStyle(r.querySelector('.rel-types')).fontWeight })));
console.log(JSON.stringify(filt));
const uni = filt.find((x) => x.n.includes('Universal'));
ok(uni && uni.t.includes('סוכן'), 'filter: selected type is always visible');
ok(!(await p.$('.rel-sel, .rel-dim')), 'filter: no emphasis classes');
await b.close();
process.exit(fails ? 1 : 0);
