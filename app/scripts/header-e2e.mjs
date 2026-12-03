/**
 * בדיקת דפדפן לשלב 7ב: כפתור "חיפוש מתקדם" בכותרת (טקסט + אייקון ב-1366, אייקון בלבד בצר), מיקום בין שם המסך לשעון,
 * שורת האייקונים בלי סליידרים, קו מפריד לפני הברכה, והכפתור בכל המסכים. דורשת שרת פיתוח, Chrome ו-puppeteer-core.
 * הרצה: node scripts/header-e2e.mjs [outDir]
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const OUT = process.argv[2] ?? 'audit-screenshots/stage7b';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const problems = [];
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png`, clip: { x: 0, y: 0, width: page.viewport().width, height: 120 } });
const open = async (path, w) => { await page.setViewport({ width: w, height: 768 }); await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.toolbar .tb-adv'); await sleep(400); };
const info = () => page.evaluate(() => {
  const b = document.querySelector('.tb-adv'); const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
  const title = (document.querySelector('.page-title') ?? document.querySelector('.breadcrumb')).getBoundingClientRect();
  const clock = document.querySelector('.clock').getBoundingClientRect(); const icons = document.querySelector('.tb-icons').getBoundingClientRect();
  const tb = document.querySelector('.toolbar');
  return {
    text: b.textContent.trim(), label: b.getAttribute('aria-label'), popup: b.getAttribute('aria-haspopup'), tag: b.tagName,
    pressed: b.getAttribute('aria-pressed'), expanded: b.getAttribute('aria-expanded'), active: b.classList.contains('active'),
    h: Math.round(r.height), w: Math.round(r.width), l: r.left, r: r.right, titleL: title.left, clockR: clock.right, iconsR: icons.right,
    border: cs.borderTopWidth + ' ' + cs.borderTopColor, bg: cs.backgroundColor, svg: b.querySelector('svg')?.getAttribute('class'),
    iconLabels: [...document.querySelectorAll('.tb-icons button')].map((x) => x.getAttribute('aria-label')),
    iconSvgs: [...document.querySelectorAll('.tb-icons svg')].map((x) => x.getAttribute('class')),
    sepBeforeGreeting: document.querySelector('.greeting').previousElementSibling?.classList.contains('tb-sep'),
    overflow: tb.scrollWidth > tb.clientWidth, tbH: tb.getBoundingClientRect().height,
    clockW: Math.round(clock.width), clockLines: document.querySelector('.clock').getBoundingClientRect().height,
  };
});

// ===== 1366: טקסט ואייקון =====
await open('/', 1366);
let i = await info();
assert.deepEqual([i.tag, i.text, i.label, i.popup], ['BUTTON', 'חיפוש מתקדם', null, 'dialog'], JSON.stringify(i));
assert.deepEqual([i.pressed, i.expanded, i.active], [null, null, false], 'אין סימון פעיל');
assert.equal(i.h, 32, 'גובה כמו רכיבי הכותרת');
assert.match(i.svg, /advanced-search/);
assert.equal(i.bg, 'rgba(0, 0, 0, 0)', 'בלי מילוי');
assert.ok(i.border.startsWith('1px') || i.border.startsWith('0.6'), `מסגרת דקה: ${i.border}`);
assert.ok(i.r < i.titleL && i.l > i.clockR, `מיקום בין שם המסך לשעון: ${JSON.stringify(i)}`);
assert.equal(Math.round((i.titleL - i.r) % 4), 0, 'מרווח בכפולות של 4');
assert.deepEqual(i.iconLabels, ['ספר טלפונים', "צ'אט תמיכה", 'התראות', 'מצב בהיר'], 'שורת האייקונים בלי חיפוש');
assert.ok(i.iconSvgs.every((c) => !/sliders/.test(c)), 'נשאר אייקון סליידרים');
assert.ok(i.sepBeforeGreeting && !i.overflow && i.tbH === 56, JSON.stringify(i));
assert.equal(await page.$('.tb-adv [role=tooltip]'), null);
await shot('header-1366-text');
// מקלדת: סדר הטאבים (כפתור החיפוש לפני השעון ושורת האייקונים; ברכה ולוגו אחריהם) וטבעת פוקוס
await page.evaluate(() => document.activeElement.blur());
const order = [];
for (let k = 0; k < 7; k++) { await page.keyboard.press('Tab'); order.push(await page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent.trim().slice(0, 14))); if (order.at(-1) === 'מצב בהיר') break; }
const iSearch = order.indexOf('חיפוש מתקדם'); const iPhone = order.indexOf('ספר טלפונים');
assert.ok(iSearch >= 0 && iPhone > iSearch, `סדר טאבים: ${order}`);
await page.focus('.tb-adv'); await page.keyboard.press('Shift'); await page.$eval('.tb-adv', (e) => e.focus({ focusVisible: true })); await sleep(100);
const ring = await page.$eval('.tb-adv', (e) => { const c = getComputedStyle(e); return [c.outlineStyle, c.outlineWidth]; });
assert.ok(ring[0] !== 'none' && parseFloat(ring[1]) >= 2, `טבעת פוקוס: ${ring}`);
await shot('header-1366-focus');
await page.keyboard.press('Enter'); await sleep(100);
assert.equal(await page.$('.ui-drawer'), null, 'נפתח drawer');
await page.evaluate(() => document.activeElement.blur()); await page.hover('.tb-adv'); await sleep(200);
assert.equal(await page.$eval('.tb-adv', (e) => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)'), true, 'hover בלי רקע');
await shot('header-1366-hover');

// ===== בכל המסכים =====
for (const path of ['/companies', '/ports', '/tracking', '/models', '/ai-models', '/od', '/design', '/vessels/v1']) {
  await open(path, 1366);
  const x = await info();
  assert.equal(x.text, 'חיפוש מתקדם', path);
  assert.ok(x.r < x.titleL && x.l > x.clockR && !x.overflow, `${path}: ${JSON.stringify(x)}`);
}
await shot('header-1366-entity-page');

// ===== רוחב צר: אייקון בלבד =====
for (const w of [1199, 1100, 1024]) {
  await open('/', w);
  const n = await info();
  assert.deepEqual([n.text, n.label, n.popup, n.w, n.h], ['', 'חיפוש מתקדם', 'dialog', 32, 32], `${w}: ${JSON.stringify(n)}`);
  assert.ok(!n.overflow && n.clockLines <= 40 && n.r < n.titleL && n.l > n.clockR, `${w}: ${JSON.stringify(n)}`);
  if (w === 1100) {
    await page.hover('.tb-adv'); await sleep(350);
    assert.equal(await page.$eval('.toolbar .ui-tip [role=tooltip]', (e) => e.textContent), 'חיפוש מתקדם');
    await shot('header-1100-icon-only');
  }
}
// בגבול: 1200 עדיין טקסט
await open('/', 1200); assert.equal((await info()).text, 'חיפוש מתקדם');
await open('/companies/c13', 1100); await shot('header-1100-entity-page');

await browser.close();
if (problems.length) { console.error('שגיאות קונסולה:\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('header e2e OK');