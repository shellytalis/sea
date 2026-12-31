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
  const title = (document.querySelector('.page-title') ?? document.querySelector('.breadcrumb'))?.getBoundingClientRect(); // במפה אין כותרת גלויה
  const clock = document.querySelector('.clock').getBoundingClientRect(); const icons = document.querySelector('.tb-icons').getBoundingClientRect();
  const tb = document.querySelector('.toolbar'); const tbr = tb.getBoundingClientRect();
  return {
    text: b.textContent.trim(), label: b.getAttribute('aria-label'), popup: b.getAttribute('aria-haspopup'), tag: b.tagName,
    pressed: b.getAttribute('aria-pressed'), expanded: b.getAttribute('aria-expanded'), active: b.classList.contains('active'),
    h: Math.round(r.height), w: Math.round(r.width), l: r.left, r: r.right, titleR: title ? title.right : null, brandL: document.querySelector('.tb-brand').getBoundingClientRect().left, clockR: clock.right, iconsR: icons.right,
    border: cs.borderTopWidth + ' ' + cs.borderTopColor, bg: cs.backgroundColor, svg: b.querySelector('svg')?.getAttribute('class'),
    iconLabels: [...document.querySelectorAll('.tb-icons button')].map((x) => x.getAttribute('aria-label')),
    iconSvgs: [...document.querySelectorAll('.tb-icons svg')].map((x) => x.getAttribute('class')),
    sepBeforeGreeting: document.querySelector('.tb-user').previousElementSibling?.classList.contains('tb-sep'),
    tbMid: (tbr.left + tbr.right) / 2, overflow: tb.scrollWidth > tb.clientWidth, tbH: tb.getBoundingClientRect().height,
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
assert.ok(i.r <= i.brandL && i.l > i.clockR && i.titleR == null, `הכפתור צמוד ללוגו, במפה בלי כותרת: ${JSON.stringify(i)}`);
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

// ===== 7ג: שלוש קבוצות, שני קווים, מרווחים והיררכיה בבלוק התאריך =====
const groups = () => page.evaluate(() => {
  const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
  const seps = [...document.querySelectorAll('.tb-end > .tb-sep')].map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height, bg: getComputedStyle(e).backgroundColor }; });
  const fs = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
  const col = (s) => getComputedStyle(document.querySelector(s)).color;
  return {
    order: [...document.querySelector('.tb-end').children].map((e) => (e.matches('.clock') ? 'date' : e.matches('.tb-icons') ? 'icons' : e.matches('.tb-user') ? 'user' : e.matches('.tb-sep') ? 'sep' : '?')),
    date: box('.clock'), icons: box('.tb-icons'), user: box('.tb-user'), seps, userGap: box('.greeting'), logo: box('.company-logo'),
    timeFs: fs('.clock-time'), hebFs: fs('.clock-heb'), greetFs: fs('.greeting'), timeW: getComputedStyle(document.querySelector('.clock-time')).fontWeight,
    hebColor: col('.clock-heb'), timeColor: col('.clock-time'), secondary: (() => { const d = document.createElement('i'); d.style.color = 'var(--text-secondary)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })(),
    align: [getComputedStyle(document.querySelector('.clock')).textAlign, document.querySelector('.clock-time').getBoundingClientRect().right - document.querySelector('.clock-heb').getBoundingClientRect().right],
    over: document.querySelector('.toolbar').scrollWidth > document.querySelector('.toolbar').clientWidth,
  };
});
const g = await groups();
assert.deepEqual(g.order, ['date', 'sep', 'icons', 'sep', 'user'], 'שלוש קבוצות ושני קווים בסדר הנכון');
assert.equal(g.seps.length, 2); assert.equal(g.seps[0].h, g.seps[1].h, 'קווים בגובה זהה'); assert.equal(g.seps[0].bg, g.seps[1].bg);
// RTL: תאריך מימין, אייקונים באמצע, משתמש משמאל
assert.ok(g.date.l > g.seps[0].r && g.seps[0].l > g.icons.r && g.icons.l > g.seps[1].r && g.seps[1].l > g.user.r, 'סדר קבוצות מימין לשמאל');
const gaps = [g.date.l - g.seps[0].r, g.seps[0].l - g.icons.r, g.icons.l - g.seps[1].r, g.seps[1].l - g.user.r].map((x) => Math.round(x));
assert.deepEqual(gaps, [24, 24, 24, 24], `מרווחים שווים (--space-5): ${gaps}`);
assert.ok(g.timeFs <= g.greetFs && g.hebFs < g.timeFs, `גדלים: ${g.timeFs} ${g.greetFs} ${g.hebFs}`);
assert.equal(g.timeW, '400'); assert.equal(g.hebColor, g.secondary, 'תאריך עברי בצבע משני'); assert.notEqual(g.timeColor, g.secondary);
assert.ok(Math.abs(g.align[1]) < 40, `שורות באותו קצה (ימין): ${g.align}`);
await shot('header-1366-groups');
// במסך צר המרווח יורד למינימום (12px) לפני נקודת המעבר של כפתור החיפוש (1200)
for (const w of [1300, 1210]) {
  await open('/', w); const n = await groups();
  const ng = [n.date.l - n.seps[0].r, n.seps[0].l - n.icons.r, n.icons.l - n.seps[1].r, n.seps[1].l - n.user.r].map(Math.round);
  assert.deepEqual(ng, [12, 12, 12, 12], `${w}: ${ng}`); assert.ok(!n.over, `${w} גלישה`);
  assert.equal(await page.$eval('.tb-adv', (e) => e.textContent.trim()), 'חיפוש מתקדם', `${w}: נקודת המעבר שונתה`);
  if (w === 1300) await shot('header-1300-min-gap');
}
await open('/', 1366);

// ===== בכל המסכים =====
for (const path of ['/companies', '/ports', '/tracking', '/models', '/ai-models', '/od', '/design', '/vessels/v1']) {
  await open(path, 1366);
  const x = await info();
  assert.equal(x.text, 'חיפוש מתקדם', path);
  assert.ok(x.r <= x.brandL && x.titleR <= x.l && x.l > x.clockR && !x.overflow, `${path}: ${JSON.stringify(x)}`);
}
await shot('header-1366-entity-page');

// ===== רוחב צר: אייקון בלבד =====
for (const w of [1199, 1100, 1024]) {
  await open('/', w);
  const n = await info();
  assert.deepEqual([n.text, n.label, n.popup, n.w, n.h], ['', 'חיפוש מתקדם', 'dialog', 32, 32], `${w}: ${JSON.stringify(n)}`);
  assert.ok(!n.overflow && n.clockLines <= 40 && n.r <= n.brandL && (n.titleR == null || n.titleR <= n.l) && n.l > n.clockR, `${w}: ${JSON.stringify(n)}`);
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