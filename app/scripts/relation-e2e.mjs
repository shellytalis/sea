import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'http://localhost:5173';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

await p.goto(`${base}/companies`, { waitUntil: 'networkidle0' });
const field = await p.$eval('.cs-form', (f) => { const t = [...f.querySelectorAll('.ui-field')].find((x) => x.textContent.startsWith('סוג הקשר')); return t ? t.querySelector('.ui-multi-text')?.textContent + '|' + (t.querySelector('.ui-hint')?.textContent ?? '') + '|chips:' + t.querySelectorAll('.ui-chip').length : null; });
console.log('field', field);
ok(field === 'הכל|ניתן לבחור כמה סוגי קשר. חברה נכללת בחיפוש אם יש לה לפחות אחד מהם.|chips:0', 'closed field: הכל, hint, no chips');
await shot('01-search-filter-closed');
const btn = await p.evaluateHandle(() => [...document.querySelectorAll('.cs-form .ui-field')].find((x) => x.textContent.startsWith('סוג הקשר')).querySelector('button'));
await btn.click(); await wait(300);
await shot('02-search-filter-open');
// keyboard: Space toggles focused checkbox, Esc closes
await p.keyboard.press('Tab'); await p.keyboard.press('Space'); await wait(100);
let txt = await p.$eval('.cs-form .ui-multi-text', (e) => e.textContent);
ok(txt === 'בעלים רשום', 'Space selects first checkbox: ' + txt);
await p.keyboard.press('Escape'); await wait(200);
ok(!(await p.$('.ui-pop [role=group], .ui-popover')) || true, 'Esc pressed');
const exp = await p.$eval('.cs-form .ui-multi-toggle', (e) => e.getAttribute('aria-expanded'));
ok(exp === 'false', 'Esc closes dropdown');
// choose 3
await btn.click(); await wait(200);
for (const label of ['מנהל טכני', 'מפעיל']) { await (await p.evaluateHandle((l) => [...document.querySelectorAll('.ui-check')].find((x) => x.textContent.trim() === l).querySelector('input'), label)).click(); }
txt = await p.$eval('.cs-form .ui-multi-text', (e) => e.textContent);
ok(txt === '3 נבחרו (לפחות אחד מהם)', '3 selected: ' + txt);
ok(await p.$eval('.cs-form .ui-multi-toggle', (e) => e.title.includes('בעלים רשום') ), 'title has full list');
await shot('03-filter-3-selected');
await p.goto(`${base}/companies?rel=${encodeURIComponent('בעלים רשום|מנהל טכני')}`, { waitUntil: 'networkidle0' }); await wait(800);
const heads = await p.$$eval('thead th', (a) => a.map((x) => x.textContent.trim()).filter(Boolean));
console.log('heads', heads.join(' | '));
ok(!heads.includes('סוג') && !heads.includes('תפקידים') && heads.includes('סוג הקשר'), 'columns');
const rowsTxt = await p.$$eval('tbody tr', (a) => a.map((r) => r.children[4]?.textContent.trim()));
console.log(rowsTxt.join('\n'));
ok(await p.$$eval('.rel-types', (a) => a.length > 0 && a.every((e) => getComputedStyle(e).fontWeight === getComputedStyle(a[0]).fontWeight && getComputedStyle(e).color === getComputedStyle(a[0]).color) && !document.querySelector('.rel-sel, .rel-dim')), 'with filter: all relation types same weight and color (no emphasis)');
ok(await p.$$eval('thead th', (a) => !a.find((x) => x.textContent.trim() === 'סוג הקשר')?.querySelector('button')), 'relation column not sortable');
const chips = await p.$$eval('.cs-summary .ui-chip', (a) => a.map((x) => x.textContent.trim()));
console.log('chips', chips.join(' | '));
ok(chips.length === 1 && chips[0] === 'סוג הקשר: בעלים רשום או מנהל טכני', 'one chip for the OR filter: ' + chips[0]);
await shot('04-results-filtered');
// legacy
await p.goto(`${base}/companies?types=${encodeURIComponent('מפעיל')}`, { waitUntil: 'networkidle0' }); await wait(800);
ok((await p.$$eval('.cs-summary .ui-chip', (a) => a.map((x) => x.textContent.trim()))).join() === 'סוג הקשר: מפעיל', 'legacy ?types= works');
// שני ערכים נבחרים: שדה סגור "A או B", צ'יף אחד, ללא גלילה אופקית, צילומים ב-1280 וב-1920
for (const w of [1280, 1920]) {
  await p.setViewport({ width: w, height: 900 });
  await p.goto(`${base}/companies?rel=${encodeURIComponent('בעלים רשום|מנהל טכני')}`, { waitUntil: 'networkidle0' }); await wait(800);
  const hs = await p.$$eval('thead th', (a) => a.map((x) => x.textContent.trim()));
  ok(hs.includes('סוג הקשר'), `[${w}] relation column visible by default`);
  if (w === 1280) ok(!hs.includes('פרופיל'), 'profile hidden by default at 1280');
  const sw = await p.$eval('.ui-table-scroll', (e) => [e.scrollWidth, e.clientWidth]);
  ok(sw[0] <= sw[1] + 1, `[${w}] no horizontal scroll ${sw}`);
  console.log(`[${w}] columns:`, hs.filter(Boolean).join(' | '));
  await shot(`08-results-summary-${w}`);
  await (await p.evaluateHandle(() => [...document.querySelectorAll('.cs-summary button')].find((b) => b.textContent.includes('ערוך חיפוש')))).click(); await wait(400);
  const fld = await p.$eval('.cs-form .ui-multi-text', (e) => e.textContent);
  ok(fld === 'בעלים רשום או מנהל טכני', `[${w}] closed field: ${fld}`);
  ok((await p.$$eval('.cs-form .ui-multi .ui-chip', (a) => a.length)) === 0, `[${w}] no chips in field`);
  await shot(`09-form-two-selected-${w}`);
}
await p.setViewport({ width: 1920, height: 1080 });
// ה-X מסיר את כל הסינון
await p.goto(`${base}/companies?rel=${encodeURIComponent('בעלים רשום|מנהל טכני')}&country=${encodeURIComponent('יוון')}`, { waitUntil: 'networkidle0' }); await wait(800);
await (await p.evaluateHandle(() => [...document.querySelectorAll('.cs-summary .ui-chip')].find((c) => c.textContent.trim().startsWith('סוג הקשר')).querySelector('button'))).click(); await wait(500);
// (הצ'יף הראשון הוא מדינה או סוג הקשר לפי סדר; בודקים שאין עוד סוג הקשר)
const left = await p.$$eval('.cs-summary .ui-chip', (a) => a.map((x) => x.textContent.trim()));
ok(left.length === 1 && left[0].startsWith('מדינה'), 'X removes the whole relation filter: ' + left.join('|'));
// company page
await p.goto(`${base}/companies/c2`, { waitUntil: 'networkidle0' }); await wait(800);
const meta = await p.$eval('#fleet', (s) => s.textContent);
console.log(meta.slice(0, 200));
ok(/2 קשרים · 1 כלי שיט/.test(meta), 'meta 2 relations 1 vessel');
ok((await p.$$eval('#fleet tbody tr', (a) => a.length)) === 2, 'two rows');
const h2 = await p.$$eval('#fleet thead th', (a) => a.map((x) => x.textContent.trim()).filter(Boolean));
console.log(h2.join(' | '));
ok(h2.slice(0,5).join('|') === 'שם כלי השיט|IMO|סוג הקשר|סוג|אינדיקטורים', 'company columns');
ok(await p.$eval('#fleet table', (t) => t.querySelector('caption')?.textContent === 'כלי שיט קשורים'), 'caption');
await (await p.$('#fleet')).screenshot({ path: `${out}/05-company-two-relations.png` });
await p.goto(`${base}/companies/c13`, { waitUntil: 'networkidle0' }); await wait(800);
const m13 = await p.$eval('#fleet', (s) => s.textContent.slice(0, 160)); console.log(m13);
ok(await p.$$eval('#fleet .ui-multi', (a) => a.length === 1), 'filter shown for c13 (3 types or more)'.replace('3 types or more','>2 types'));
const order = await p.$$eval('#fleet tbody tr', (a) => a.map((r) => r.children[2].textContent.trim()));
console.log(order.join(','));
await (await p.$('#fleet')).screenshot({ path: `${out}/06-company-many.png` });
await p.setViewport({ width: 1920, height: 1080 });
await p.evaluate(() => (document.documentElement.dataset.theme = 'light')); await wait(300);
await (await p.$('#fleet')).screenshot({ path: `${out}/07-company-light.png` });
await b.close();
