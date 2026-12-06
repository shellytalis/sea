// שלב 8: בדיקת e2e לחלון "נתוני שידור". שימוש: node broadcast-e2e.mjs <outDir>
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out = process.argv[2] ?? '.';
const base = process.env.BASE ?? 'http://localhost:5173';
fs.mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080 });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

await page.goto(`${base}/?v=v1`, { waitUntil: 'networkidle0' });
await page.waitForSelector('.bp');
const q = (fn) => page.$eval('.bp', fn);
ok(await q((e) => e.getAttribute('role') === 'dialog' && e.getAttribute('aria-label') === 'נתוני שידור'), 'role=dialog + aria-label');
const labels = await page.$$eval('.bp-row dt', (a) => a.map((x) => x.textContent));
console.log('fields:', labels.join(' | '));
ok(labels.join() === 'IMO,MMSI,סימן קריאה,מיקום,מהירות,כיוון,יעד,קליטה אחרונה', 'fields and order');
ok(await page.$eval('.bp-name bdi', (e) => e.dir === 'ltr'), 'name LTR');
const w = await q((e) => e.getBoundingClientRect().width);
ok(w === 340, `width ${w}`);
const m = await page.$eval('.bp-list', (e) => ({ ch: e.clientHeight, sh: e.scrollHeight, ti: e.tabIndex, sw: getComputedStyle(e).scrollbarWidth }));
console.log('list', JSON.stringify(m));
ok(m.sh > m.ch && m.ch === 264 && m.ti === 0 && m.sw === 'thin', 'inner scroll, max-h 264, tabindex 0, thin scrollbar');
ok(await page.$eval('.bp-row:last-child', (e) => getComputedStyle(e).borderBottomWidth === '0px'), 'no line after last row');
// Tab order
const names = [];
await page.focus('body');
await page.$eval('.bp-head', (e) => e.querySelector('button').focus());
for (let i = 0; i < 5; i++) {
  names.push(await page.evaluate(() => { const a = document.activeElement; return a.getAttribute('aria-label') || a.className || a.tagName; }));
  await page.keyboard.press('Tab');
}
console.log('tab order:', names.join(' > '));
ok(names[0] === 'מזער' && names[1] === 'סגור' && names[2] === 'התמקד במפה' && names[3] === 'שדות נתוני שידור' && /bp-link/.test(names[4]), 'tab order');
await page.screenshot({ path: `${out}/broadcast-many.png`, clip: await q((e) => { const r = e.getBoundingClientRect(); return { x: r.x - 12, y: r.y - 12, width: r.width + 24, height: r.height + 24 }; }) });
await page.screenshot({ path: `${out}/broadcast-map-1920.png` });
// לחיצה על שורה שאינה IMO לא עושה כלום
await page.click('.bp-row:nth-child(2) dd');
ok(new URL(page.url()).pathname === '/', 'non-IMO row does nothing');
// Esc
await page.keyboard.press('Escape');
await new Promise((r) => setTimeout(r, 300));
ok(!(await page.$('.bp')), 'Esc closes');
// IMO
await page.goto(`${base}/?v=v1`, { waitUntil: 'networkidle0' });
await page.waitForSelector('.bp-link');
await page.click('.bp-link');
await new Promise((r) => setTimeout(r, 300));
ok(new URL(page.url()).pathname === '/vessels/v1', 'IMO link goes to vessel page');
// design: few fields
await page.goto(`${base}/design`, { waitUntil: 'networkidle0' });
const demos = await page.$$('.bp-demo .bp');
await demos[1].evaluate((e) => e.scrollIntoView({ block: 'center' }));
const few = await demos[1].evaluate((e) => ({ ch: e.querySelector('.bp-list').clientHeight, sh: e.querySelector('.bp-list').scrollHeight }));
ok(few.sh <= few.ch && few.ch === 132, `few fields shrink to content ${JSON.stringify(few)}`);
await (await page.$('.bp-demo')).screenshot({ path: `${out}/broadcast-many-few.png` });
await demos[1].screenshot({ path: `${out}/broadcast-few.png` });
await browser.close();
process.exit(fails ? 1 : 0);
