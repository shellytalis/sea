/**
 * בדיקת דפדפן לשלב 6ג (פס עליון בצבע הכלי, כפתורי אייקון עם טולטיפ, אשכול עליון, סרגל מתחת לכפתור "כלי מפה") + צילומי מסך.
 * דורשת שרת פיתוח ו-Chrome ו-puppeteer-core (`npm i --no-save puppeteer-core`). הרצה: node scripts/map-controls-e2e.mjs [outDir] [widths]
 * ברוחב הצר (1366) נבדק שאין חפיפה בין האשכול, הסרגל, הפאנל, הזום וסרגל כלי השיט.
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:5173';
const OUT = process.argv[2] ?? 'audit-screenshots/stage6c-map-controls';
const widths = (process.argv[3] ?? '1920,1366').split(',').map(Number);
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const problems = [];
const rgb = (h) => `rgb(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ')})`;
const hit = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;

for (const w of widths) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: 900 });
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`[${w}] ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`[${w}] pageerror: ${e.message}`));
  const shot = (name) => page.screenshot({ path: `${OUT}/${name}-${w}.png` });
  const rect = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; }, sel);
  const css = (sel, prop, pseudo) => page.evaluate((s, p, ps) => getComputedStyle(document.querySelector(s), ps || null)[p], sel, prop, pseudo);
  const tipShown = (sel) => page.$eval(`${sel} .ib-tip`, (e) => getComputedStyle(e).visibility === 'visible' && Number(getComputedStyle(e).opacity) > 0.9);
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.mt-cluster');
  await sleep(500);

  // ===== אשכול עליון: סדר, גודל, אותו רכיב =====
  const items = { search: await rect('.map-search'), mode: await rect('[data-cluster=mode]'), tools: await rect('[data-cluster=tools]'), guide: await rect('[data-cluster=guide]') };
  assert.ok(items.search.l > items.mode.l && items.mode.l > items.tools.l && items.tools.l > items.guide.l, `[${w}] סדר RTL: חיפוש, מצב, כלי מפה, מדריך`);
  assert.deepEqual([...new Set([items.mode, items.tools, items.guide].map((r) => `${r.w}x${r.h}`))], ['40x40'], `[${w}] גודל כפתורים`);
  assert.ok(items.search.w > 3 * items.mode.w, `[${w}] החיפוש אינו הרחב ביותר`);
  assert.ok(await page.$$eval('.mt-cluster button, .mt-bar button', (l) => l.every((b) => b.classList.contains('ib'))), `[${w}] כפתור שאינו IconButton`);
  assert.ok(await rect('.mt-cluster .mt-sep'), `[${w}] אין מפריד`);
  assert.equal(await page.$eval('[data-cluster=guide]', (e) => e.getAttribute('aria-pressed')), null, `[${w}] למדריך מצב לחוץ`);
  // סרגל אנכי: פתוח כברירת מחדל, מעוגן מתחת לכפתור, והכפתור לחוץ
  const bar = await rect('.mt-bar');
  assert.equal(await page.$eval('[data-cluster=tools]', (e) => e.getAttribute('aria-pressed')), 'true');
  assert.ok(bar.t >= items.tools.b && bar.t - items.tools.b <= 16, `[${w}] הסרגל לא מתחת לכפתור: ${bar.t} / ${items.tools.b}`);
  if (w >= 1366) assert.ok(Math.abs((bar.l + bar.r) / 2 - (items.tools.l + items.tools.r) / 2) <= 4, `[${w}] הסרגל לא מיושר לכפתור`);
  assert.match(await page.$eval('.mt-bar', (e) => e.textContent), /מרחק.*חקירת שטח/);
  // טולטיפ בריחוף ובפוקוס מקלדת
  assert.equal(await tipShown('[data-cluster=guide]'), false);
  await page.hover('[data-cluster=guide]'); await sleep(500);
  assert.equal(await tipShown('[data-cluster=guide]'), true, `[${w}] אין טולטיפ בריחוף`);
  await shot('01-cluster-tooltip');
  await page.mouse.move(5, 500);
  await page.focus('[data-cluster=mode]'); await page.keyboard.press('Tab'); await sleep(500);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cluster), 'tools', `[${w}] סדר טאבים`);
  assert.equal(await tipShown('[data-cluster=tools]'), true, `[${w}] אין טולטיפ בפוקוס`);
  assert.notEqual(await css('[data-cluster=tools]', 'outlineStyle'), 'none', `[${w}] אין טבעת פוקוס`);
  // "מצב": פקד צמוד עם שתי אפשרויות; בחירה סוגרת ומחליפה אייקון; Esc סוגר ומחזיר פוקוס
  const icon0 = await page.$eval('[data-cluster=mode] svg', (e) => e.getAttribute('class'));
  await page.click('[data-cluster=mode]'); await page.waitForSelector('.mt-modepop');
  const pop = await rect('.mt-modepop');
  const btnR = await rect('[data-cluster=mode]');
  assert.ok(pop.t >= btnR.b && pop.t - btnR.b <= 8 && pop.l < btnR.r && pop.r > btnR.l, `[${w}] הפקד לא צמוד לכפתור`);
  assert.deepEqual(await page.$$eval('.mt-modepop [role=radio]', (l) => l.map((e) => e.textContent)), ['עכשיו', 'סליידר']);
  await shot('02-mode-popover');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter'); await sleep(200);
  assert.equal(await page.$('.mt-modepop'), null, `[${w}] בחירה לא סגרה`);
  assert.notEqual(await page.$eval('[data-cluster=mode] svg', (e) => e.getAttribute('class')), icon0, `[${w}] האייקון לא התחלף`);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cluster), 'mode');
  await page.evaluate(() => [...document.querySelectorAll('.mt-tool')].find((b) => b.textContent.includes('מרחק')).click()); await sleep(200);
  await page.click('[data-cluster=mode]'); await page.waitForSelector('.mt-modepop'); await page.keyboard.press('Escape'); await sleep(200);
  assert.equal(await page.$('.mt-modepop'), null);
  assert.ok(await page.$('.mt-panel'), `[${w}] Esc בפקד המצב סגר את כלי המפה`);
  assert.equal(await page.$eval('.mt-tool[aria-pressed=true]', (e) => e.textContent), 'מרחק');
  // "כלי מפה": סוגר ופותח את הסרגל; הכלי הפעיל נשאר
  await page.click('[data-cluster=tools]'); await sleep(200);
  assert.equal(await page.$('.mt-bar'), null);
  assert.equal(await page.$eval('[data-cluster=tools]', (e) => e.getAttribute('aria-pressed')), 'false');
  assert.ok(await page.$('.mt-panel'));
  await page.click('[data-cluster=tools]'); await sleep(200);
  assert.ok(await page.$('.mt-bar'));
  await page.keyboard.press('Escape'); await sleep(200);

  // ===== פאנל כלי השיט =====
  const top = () => css('.mt-vbar', 'borderTopColor');
  await page.goto(`${BASE}/?v=v1`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.mt-vbar'); await sleep(600);
  assert.equal(await top(), rgb('#a78bfa'), `[${w}] הפס לא בצבע כלי 1`);
  await page.evaluate(() => { window.history.pushState({}, '', '/?v=v2'); window.dispatchEvent(new PopStateEvent('popstate')); }); await sleep(300);
  assert.equal(await top(), rgb('#38bdf8'), `[${w}] הפס לא התעדכן לכלי 2`);
  assert.equal(await css('.mt-vbar', 'transitionDuration'), '0s');
  assert.equal(await css('.mt-setbtn', 'borderTopWidth'), '0px', `[${w}] מסגרת סביב הדרופדאון`);
  assert.ok(await page.$('.mt-setbtn .mt-swatch'));
  const tools = await page.$$eval('.mt-vtool', (l) => l.map((e) => ({ label: e.getAttribute('aria-label'), pressed: e.getAttribute('aria-pressed'), visibleText: [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), caption: !!e.querySelector('.ib-caption'), size: `${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}` })));
  assert.deepEqual(tools.map((t) => t.label), ['מעגלי קרבה', 'מסלול', 'חישוב הגעה']);
  assert.ok(tools.every((t) => !t.visibleText && !t.caption && t.size === '40x40' && t.pressed === 'false'), `[${w}] ${JSON.stringify(tools)}`);
  assert.equal(await page.$('.mt-more'), null, `[${w}] "⋯" מוצג עם 3 כלים`);
  assert.equal(await page.$('.mt-ondot'), null);
  assert.ok(await page.$('.mt-vclose.ib') && await page.$('.mt-vclose-sep'), `[${w}] × או מפריד`);
  for (const i of [0, 2]) {
    const sel = `.mt-vtools > .mt-vtool:nth-child(${i + 1})`;
    await page.hover(sel); await sleep(500);
    assert.equal(await tipShown(sel), true, `[${w}] טולטיפ כלי ${i}`);
    const tip = await rect(`${sel} .ib-tip`);
    assert.ok(tip.l >= 0 && tip.r <= w && tip.b <= 900, `[${w}] טולטיפ חתוך: ${JSON.stringify(tip)}`);
    assert.ok(!hit(tip, await rect('.mt-setbtn')), `[${w}] טולטיפ חופף את הדרופדאון`);
  }
  await shot('03-vessel-tooltip');
  await page.mouse.move(5, 500);
  await page.focus('.mt-vtool'); await page.keyboard.press('Enter'); await sleep(900);
  assert.equal(await page.$eval('.mt-vtool', (e) => e.getAttribute('aria-pressed')), 'true', `[${w}] aria-pressed`);
  assert.equal(await css('.mt-vtool', 'borderBottomStyle', '::after'), 'solid', `[${w}] אין קו מתחת לאייקון`);
  assert.doesNotMatch(await css('.mt-vtool', 'backgroundColor'), /rgba\(0, 0, 0, 0\)|transparent/, `[${w}] אין רקע לכלי פעיל`);
  await page.evaluate(() => document.activeElement.blur()); await page.mouse.move(5, 500); await sleep(300);
  await shot('04-tool-active');
  // "כל הכלים": פס ניטרלי, ומצב חלקי = mixed
  await page.evaluate(() => { window.history.pushState({}, '', '/?v=v3'); window.dispatchEvent(new PopStateEvent('popstate')); }); await sleep(300);
  await page.click('.mt-setbtn'); await page.click('.mt-setrow.all'); await sleep(300);
  assert.equal(await top(), rgb('#5b6e8f'), `[${w}] הפס לא ניטרלי ב"כל הכלים"`);
  assert.equal(await page.$eval('.mt-vtool', (e) => e.getAttribute('aria-pressed')), 'mixed');
  assert.equal(await css('.mt-vtool', 'borderBottomStyle', '::after'), 'dashed');
  await shot('05-all-vessels-neutral');

  // ===== מסך: אין חפיפות (כולל מגירה פתוחה וניתוח אזור רחב) =====
  await page.evaluate(() => [...document.querySelectorAll('.mt-tool')].find((b) => b.textContent.includes('חקירת שטח')).click()); await sleep(300);
  await page.click('[data-cluster=tools]'); await sleep(100); await page.click('[data-cluster=tools]'); await sleep(300);
  await page.waitForFunction(() => !!window.__seaMap);
  await page.evaluate(() => window.__seaMap.jumpTo({ center: [34.7, 32.8], zoom: 8 })); await sleep(700);
  // נקודות באזור הפנוי של המפה, מימין לסרגל האנכי
  const barNow = await rect('.mt-bar');
  const x0 = barNow.r + 40;
  const pts = [[x0, 300], [x0 + 120, 300], [x0 + 120, 420]];
  for (const [x, y] of pts) { await page.mouse.click(x, y); await sleep(150); }
  await page.keyboard.press('Enter');
  await page.waitForSelector('.area-panel.wide', { timeout: 8000 }); await sleep(900);
  const R = { cluster: await rect('.mt-cluster'), bar: await rect('.mt-bar'), panel: await rect('.mt-panel'), zoom: await rect('.maplibregl-ctrl-top-left .maplibregl-ctrl-group'), vbar: await rect('.mt-vbar'), search: await rect('.map-search') };
  for (const [a, b] of [['cluster', 'zoom'], ['cluster', 'vbar'], ['cluster', 'search'], ['bar', 'panel'], ['bar', 'vbar'], ['bar', 'zoom'], ['panel', 'zoom'], ['panel', 'vbar'], ['panel', 'cluster']]) {
    assert.ok(!hit(R[a], R[b]), `[${w}] חפיפה ${a}/${b}: ${JSON.stringify([R[a], R[b]])}`);
  }
  assert.ok(R.panel.w >= 319, `[${w}] הפאנל צר מ-320: ${R.panel.w}`);
  await shot('06-area-no-overlap');
  await page.close();
}

await browser.close();
if (problems.length) { console.error('שגיאות קונסולה:\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('map controls e2e OK', widths.join(','));
