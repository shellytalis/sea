/**
 * בדיקת דפדפן לשלב 6א (צבעי כלים ושורת "כל הכלים") + צילומי מסך. דורשת שרת פיתוח רץ ו-Chrome ו-puppeteer-core
 * (`npm i --no-save puppeteer-core`). הרצה: node scripts/vessels-e2e.mjs [outDir] [widths]
 * בודקת את קבלה 1-6: 10 צבעים לפי הטבלה, הסרת כלי 3 ושחרור הצבע, "כל הכלים" מול כלי בודד, מגבלת 10 עם הסבר מוכרז ובלי toast,
 * בלי טאבים, שם לא חתוך, וסדר לפי מספר.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const OUT = process.argv[2] ?? 'audit-screenshots/stage6a-vessel-colors';
const widths = (process.argv[3] ?? '1920').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const problems = [];
const HEX = ['#a78bfa', '#38bdf8', '#facc15', '#f472b6', '#34d399', '#fb923c', '#6366f1', '#bef264', '#f87171', '#2dd4bf'];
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
  /** שורות הסט: [{n, name, bg, selected}] */
  const setRows = () => page.evaluate(() => [...document.querySelectorAll('.mt-setrow')].filter((r) => r.querySelector('.mt-swatch:not(.empty)')).map((r) => { const t = r.querySelector('.mt-swatch'); return { n: Number(t.textContent), name: r.querySelector('.mt-setrow-name').textContent, bg: getComputedStyle(t).backgroundColor, selected: r.getAttribute('aria-selected') === 'true' }; }));
  const addRows = () => page.evaluate(() => [...document.querySelectorAll('.mt-setrow')].filter((r) => r.querySelector('.mt-swatch.empty')).map((r) => ({ name: r.querySelector('.mt-setrow-name').textContent, disabled: r.getAttribute('aria-disabled') === 'true' })));
  const addFirst = async () => { await open(); await page.evaluate(() => [...document.querySelectorAll('.mt-setrow')].find((r) => r.querySelector('.mt-swatch.empty')).click()); await sleep(250); };
  const limit = () => page.$eval('.mt-setlimit', (e) => ({ text: e.textContent, live: e.getAttribute('aria-live') }));
  const btn = () => page.$eval('.mt-setbtn', (e) => ({ text: e.textContent, truncated: (() => { const n = e.querySelector('.mt-setname'); return n.scrollWidth > n.clientWidth; })() }));

  assert.equal(await page.$('.mt-modeseg'), null, `[${w}] הטאבים עדיין קיימים`);
  await open();
  assert.equal(await page.$eval('.mt-setrow', (e) => e.textContent.trim()), 'כל הכלים', `[${w}] "כל הכלים" אינה השורה הראשונה`);
  assert.equal(await page.$('.mt-setrow.all .mt-swatch'), null, `[${w}] ל"כל הכלים" יש תג צבע`);
  assert.equal((await limit()).text, '', `[${w}] הסבר מגבלה מוקדם מדי`);
  await shot('01-picker-one-vessel');
  await closePop();

  // קבלה 1: עשרה כלים, עשרה צבעים לפי הטבלה
  for (let i = 0; i < 9; i++) await addFirst();
  await open();
  let rows = await setRows();
  assert.deepEqual(rows.map((r) => r.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], `[${w}] מספרים`);
  assert.deepEqual(rows.map((r) => r.bg), HEX.map(rgb), `[${w}] צבעים`);
  // קבלה 4: מושבתים עם הסבר מוכרז, ובלי toast
  let adds = await addRows();
  assert.ok(adds.length >= 1 && adds.every((a) => a.disabled), `[${w}] שורות לא מושבתות: ${JSON.stringify(adds)}`);
  assert.deepEqual(await limit(), { text: 'אפשר לבחור עד 10 כלים', live: 'polite' });
  await page.evaluate(() => [...document.querySelectorAll('.mt-setrow')].find((r) => r.querySelector('.mt-swatch.empty')).click());
  await sleep(200);
  assert.equal((await setRows()).length, 10, `[${w}] נוסף כלי 11`);
  assert.ok(await isOpen(), `[${w}] לחיצה על שורה מושבתת סגרה את הבורר`);
  assert.equal(await page.$('.toast'), null, `[${w}] toast`);
  await page.evaluate(() => { const l = document.querySelector('.mt-setlist'); l.scrollTop = l.scrollHeight; });
  await shot('02-picker-full-disabled');
  await closePop();
  // ניסיון להוסיף כלי 11 מבחוץ (כתובת): הבורר נפתח עם ההסבר, בלי toast
  const extra = adds[0].name;
  await page.evaluate(() => { window.history.pushState({}, '', '/?v=v11'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await sleep(500);
  if (!rows.some((r) => r.name === 'DESERT WIND')) {
    assert.ok(await isOpen(), `[${w}] הבורר לא נפתח בניסיון כלי 11`);
    assert.equal(await page.$('.toast'), null, `[${w}] toast בניסיון כלי 11`);
  }
  await open();

  // קבלה 2: הסרת כלי 3 ובחירת כלי חדש נותנת לו צבע 3; השאר לא משתנים
  rows = await setRows();
  const before = Object.fromEntries(rows.map((r) => [r.name, r.n]));
  const removed = rows.find((r) => r.n === 3).name;
  await page.click(`button[aria-label="הסר ${removed} מהסט"]`); await sleep(250);
  await open();
  assert.equal((await limit()).text, '', `[${w}] ההסבר לא נעלם אחרי הסרה`);
  adds = await addRows();
  assert.ok(adds.every((a) => !a.disabled), `[${w}] שורות נשארו מושבתות`);
  await page.evaluate((n) => [...document.querySelectorAll('.mt-setrow')].find((r) => r.querySelector('.mt-swatch.empty') && r.querySelector('.mt-setrow-name').textContent === n).click(), extra);
  await sleep(300); await open();
  rows = await setRows();
  assert.equal(rows.find((r) => r.name === extra).n, 3, `[${w}] הכלי החדש לא קיבל את מספר 3`);
  assert.equal(rows.find((r) => r.name === extra).bg, rgb(HEX[2]));
  for (const r of rows) if (r.name !== extra) assert.equal(r.n, before[r.name], `[${w}] צבע של ${r.name} השתנה`);
  assert.deepEqual(rows.map((r) => r.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], `[${w}] סדר לפי מספר`);
  assert.deepEqual(rows.filter((r) => r.selected).map((r) => r.name), [extra], `[${w}] הכלי שנוסף לא נבחר`);

  // קבלה 3: "כל הכלים" מנקה את הבחירה, ובחירה בכלי מסירה אותה
  await page.click('.mt-setrow.all'); await sleep(300);
  assert.match((await btn()).text, /כל הכלים/);
  await open();
  assert.equal(await page.$eval('.mt-setrow.all', (e) => e.getAttribute('aria-selected')), 'true');
  assert.match(await page.$eval('.mt-setrow.all', (e) => e.textContent), /נבחר/);
  assert.ok(await page.$('.mt-setrow.all svg.lucide-check'), `[${w}] אין סימון ✓`);
  assert.equal((await setRows()).filter((r) => r.selected).length, 0, `[${w}] נשארה בחירה בודדת`);
  assert.equal((await setRows()).length, 10, `[${w}] הסט התרוקן`);
  await shot('03-picker-all-selected');
  await closePop();
  const drawer = await page.$$eval('.set-row .mt-swatch', (l) => l.map((e) => Number(e.textContent)));
  assert.deepEqual(drawer, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], `[${w}] סדר במגירת הסט`);
  assert.equal(await page.$('.set-row.on'), null, `[${w}] במגירת הסט נשארה בחירה בודדת אחרי "כל הכלים"`);
  // קבלה 6: מסלול חל על כל הסט במצב "כל הכלים"
  const tool = (label) => page.evaluate((l) => [...document.querySelectorAll('.mt-vtool')].find((b) => b.textContent.includes(l)).click(), label);
  const routeChips = () => page.$$eval('.map-chip.vessel.strong', (l) => l.map((e) => e.textContent));
  await tool('מסלול'); await sleep(900);
  let chips = await routeChips();
  assert.equal(chips.length, 10, `[${w}] מסלול לכל הסט: ${chips.length}`);
  assert.ok(chips.every((c) => /^\d+ · /.test(c)), `[${w}] מספר בתוויות המפה: ${chips[0]}`);
  assert.match(await page.$eval('.mt-panel .panel-meta', (e) => e.textContent), /כל הכלים/);
  await shot('04-all-route');
  await tool('מסלול'); await sleep(400); // כיבוי לכל הסט
  assert.equal((await routeChips()).length, 0);
  // בחירת כלי בודד: מסלול חל עליו בלבד
  await open();
  await page.evaluate(() => [...document.querySelectorAll('.mt-setrow')].filter((r) => r.querySelector('.mt-swatch:not(.empty)'))[1].click()); await sleep(400);
  const b = await btn();
  assert.doesNotMatch(b.text, /כל הכלים/);
  assert.equal(b.truncated, false, `[${w}] שם הכלי חתוך: ${b.text}`);
  await tool('מסלול'); await sleep(900);
  chips = await routeChips();
  assert.equal(chips.length, 1, `[${w}] מסלול לכלי בודד: ${chips.length}`);
  assert.match(chips[0], /^2 · /);
  await open();
  assert.equal(await page.$eval('.mt-setrow.all', (e) => e.getAttribute('aria-selected')), 'false');
  await shot('05-picker-single-selected');
  await page.close();
}

await browser.close();
if (problems.length) { console.error('שגיאות קונסולה:\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('vessels e2e OK', widths.join(','));
