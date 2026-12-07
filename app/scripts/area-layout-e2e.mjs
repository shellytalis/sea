/**
 * שלב 11: בדיקת דפדפן לפריסה החדשה של חקירת שטח (שלושה כרטיסים, גרף, טבלה) + צילומי מסך ב-Light וב-Dark.
 * דורשת שרת פיתוח רץ ו-puppeteer-core (לא תלות של הפרויקט). הרצה: node area-layout-e2e.mjs <outDir> [width=1366] [height=768]
 * משתני סביבה: BASE (ברירת מחדל http://localhost:5173), CHROME.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const OUT = process.argv[2] ?? 'audit-screenshots/stage11';
const W = Number(process.argv[3] ?? 1366);
const Hh = Number(process.argv[4] ?? 768);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const problems = [];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const AREAS = {
  dense: [[34.4, 32.55], [35.05, 32.55], [35.05, 33.1], [34.4, 33.1]],
  sparse: [[31.4, 34.4], [32.2, 34.4], [32.2, 35.0], [31.4, 35.0]],
  uncovered: [[33.7, 27.4], [34.7, 27.4], [34.7, 28.0], [33.7, 28.0]],
  huge: [[22, 30], [37, 30], [37, 38], [22, 38]],
};

for (const theme of ['dark', 'light']) {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: Hh });
  await page.evaluateOnNewDocument((t) => { try { localStorage.setItem('sea-theme', t); } catch { /* */ } }, theme);
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${theme}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[${theme}] pageerror: ${e.message}`));
  const tag = `[${theme} ${W}x${Hh}]`;
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}-${theme}.png` });
  const load = async (query = '') => {
    await page.goto(`${BASE}/${query}`, { waitUntil: 'networkidle0' });
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    await page.waitForFunction(() => !!window.__seaMap && document.querySelector('.mt-bar'));
    await sleep(500);
  };
  const openTool = async () => {
    await page.evaluate(() => [...document.querySelectorAll('.mt-tool')].find((b) => b.textContent.includes('חקירת שטח')).click());
    await page.waitForSelector('.area-panel');
  };
  const screenPts = (poly) => page.evaluate((pts) => pts.map((p) => { const m = window.__seaMap; const q = m.project(p); const r = m.getContainer().getBoundingClientRect(); return [r.left + q.x, r.top + q.y]; }), poly);
  const fit = async (poly) => {
    await page.evaluate((pts) => {
      const lons = pts.map((p) => p[0]); const lats = pts.map((p) => p[1]);
      window.__seaMap.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: { top: 150, bottom: 150, left: 760, right: 120 }, duration: 0, maxZoom: 12 });
    }, poly);
    await sleep(900);
  };
  const draw = async (poly, { close = true } = {}) => {
    await fit(poly);
    const pts = await screenPts(poly);
    for (const [x, y] of pts) { await page.mouse.click(x, y); await sleep(120); }
    if (close) { await page.mouse.click(pts[0][0], pts[0][1]); await sleep(300); }
    return pts;
  };
  const ready = () => page.waitForFunction(() => document.querySelectorAll('.area-act-count').length === 6 && !document.querySelector('.area-act-skel'), { timeout: 8000 });
  const pick = (label) => page.evaluate((l) => [...document.querySelectorAll('.area-act')].find((b) => b.textContent.includes(l)).click(), label);
  const setBy = async (v) => { await page.select('.area-chart-by select', v); await sleep(250); };
  const clear = async () => { await page.evaluate(() => [...document.querySelectorAll('.area-panel button')].find((b) => b.textContent.includes('בחר שטח מחדש')).click()); await sleep(300); };

  // ===== מצב רגיל: כל ארבעת סוגי הגרף =====
  await load();
  await openTool();
  await draw(AREAS.dense);
  await ready();
  await sleep(300);

  const geo = await page.evaluate(() => {
    const r = (s) => document.querySelector(s)?.getBoundingClientRect();
    const main = r('.area-panel'); const list = r('.area-list-box'); const table = r('.area-table-box'); const layout = r('.area-layout');
    const rows = [...document.querySelectorAll('.area-row')].filter((e) => { const b = e.getBoundingClientRect(); return b.bottom <= table.bottom && b.top >= table.top; }).length;
    const body = document.querySelector('.area-panel .panel-body');
    return { main: [main.left, main.right, main.top, main.bottom], list: [list.left, list.right, list.top, list.bottom], table: [table.left, table.right, table.top, table.bottom], layout: [layout.width], rows, vh: innerHeight, bodyScroll: body.scrollHeight > body.clientHeight, mainW: main.width, listW: list.width, gap: Math.round(main.left - list.right) };
  });
  console.log(tag, JSON.stringify(geo));
  ok(geo.main[0] > geo.list[0], `${tag} RTL: החלון הראשי מימין לרשימה`);
  ok(geo.table[2] >= Math.max(geo.main[3], geo.list[3]) && Math.abs(geo.table[0] - geo.list[0]) <= 1 && Math.abs(geo.table[1] - geo.main[1]) <= 1, `${tag} הטבלה מתחת לשניהם ברוחב מלא`);
  ok(geo.mainW === 480 && geo.listW === 208 && geo.gap === 8, `${tag} רוחבים 480 / 208 ורווח 8 (${geo.mainW}/${geo.listW}/${geo.gap})`);
  ok(geo.table[3] <= geo.vh, `${tag} הטבלה בתוך המסך (תחתית ${Math.round(geo.table[3])} מתוך ${geo.vh})`);
  ok(geo.rows >= 2, `${tag} לפחות שתי שורות טבלה גלויות (${geo.rows})`);
  ok(!geo.bodyScroll, `${tag} אין גלילה בחלון הראשי`);
  const txt = await page.evaluate(() => ({ title: document.querySelector('.area-panel h2').textContent, tabs: [...document.querySelectorAll('.area-tabs [role=tab]')].map((t) => [t.textContent, t.disabled]), list: document.querySelector('.area-list-box h2').textContent, tableTitle: document.querySelector('.area-table-box h2').textContent, ths: [...document.querySelectorAll('.area-table th')].map((t) => t.textContent.trim()), sticky: getComputedStyle(document.querySelector('.area-table th')).position, by: document.querySelector('.area-chart-label').textContent, nowrap: getComputedStyle(document.querySelector('.area-chart-label')).whiteSpace, reset: [...document.querySelectorAll('.area-panel .panel-head button')].map((b) => b.textContent.trim() || b.getAttribute('aria-label')), sep: !!document.querySelector('.area-head-sep'), chartH: Math.round(document.querySelector('.area-chart-body').getBoundingClientRect().height), range: document.querySelector('.area-range .mt-datebtn').disabled, noFoot: !document.querySelector('.area-panel .panel-foot'), noSection: !document.querySelector('.area-section-head'), totals: document.querySelector('.area-totals').textContent }));
  console.log(tag, JSON.stringify(txt));
  ok(txt.title === 'חקירת שטח' && txt.list === 'פעילויות' && txt.tableTitle.startsWith('טבלת פעילות'), `${tag} כותרות הכרטיסים`);
  ok(JSON.stringify(txt.tabs) === JSON.stringify([['פעילות בשטח', false], ['כלים בשטח', true]]), `${tag} לשוניות: "כלים בשטח" מנוטרלת`);
  ok(JSON.stringify(txt.ths) === JSON.stringify(['התחלה', 'כלי', 'מיקום', 'משך', 'מקור']) && txt.sticky === 'sticky', `${tag} עמודות הטבלה וכותרות דביקות`);
  ok(txt.by === 'הצג לפי' && txt.nowrap === 'nowrap', `${tag} "הצג לפי" בשורה אחת`);
  ok(JSON.stringify(txt.reset) === JSON.stringify(['בחר שטח מחדש', 'סגירת הכלי']) && txt.sep, `${tag} כותרת: "בחר שטח מחדש", מפריד, ✕`);
  ok(txt.chartH === 140 && txt.range && txt.noFoot && txt.noSection, `${tag} גובה גרף 140, טווח מנוטרל, אין פוטר ואין כותרת מקטע`);
  ok(/סה״כ\s*70/.test(txt.totals), `${tag} סיכום קבוע`);

  // סיכום לא משתנה בבחירת פעילות, והגרף והטבלה כן
  const before = await page.evaluate(() => [document.querySelector('.area-totals').textContent, document.querySelectorAll('.area-row').length, document.querySelector('.area-chart-svg')?.innerHTML.length]);
  await pick('עגינה והמתנה'); await sleep(300);
  const after = await page.evaluate(() => [document.querySelector('.area-totals').textContent, document.querySelectorAll('.area-row').length, document.querySelector('.area-chart-svg')?.innerHTML.length]);
  ok(before[0] === after[0] && before[1] !== after[1] && before[2] !== after[2], `${tag} בחירת פעילות מעדכנת גרף וטבלה ולא את הסיכום (${before[1]} -> ${after[1]} שורות)`);
  ok(await page.evaluate(() => document.querySelector('.area-chart-svg').getAttribute('aria-label')) === 'גרף עגינה והמתנה לפי זמן (שבועות)', `${tag} aria-label של הגרף`);
  await shot('chart-time');
  await setBy('hour'); await shot('chart-hour');
  ok(await page.evaluate(() => document.querySelectorAll('.area-chart-bar').length > 0 && document.querySelectorAll('.area-chart-axis').length === 4), `${tag} שעה ביום: ארבע תוויות ציר`);
  await setBy('flag'); await shot('chart-flag');
  const flagLabels = await page.$$eval('.area-chart-svg .area-chart-axis', (l) => l.map((e) => e.textContent));
  console.log(tag, 'flags', JSON.stringify(flagLabels));
  // סוג הגרף נשמר בין החלפות פעילות
  await pick('ביקור בנמל'); await sleep(300);
  ok(await page.$eval('.area-chart-by select', (e) => e.value) === 'flag', `${tag} סוג הגרף נשמר בהחלפת פעילות`);
  const portFlags = await page.$$eval('.area-chart-svg .area-chart-axis', (l) => l.map((e) => e.textContent));
  console.log(tag, 'port-visit flags', JSON.stringify(portFlags));
  ok(portFlags.includes('לא ידוע'), `${tag} דגל חסר מוצג כ"לא ידוע"`);
  await shot('chart-flag-unknown');
  await setBy('type'); await shot('chart-type');
  const typeLabels = await page.$$eval('.area-chart-svg .area-chart-axis', (l) => l.map((e) => e.textContent));
  console.log(tag, 'types', JSON.stringify(typeLabels));
  ok(typeLabels.length >= 2 && typeLabels.every((s) => s !== 'undefined'), `${tag} סוג כלי שיט`);
  await pick('מפגש'); await sleep(300); await setBy('flag'); await shot('chart-flag-sts');
  // "אחר": עגינה והמתנה לפי דגל
  await pick('עגינה והמתנה'); await sleep(300);
  const anch = await page.$$eval('.area-chart-svg .area-chart-axis', (l) => l.map((e) => e.textContent));
  console.log(tag, 'anchorage flags', JSON.stringify(anch));
  ok(anch.includes('אחר'), `${tag} "אחר" מוצג`);
  await shot('chart-flag-other');
  // tooltip על עמודה (250ms)
  await page.hover('.area-chart-hits .ui-tip:nth-child(2)'); await sleep(100);
  ok(!(await page.$('.area-chart-hits [role=tooltip]')), `${tag} tooltip לא מופיע לפני 250ms`);
  await sleep(300);
  const tip = await page.$eval('.area-chart-hits [role=tooltip]', (e) => e.textContent).catch(() => null);
  ok(/כלים|כלי/.test(tip ?? ''), `${tag} tooltip של עמודה: ${tip}`);
  await shot('chart-tooltip');
  await page.mouse.move(5, 5);

  // tooltips של לשונית מנוטרלת ושל טווח
  await page.hover('.area-tabs .ui-tip'); await sleep(450);
  ok((await page.$eval('.area-tabs [role=tooltip]', (e) => e.textContent).catch(() => '')) === 'בקרוב', `${tag} tooltip "בקרוב"`);
  await page.mouse.move(5, 5); await sleep(100);
  await page.hover('.area-range .ui-tip'); await sleep(450);
  ok((await page.$eval('.area-range [role=tooltip]', (e) => e.textContent).catch(() => '')) === 'בחירת טווח תהיה זמינה בהמשך', `${tag} tooltip של הטווח`);
  await page.mouse.move(5, 5); await sleep(100);
  await page.hover('.area-reset .ui-tip'); await sleep(450);
  ok((await page.$eval('.area-reset [role=tooltip]', (e) => e.textContent).catch(() => '')) === 'מנקה את השטח שנבחר וחוזר לסימון שטח', `${tag} tooltip "בחר שטח מחדש"`);
  await shot('reset-tooltip');
  await page.mouse.move(5, 5);
  // מקלדת: הלשונית והטווח המנוטרלים לא מתקבלים בפוקוס
  await page.focus('#area-tab-range');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  const focusedDisabled = await page.evaluate(() => !!document.activeElement.closest('.area-range, #area-tab-now') || document.activeElement.id === 'area-tab-now');
  ok(!focusedDisabled, `${tag} אי אפשר להגיע ללשונית ולטווח המנוטרלים במקלדת`);
  await page.focus('#area-tab-range'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('End');
  ok(await page.evaluate(() => document.querySelector('#area-tab-range').getAttribute('aria-selected')) === 'true', `${tag} חצים ו-End מדלגים על הלשונית המנוטרלת`);

  // כרטיס אירוע: בחירת שורה
  await pick('עגינה והמתנה'); await sleep(300);
  await setBy('time');
  await page.click('.area-row'); await page.waitForSelector('.area-card');
  ok(!!(await page.$('.area-row.sel')), `${tag} בחירת שורה והכרטיס הצף`);
  await shot('event-card');
  await page.keyboard.press('Escape'); await sleep(200);
  // גלילה פנימית של הטבלה
  const scroll = await page.evaluate(() => { const b = document.querySelector('.area-table-box .panel-body'); const outer = document.querySelector('.area-panel .panel-body'); return { inner: b.scrollHeight > b.clientHeight, maxH: Math.round(b.clientHeight), pageScroll: document.documentElement.scrollHeight > innerHeight, outerScroll: outer.scrollHeight > outer.clientHeight }; });
  ok(scroll.inner && !scroll.outerScroll, `${tag} גלילה פנימית בטבלה בלבד ${JSON.stringify(scroll)}`);

  // ייצוא CSV בכותרת כרטיס הטבלה
  await page.evaluate(() => { window.__csv = null; const o = URL.createObjectURL; URL.createObjectURL = (b) => { b.arrayBuffer().then((buf) => { window.__csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf); }); return o.call(URL, b); }; });
  await page.evaluate(() => [...document.querySelectorAll('.area-table-box .panel-head button')].find((b) => b.textContent.includes('ייצוא CSV')).click());
  await page.waitForFunction(() => window.__csv != null);
  const csvLines = (await page.evaluate(() => window.__csv)).split('\r\n');
  ok(csvLines.length === 3 + 31 && /פעילות.*שם.*IMO.*MMSI.*דגל.*כלי שני.*התחלה.*סיום.*משך.*קו רוחב.*קו אורך.*מקור.*זמן עדכון/.test(csvLines[2]), `${tag} CSV: עמודות ללא שינוי, ${csvLines.length - 3} שורות`);

  // "בחר שטח מחדש" מחזיר לשלב השרטוט
  await clear();
  ok(!(await page.$('.area-layout')) && !!(await page.$('.area-hint')) && (await page.$eval('.area-panel', (e) => Math.round(e.getBoundingClientRect().width))) === 320, `${tag} "בחר שטח מחדש": שלב השרטוט, 320px`);
  await shot('drawing');

  // ===== מצבים =====
  await draw(AREAS.sparse); await ready();
  await pick('עגינה והמתנה'); await sleep(300);
  ok(await page.$eval('.area-chart-empty', (e) => e.textContent) === 'אין נתונים להצגה' && await page.$eval('.area-chart-by select', (e) => e.disabled), `${tag} אין אירועים: "אין נתונים להצגה", התפריט מושבת`);
  await shot('state-empty');
  await clear();
  await draw(AREAS.uncovered); await ready();
  await pick('שיטוט'); await sleep(300);
  ok(await page.$eval('.area-chart-empty', (e) => e.textContent) === 'אין נתונים להצגה' && /לא נבדק/.test(await page.$eval('.area-table-box', (e) => e.textContent)), `${tag} "לא נבדק": גרף ריק וטבלה "לא נבדק"`);
  ok(await page.evaluate(() => [...document.querySelectorAll('.area-table-box .panel-head button')].find((b) => b.textContent.includes('ייצוא CSV')).disabled), `${tag} CSV מושבת ב"לא נבדק"`);
  await shot('state-not-checked');
  await clear();
  await draw(AREAS.huge);
  await page.waitForFunction(() => /השטח גדול מדי/.test(document.querySelector('.area-panel')?.textContent ?? ''));
  ok(!(await page.$('.area-list-box')) && !(await page.$('.area-table-box')) && !(await page.$('.area-chart')), `${tag} too-large: רק בחלון הראשי, בלי גרף ובלי כרטיסים`);
  await shot('state-too-large');
  await clear();
  await page.keyboard.press('Escape'); await sleep(200);

  await load('?area=cap'); await openTool(); await draw(AREAS.dense); await ready();
  await pick('עגינה והמתנה'); await sleep(300);
  ok(await page.evaluate(() => document.querySelectorAll('.area-row').length) === 20 && !!(await page.$('.area-limit')), `${tag} תקרה: 20 שורות והערה בתוך הכרטיס`);
  ok(await page.$eval('.area-act[aria-checked=true] .area-act-count', (e) => e.textContent) === '31', `${tag} במקרא תמיד המספר המלא`);
  await shot('state-cap');

  await load('?area=slow'); await openTool(); await draw(AREAS.dense); await sleep(800);
  ok(!!(await page.$('.area-chart .area-act-skel')) && !!(await page.$('.area-table-box .ui-skeleton')), `${tag} טעינה: שלד בגרף ובטבלה`);
  await shot('state-loading');

  await load('?area=error'); await openTool(); await draw(AREAS.dense);
  await page.waitForFunction(() => /לא הצלחנו לטעון את הפעילויות/.test(document.querySelector('.area-panel')?.textContent ?? ''), { timeout: 5000 });
  ok(!(await page.$('.area-list-box')) && !(await page.$('.area-table-box')) && !(await page.$('.area-chart')), `${tag} שגיאה: רק בחלון הראשי`);
  await shot('state-error');

  // קונטיינר צר: כרטיסים אחד מתחת לשני
  await page.setViewport({ width: 840, height: Hh });
  await load(); await openTool(); await draw(AREAS.dense); await ready(); await sleep(300);
  const narrow = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const m = r('.area-panel'); const l = r('.area-list-box'); const t = r('.area-table-box'); return { w: [m.width, l.width, t.width].map(Math.round), order: m.top < l.top && l.top < t.top, left: [m.left, l.left, t.left].map(Math.round), mapW: Math.round(document.querySelector('.map-col').getBoundingClientRect().width) }; });
  console.log(tag, 'narrow', JSON.stringify(narrow));
  ok(narrow.order && new Set(narrow.w).size === 1, `${tag} קונטיינר צר (מפה ${narrow.mapW}px): חלון, רשימה, טבלה זה מתחת לזה ברוחב מלא`);
  await shot('state-narrow');
  await page.close();
}
await browser.close();
if (problems.length) { console.error('שגיאות קונסולה:\n' + [...new Set(problems)].join('\n')); fails++; }
console.log(fails ? `FAILED ${fails}` : 'area layout e2e OK');
process.exit(fails ? 1 : 0);
