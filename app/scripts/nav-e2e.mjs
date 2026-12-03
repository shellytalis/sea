/**
 * בדיקת דפדפן לשלב 7א: כפתור "חיפוש מתקדם" בכותרת ותפריט הצד עם "עוד". דורשת שרת פיתוח (הדגל ?navdemo=N קיים רק ב-dev ורק בקוד זמני),
 * Chrome ו-puppeteer-core. הרצה: node scripts/nav-e2e.mjs [outDir]. מצלמת ב-1366x768 לפי מספר היעדים (7, 10, 12).
 * כשהדגל navdemo לא קיים בקוד, נבדק רק מקרה ה-7 (הבדיקות של 10 ו-12 מדולגות).
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const OUT = process.argv[2] ?? 'audit-screenshots/stage7a';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const problems = [];
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 768 });
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });
const open = async (q = '') => { await page.goto(`${BASE}/ports${q}`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.rail'); await sleep(400); };
const rail = () => page.evaluate(() => {
  const r = document.querySelector('.rail');
  const items = [...r.querySelectorAll('.rail-item')];
  const labels = [...r.querySelectorAll('.rail-label')];
  return {
    scrolls: r.scrollHeight > r.clientHeight + 1,
    count: items.filter((i) => !i.closest('.rail-more')).length,
    more: !!r.querySelector('.rail-more'),
    sep: r.querySelectorAll('.rail-sep').length,
    heights: [...new Set(items.map((i) => Math.round(i.getBoundingClientRect().height)))],
    oneLine: labels.every((l) => l.scrollHeight <= l.clientHeight + 1 && l.getBoundingClientRect().height <= 20),
    labels: labels.map((l) => l.textContent),
    inside: items.every((i) => i.getBoundingClientRect().bottom <= r.getBoundingClientRect().bottom + 1),
  };
});

// ===== כותרת: כפתור חיפוש מתקדם =====
await open();
const hdr = await page.evaluate(() => {
  const icons = [...document.querySelectorAll('.tb-icons button')];
  const first = icons[0]; const clock = document.querySelector('.clock').getBoundingClientRect();
  const tb = document.querySelector('.toolbar'); const kids = [...tb.querySelectorAll('.tb-brand, .page-title, .breadcrumb, .tb-end')].map((e) => e.getBoundingClientRect());
  const rects = icons.map((b) => { const r = b.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; });
  return {
    labels: icons.map((b) => b.getAttribute('aria-label')),
    sizes: [...new Set(rects)], pressed: first.getAttribute('aria-pressed'), expanded: first.getAttribute('aria-expanded'), active: first.classList.contains('active'),
    nearClock: first.getBoundingClientRect().right <= clock.left - 1 && clock.left - first.getBoundingClientRect().right < 40,
    svg: first.querySelector('svg')?.getAttribute('class'), tbH: tb.getBoundingClientRect().height, sameRow: new Set(kids.map((k) => Math.round(k.top + k.height / 2))).size <= 2,
    wraps: tb.scrollWidth > tb.clientWidth,
  };
});
assert.deepEqual(hdr.labels, ['חיפוש מתקדם', 'ספר טלפונים', "צ'אט תמיכה", 'התראות', 'מצב בהיר']);
assert.deepEqual(hdr.sizes, ['32x32'], 'כל כפתורי הכותרת באותו גודל');
assert.deepEqual([hdr.pressed, hdr.expanded, hdr.active], [null, null, false], 'אין סימון פעיל');
assert.match(hdr.svg, /sliders/, 'אייקון מסננים');
assert.ok(hdr.nearClock && hdr.tbH === 56 && !hdr.wraps, JSON.stringify(hdr));
await page.hover('.tb-icons button'); await sleep(150);
await page.mouse.move(5, 400);
await page.hover('.tb-icons button'); await sleep(300);
assert.equal(await page.$eval('.tb-icons [role=tooltip]', (e) => e.textContent), 'חיפוש מתקדם');
await shot('header-search-button');
await page.mouse.move(5, 400);
// מקלדת: טאב מגיע לכפתור, טבעת פוקוס גלויה, Enter לא עושה כלום ולא נשבר
await page.focus('.tb-icons button'); await page.keyboard.press('Shift'); await page.$eval('.tb-icons button', (e) => e.focus({ focusVisible: true })); await sleep(100);
const ring = await page.$eval('.tb-icons button', (e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth]; });
assert.ok(ring[0] !== 'none' && parseFloat(ring[1]) >= 2, `טבעת פוקוס: ${ring}`);
await page.keyboard.press('Enter'); await sleep(100);
assert.equal(await page.$('.ui-drawer'), null, 'נפתח drawer');
await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'ספר טלפונים');
await shot('header-focus');

// ===== תפריט צד: 7 יעדים =====
await open();
let r = await rail();
assert.deepEqual([r.scrolls, r.count, r.more, r.sep, r.heights.length, r.oneLine, r.inside], [false, 7, false, 1, 1, true, true], JSON.stringify(r));
assert.ok(r.labels.includes('מודלי AI') && !r.labels.some((l) => l.includes('בינה')), `תוויות: ${r.labels}`);
assert.match(await page.$eval('.rail [aria-label="מודלי בינה מלאכותית"]', (e) => e.getAttribute('href')), /\/ai-models$/);
await page.hover('.rail [aria-label="מודלי בינה מלאכותית"]'); await sleep(300);
assert.equal(await page.$eval('.rail [role=tooltip]', (e) => e.textContent), 'מודלי בינה מלאכותית');
await page.mouse.move(700, 400);
assert.equal(await page.$eval('.rail-sep', (e) => e.previousElementSibling.getAttribute('aria-label')), 'נמלים', 'הקו אחרי קבוצת הליבה');
assert.equal(await page.$eval('.rail [aria-current=page]', (e) => e.getAttribute('aria-label')), 'נמלים');
await shot('rail-7-items');

// שינוי גובה חלון: פחות יעדים גלויים, בלי גלילה
await page.setViewport({ width: 1366, height: 420 }); await sleep(500);
r = await rail();
assert.ok(r.more && r.count < 7 && !r.scrolls && r.sep === 0 && r.inside, `גובה 420: ${JSON.stringify(r)}`);
await shot('rail-7-items-short-window');
await page.setViewport({ width: 1366, height: 768 }); await sleep(500);
assert.equal((await rail()).count, 7, 'חזרה לגובה מלא');

// ===== 10 ו-12 יעדים (דורש את הדגל הזמני) =====
for (const [extra, total] of [[3, 10], [5, 12]]) {
  await open(`?navdemo=${extra}`);
  if (!(await page.$('.rail-more'))) { console.log(`דילוג על ${total} יעדים: אין דגל navdemo`); continue; }
  r = await rail();
  assert.deepEqual([r.scrolls, r.count, r.more, r.sep, r.heights.length, r.oneLine, r.inside], [false, 8, true, 0, 1, true, true], `${total}: ${JSON.stringify(r)}`);
  await shot(`rail-${total}-items`);
  const more = '.rail-more > button';
  assert.equal(await page.$eval(more, (e) => e.getAttribute('aria-expanded')), 'false');
  await page.click(more); await page.waitForSelector('.rail-menu'); await sleep(150);
  const menu = await page.evaluate(() => ({ role: document.querySelector('.rail-menu').getAttribute('role'), exp: document.querySelector('.rail-more > button').getAttribute('aria-expanded'), items: [...document.querySelectorAll('.rail-menu [role=menuitem]')].map((e) => ({ t: e.textContent, icon: !!e.querySelector('svg') })), focus: document.activeElement.getAttribute('role') }));
  assert.deepEqual([menu.role, menu.exp, menu.focus, menu.items.length], ['menu', 'true', 'menuitem', total - 8], JSON.stringify(menu));
  assert.ok(menu.items.every((i) => i.icon && i.t.startsWith('יעד דמה')), JSON.stringify(menu.items));
  const mr = await page.evaluate(() => { const m = document.querySelector('.rail-menu').getBoundingClientRect(); const b = document.querySelector('.rail-more > button').getBoundingClientRect(); const rl = document.querySelector('.rail').getBoundingClientRect(); return { menuLeft: m.left, menuRight: m.right, railLeft: rl.left, bottomGap: Math.abs(m.bottom - b.bottom), top: m.top }; });
  assert.ok(mr.menuRight > 0 && mr.menuLeft < mr.railLeft && mr.bottomGap <= 6 && mr.top >= 56, `מיקום התפריט: ${JSON.stringify(mr)}`);
  await shot(`rail-${total}-items-menu`);
  // מקלדת: חצים, Home/End, Esc מחזיר פוקוס ל"עוד"
  const focused = () => page.evaluate(() => document.activeElement.textContent);
  const first = await focused();
  await page.keyboard.press('ArrowDown'); const second = await focused();
  assert.notEqual(first, second);
  await page.keyboard.press('End'); await page.keyboard.press('ArrowDown'); assert.equal(await focused(), first, 'גלילה מעגלית');
  await page.keyboard.press('Escape'); await sleep(100);
  assert.equal(await page.$('.rail-menu'), null);
  assert.equal(await page.evaluate(() => document.activeElement.closest('.rail-more') !== null), true, 'פוקוס חוזר ל"עוד"');
  // לחיצה בחוץ סוגרת
  await page.click(more); await page.waitForSelector('.rail-menu'); await page.mouse.click(700, 400); await sleep(150);
  assert.equal(await page.$('.rail-menu'), null);
  // בחירת פריט: ניווט, סגירה, וסימון פעיל ב"עוד" ובשורה
  await page.click(more); await page.waitForSelector('.rail-menu');
  await page.evaluate(() => [...document.querySelectorAll('.rail-menu [role=menuitem]')].at(-1).click()); await sleep(400);
  assert.equal(await page.$('.rail-menu'), null);
  assert.ok(await page.$eval(more, (e) => e.classList.contains('active')), '"עוד" לא מסומן כשהפעיל בתוכו');
  await shot(`rail-${total}-items-active-in-more`);
  await page.click(more); await page.waitForSelector('.rail-menu'); await sleep(100);
  assert.equal(await page.$eval('.rail-menu .active', (e) => e.getAttribute('aria-current')), 'page');
  assert.equal(await page.$$eval('.rail-menu .active', (l) => l.length), 1);
  // טבעת פוקוס גלויה כשהתפריט נפתח במקלדת (פוקוס מתוכנת אחרי עכבר אינו :focus-visible)
  await page.keyboard.press('Escape'); await sleep(100);
  await page.keyboard.press('Enter'); await page.waitForSelector('.rail-menu'); await sleep(100);
  const ringMenu = await page.$eval('.rail-menu [role=menuitem]:focus', (e) => [getComputedStyle(e).outlineStyle, getComputedStyle(e).outlineWidth]);
  assert.ok(ringMenu[0] !== 'none' && parseFloat(ringMenu[1]) >= 2, `טבעת פוקוס בתפריט עוד: ${ringMenu}`);
  await page.keyboard.press('ArrowUp'); await shot(`rail-${total}-items-menu-keyboard`);
  await shot(`rail-${total}-items-menu-active`);
  await page.keyboard.press('Escape');
}

await browser.close();
if (problems.length) { console.error('שגיאות קונסולה:\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('nav e2e OK');
