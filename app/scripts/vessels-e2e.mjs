/**
 * בדיקת דפדפן לבורר הכלים (שלבים 6א ו-6ב) + צילומי מסך. דורשת שרת פיתוח רץ ו-Chrome ו-puppeteer-core (`npm i --no-save puppeteer-core`).
 * הרצה: node scripts/vessels-e2e.mjs [outDir] [widths]. בודקת את קבלה 1-6 של 6ב: בלי מספרים, ✓, "הוספה לסט" ומועמדים; כותרת בלי מונה; ×, IMO,
 * שם וריבוע צבע ושחרור צבע; כלי פעיל שאינו מובחן בצבע בלבד; הודעת מגבלה באזור הכלים; "כל הכלים", "הסר הכול" ומסלול.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const OUT = process.argv[2] ?? 'audit-screenshots/stage6e-vessel-dropdown-ltr';
const widths = (process.argv[3] ?? '1920').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const problems = [];
const HEX = ['#a78bfa', '#38bdf8', '#facc15', '#f472b6', '#34d399', '#808810', '#6366f1', '#bef264', '#fbcfe8', '#2dd4bf'];
const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;

for (const w of widths) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: 900 });
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${w}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[${w}] pageerror: ${e.message}`));
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}-${w}.png` });
  await page.goto(`${BASE}/?v=v1`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.mt-setbtn');
  await sleep(500);
  const isOpen = () => page.$('.mt-setpop').then(Boolean);
  const open = async () => { if (!(await isOpen())) await page.click('.mt-setbtn'); await page.waitForSelector('.mt-setpop'); };
  const closePop = async () => { if (await isOpen()) { await page.keyboard.press('Escape'); await sleep(100); } };
  /** שורות הסט בבורר: [{ name, bg, selected, current, text }] */
  const setRows = () => page.evaluate(() => [...document.querySelectorAll('.mt-setrow:not(.all)')].map((r) => { const t = r.querySelector('.mt-swatch'); return { name: r.querySelector('.mt-setrow-name').textContent, bg: getComputedStyle(t).backgroundColor, tag: t.textContent, selected: r.getAttribute('aria-selected') === 'true', current: r.getAttribute('aria-current') === 'true', text: r.textContent, x: !!r.querySelector('.mt-setrow-x'), imo: /, IMO \d+$/.test(r.getAttribute('aria-label')), visibleImo: /IMO|\d{7}/.test(r.textContent) }; }));
  /** הוספה בדרך הקיימת: כניסה עם ?v= (כמו לחיצה במפה או בחיפוש) */
  const add = async (id) => { await closePop(); await page.evaluate((v) => { window.history.pushState({}, '', `/?v=${v}`); window.dispatchEvent(new PopStateEvent('popstate')); }, id); await sleep(300); };
  const limit = () => page.$eval('.mt-vlimit', (e) => ({ text: e.textContent, live: e.getAttribute('aria-live'), inside: !!e.closest('.mt-vbar') }));
  const btn = () => page.$eval('.mt-setbtn', (e) => ({ text: e.textContent, icons: e.querySelectorAll('svg').length, swatch: !!e.querySelector('.mt-swatch'), truncated: (() => { const n = e.querySelector('.mt-setname'); return n.scrollWidth > n.clientWidth; })() }));
  /** קבלה 1: בדרופדאון אין מספרים, אין ✓, אין "הוספה לסט" ואין מועמדים */
  const clean = async (label) => {
    const r = await page.evaluate(() => { const p = document.querySelector('.mt-setpop'); return { text: p.textContent, check: p.querySelectorAll('svg.lucide-check').length, empty: p.querySelectorAll('.mt-swatch.empty, .mt-setgroup, [aria-disabled]').length, tags: [...p.querySelectorAll('.mt-swatch')].map((e) => e.textContent).join(''), rows: p.querySelectorAll('.mt-setrow:not(.all)').length, shapes: p.querySelectorAll('.mt-setrow:not(.all) svg:not(.lucide-x)').length }; });
    assert.ok(!r.text.includes('✓') && r.check === 0 && r.shapes === 0, `[${w}] ${label}: סימני ✓ או צורות בבורר ${JSON.stringify(r)}`);
    assert.ok(!r.text.includes('הוספה לסט') && r.empty === 0 && r.tags === '', `[${w}] ${label}: מועמדים או מספרים ${JSON.stringify(r)}`);
  };

  assert.equal(await page.$('.mt-modeseg'), null);
  await open();
  await clean('כלי אחד');
  assert.equal((await setRows()).length, 1, `[${w}] הבורר מציג כלים שלא נבחרו`);
  assert.equal(await page.$eval('.mt-setrow', (e) => e.textContent.trim()), 'ALL VESSELS');
  await closePop();
  for (let i = 2; i <= 10; i++) await add(`v${i}`);
  await open();
  let rows = await setRows();
  assert.equal(rows.length, 10);
  assert.deepEqual(rows.map((r) => r.bg), HEX.map(rgb), `[${w}] צבעים לפי ההקצאה`);
  assert.ok(rows.every((r) => r.x && r.imo && r.name && !r.visibleImo), `[${w}] שורה בלי ×, IMO ב-aria-label או שם, או IMO גלוי`);
  assert.equal((await limit()).text, '', `[${w}] הודעת מגבלה לפני ניסיון`);
  // קבלה 4: הכלי הפעיל מובחן בלי להסתמך על צבע: aria-current ופס בקצה ההתחלה
  const act = rows.filter((r) => r.current);
  assert.equal(act.length, 1, `[${w}] aria-current: ${act.length}`);
  const bar = await page.$$eval('.mt-setrow:not(.all)', (l) => l.map((e) => ({ cur: e.getAttribute('aria-current') === 'true', color: getComputedStyle(e).borderInlineStartColor, w: getComputedStyle(e).borderInlineStartWidth })));
  assert.ok(bar.every((b) => (b.cur ? !b.color.includes('0, 0, 0, 0') && b.w === '2px' : b.color.includes('0, 0, 0, 0'))), `[${w}] פס התחלה: ${JSON.stringify(bar)}`);
  await clean('עשרה כלים');
  await shot('01-picker-ten');
  await closePop();
  // קבלה 2: כותרת הבורר: ריבוע צבע, שם וחץ בלבד
  let b = await btn();
  assert.deepEqual([b.icons, b.swatch, b.truncated], [1, true, false], `[${w}] כותרת הבורר: ${JSON.stringify(b)}`);
  assert.doesNotMatch(b.text, /\d|✓/, `[${w}] מונה או ✓ בכותרת: ${b.text}`);
  // קבלה 5: ניסיון להוסיף כלי 11: הודעה מוכרזת באזור הכלים, הסט לא משתנה, בלי toast, והבורר לא נפתח
  await add('v11');
  assert.deepEqual(await limit(), { text: 'אפשר לבחור עד 10 כלים. הסירי כלי כדי להוסיף', live: 'polite', inside: true });
  assert.equal(await page.$('.toast'), null);
  assert.equal(await isOpen(), false, `[${w}] הבורר נפתח לבד`);
  const bars = await page.evaluate(() => { const v = document.querySelector('.mt-vbar').getBoundingClientRect(); const m = document.querySelector('.mt-vlimit').getBoundingClientRect(); const s = document.querySelector('.mt-stack').getBoundingClientRect(); return { inside: m.top >= v.top && m.bottom <= v.bottom + 1, stackAbove: s.bottom <= v.top + 1 }; });
  assert.deepEqual(bars, { inside: true, stackAbove: true }, `[${w}] ההודעה חורגת מאזור הכלים`);
  await shot('02-limit-message');
  await open();
  assert.deepEqual((await setRows()).map((r) => r.name), rows.map((r) => r.name), `[${w}] הסט השתנה`);
  // קבלה 3: הסרה ב-× משחררת את הצבע, וההודעה נעלמת
  const removed = rows[2].name;
  await page.click(`button[aria-label="הסר ${removed} מהסט"]`); await sleep(250);
  assert.equal((await limit()).text, '', `[${w}] ההודעה נשארה אחרי הסרה`);
  await add('v11'); await open();
  const after = await setRows();
  assert.equal(after.length, 10);
  assert.equal(after[2].bg, rgb(HEX[2]), `[${w}] הצבע המשוחרר לא הוקצה`);
  assert.ok(!after.some((r) => r.name === removed));
  // "כל הכלים": נבחר בלי ✓, אין כלי מסומן, הכלים חלים על כל הסט
  await page.click('.mt-setrow.all'); await sleep(300);
  assert.match((await btn()).text, /ALL VESSELS/);
  await open();
  await clean('כל הכלים');
  assert.equal(await page.$eval('.mt-setrow.all', (e) => e.getAttribute('aria-current')), 'true');
  assert.equal(await page.$eval('.mt-setrow.all', (e) => e.textContent), 'ALL VESSELS');
  assert.equal((await setRows()).filter((r) => r.current || r.selected).length, 0);
  await shot('03-picker-all');
  await closePop();
  assert.equal(await page.$('.set-row.on'), null);
  assert.equal(await page.$('.set-list svg.lucide-check'), null, `[${w}] ✓ במגירת הסט`);
  await page.click('.set-row'); await sleep(300);
  assert.equal(await page.$eval('.set-row.on', (e) => e.getAttribute('aria-current')), 'true');
  assert.equal(await page.$('.set-list svg.lucide-check'), null);
  const tool = (label) => page.evaluate((l) => [...document.querySelectorAll('.mt-vtool')].find((x) => x.textContent.includes(l)).click(), label);
  const routeChips = () => page.$$eval('.map-chip.vessel.strong', (l) => l.map((e) => e.textContent));
  await tool('מסלול'); await sleep(900);
  let chips = await routeChips();
  assert.equal(chips.length, 10, `[${w}] מסלול לכל הסט: ${chips.length}`);
  assert.ok(chips.every((c) => !/^\d+ · /.test(c)), `[${w}] מספר בתוויות המפה`);
  assert.equal(await page.$$eval('.mt-panel .mt-swatch', (l) => l.map((e) => e.textContent).join('')), '', `[${w}] מספרים במקרא`);
  await shot('04-all-route');
  await tool('מסלול'); await sleep(400);
  await open();
  await page.evaluate(() => document.querySelectorAll('.mt-setrow:not(.all)')[1].click()); await sleep(400);
  await tool('מסלול'); await sleep(900);
  assert.equal((await routeChips()).length, 1, `[${w}] מסלול לכלי בודד`);
  // "הסר הכול"
  await open();
  await page.evaluate(() => document.querySelector('.mt-setfoot button').click()); await sleep(300);
  assert.equal(await page.$('.mt-vbar'), null);
  await page.close();
}
await browser.close();
if (problems.length) { console.error('שגיאות קונסולה:\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('vessels e2e OK', widths.join(','));
