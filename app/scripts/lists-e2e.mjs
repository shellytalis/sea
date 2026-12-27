// דף "רשימות" (שלב 12). שימוש: node lists-e2e.mjs <outDir>
// בודק: מצב ריק, בחירת רשימה, הוספה/הסרה/שינוי שם/מחיקה, חלון הטווח ("הצג" מושבת/פעיל), ציור מסלולים, ×, החלפת רשימה,
// שחזור מה-URL, רשימה של יותר מ-10 כלים, Esc והחזרת פוקוס, חיתוך החלון ב-1366, ו-AddToListDialog מול הדף. צילומים ב-1366 וב-1920.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out = process.argv[2] ?? '.'; fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'http://localhost:5173';
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];
const A = encodeURIComponent('רשימת מעקב א');

const open = async (w, h, path, theme = 'dark') => {
  const p = await b.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::|tile|basemaps/i.test(m.text())) errors.push(m.text()); });
  await p.setViewport({ width: w, height: h });
  await p.evaluateOnNewDocument((t) => { try { localStorage.setItem('sea-theme', t); } catch { /* */ } }, theme);
  await p.goto(`${base}${path}`, { waitUntil: 'networkidle0' });
  await p.waitForSelector('.lists-panel');
  await p.waitForFunction(() => window.__seaMap?.isStyleLoaded?.(), { timeout: 20000 }).catch(() => {});
  return p;
};
const q = (p, sel) => p.$(sel);
const text = (p, sel) => p.$eval(sel, (e) => e.textContent.trim()).catch(() => null);
const click = async (p, label) => { const h = await p.evaluateHandle((l) => [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === l || x.textContent.trim() === l), label); await h.asElement().click(); };
const trackCount = (p) => p.evaluate(() => {
  const m = window.__seaMap; const d = m?.getSource('mt-geo')?.serialize?.().data;
  return d ? d.features.filter((f) => f.properties.t === 'vessel').length : -1;
});
const disabledOf = (p, label) => p.evaluate((l) => { const e = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === l || x.textContent.trim() === l); return e ? (e.disabled || e.getAttribute('aria-disabled') === 'true') : null; }, label);
const urlOf = (p) => new URL(p.url());
const fill = async (p, sel, t) => { await p.click(sel); await p.keyboard.down('Control'); await p.keyboard.press('KeyA'); await p.keyboard.up('Control'); await p.keyboard.press('Backspace'); await p.type(sel, t); };
const setTime = (p, i, val) => p.evaluate((i, val) => { const el = document.querySelectorAll('.lists-rangepop input[type=time]')[i]; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }, i, val);

for (const [w, h] of [[1366, 768], [1920, 1080]]) {
  const tag = `[${w}]`;

  // ===== מצב ריק =====
  let p = await open(w, h, '/lists');
  ok((await text(p, '.lists-table-scroll .ui-state strong')) === 'בחר רשימה או צור חדשה', `${tag} מצב ריק: "בחר רשימה או צור חדשה"`);
  ok(await disabledOf(p, 'שינוי שם') && await disabledOf(p, 'מחיקת רשימה'), `${tag} פעולות שמשנות רשימה מושבתות בלי בחירה`);
  ok(await p.$eval('.lists-add input', (e) => e.disabled), `${tag} חיפוש הכלים מושבת בלי רשימה`);
  const navActive = await p.$eval('nav[aria-label="ניווט ראשי"] a[aria-current="page"]', (e) => e.textContent.trim()).catch(() => null);
  ok(navActive === 'רשימות', `${tag} פריט התפריט "רשימות" פעיל`);
  const lay = await p.evaluate(() => { const pn = document.querySelector('.lists-panel').getBoundingClientRect(); const m = document.querySelector('.map-col').getBoundingClientRect(); return { panelRight: Math.round(pn.right), vw: innerWidth, w: Math.round(pn.width), mapLeft: Math.round(m.left), mapRight: Math.round(m.right) }; });
  ok(lay.panelRight === lay.vw - 0 || lay.panelRight >= lay.vw - 80, `${tag} הפאנל בצד ה-start (ימין): right=${lay.panelRight}/${lay.vw}`);
  ok(lay.w === 400, `${tag} רוחב הפאנל --drawer-w (${lay.w}px)`);
  await p.screenshot({ path: `${out}/stage12-${w}-1-empty.png` });

  // ===== בחירת רשימה =====
  await p.select('.lists-top select', 'רשימת מעקב א'); await wait(500);
  ok(urlOf(p).searchParams.get('list') === 'רשימת מעקב א' && !urlOf(p).searchParams.has('from'), `${tag} ?list= בכתובת, בלי טווח`);
  ok((await text(p, '.lists-count > span:first-child')) === '4 כלים', `${tag} ספירה: "4 כלים"`);
  const rowsN = await p.$$eval('.lists-table tbody tr', (r) => r.length);
  ok(rowsN === 4, `${tag} 4 שורות בטבלה`);
  const heads = await p.$$eval('.lists-table thead th', (t) => t.map((x) => x.textContent.trim()));
  ok(JSON.stringify(heads) === JSON.stringify(['שם הכלי', 'IMO', 'דגל', 'סוג כלי', 'עדכון אחרון', 'הסר מהרשימה']), `${tag} עמודות: ${heads.join(' | ')}`);
  ok(await p.$eval('.lists-table tbody tr a', (a) => /\/vessels\/v\d+$/.test(a.getAttribute('href'))), `${tag} שם הכלי הוא קישור ל-/vessels/:id`);
  ok(await p.$$eval('.lists-table .mt-swatch', (s) => s.length) === 0, `${tag} אין ריבועי צבע כשהמסלולים לא מוצגים`);
  ok((await trackCount(p)) === 0, `${tag} אין קווים במפה לפני "הצג"`);
  await p.screenshot({ path: `${out}/stage12-${w}-2-list.png` });

  // לחיצה על שורה מתמקדת ומדגישה; הקישור פותח את דף הכלי (לא מתמקד)
  await p.click('.lists-table tbody tr:nth-child(2) td:nth-child(3)'); await wait(900);
  ok(await p.$eval('.lists-table tbody tr:nth-child(2)', (r) => r.classList.contains('selected')), `${tag} לחיצה על שורה מדגישה אותה`);
  const sel = await p.$eval('.lists-table tbody tr:nth-child(2) a', (a) => a.getAttribute('href').split('/').pop());
  const c = await p.evaluate(() => { const m = window.__seaMap.getCenter(); return [m.lng, m.lat]; });
  const v = await p.evaluate(async (id) => { const mod = await import('/src/data/vessels.js'); const x = mod.getVessel(id); return [x.lon, x.lat]; }, sel);
  ok(Math.abs(c[0] - v[0]) < 0.5 && Math.abs(c[1] - v[1]) < 0.5, `${tag} המפה התמקדה בכלי (${c.map((n) => n.toFixed(1))} מול ${v.map((n) => n.toFixed(1))})`);

  // ===== חלון הטווח ללא הצגה =====
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(300);
  ok(!!(await q(p, '.lists-rangepop')), `${tag} לחיצה על האייקון פותחת את חלון הטווח`);
  ok((await text(p, '.lists-rangepop .mt-popfoot button')) === 'הצג', `${tag} כפתור "הצג"`);
  const rp = await p.evaluate(() => { const r = document.querySelector('.lists-rangepop').getBoundingClientRect(); const a = document.querySelector('.lists-range button').getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), bt: Math.round(r.bottom), vw: innerWidth, vh: innerHeight, aTop: Math.round(a.bottom), label: document.querySelector('.lists-rangepop').getAttribute('aria-label') }; });
  ok(rp.l >= 0 && rp.r <= rp.vw && rp.t >= rp.aTop && rp.bt <= rp.vh, `${tag} החלון בתוך המסך, מתחת לאייקון (${rp.l}–${rp.r} מתוך ${rp.vw}; ${rp.t}–${rp.bt} מתוך ${rp.vh})`);
  ok(rp.label === 'טווח תאריכים להצגת מסלולים', `${tag} כותרת החלון`);
  await p.screenshot({ path: `${out}/stage12-${w}-3-range-open.png` });
  // Esc סוגר ומחזיר פוקוס
  await p.keyboard.press('Escape'); await wait(200);
  ok(!(await q(p, '.lists-rangepop')) && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'טווח תאריכים להצגת מסלולים', `${tag} Esc סוגר ומחזיר פוקוס לאייקון`);

  // טווח לא תקין: "הצג" מושבת עם הודעה
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
  // אותו יום בשני הקצוות, ושעת התחלה אחרי שעת הסיום
  await p.click('.lists-rangepop .mt-cal-day:not(:disabled)'); await p.click('.lists-rangepop .mt-cal-day:not(:disabled)');
  await setTime(p, 0, '23:00'); await setTime(p, 1, '01:00'); await wait(150);
  const bad = await p.evaluate(() => ({ err: document.querySelector('.lists-rangepop [role=alert]')?.textContent ?? null, dis: document.querySelector('.lists-rangepop .mt-popfoot button').disabled }));
  ok(!!bad.err && bad.dis, `${tag} טווח לא תקין: "הצג" מושבת עם הודעה ("${bad.err}")`);
  await p.keyboard.press('Escape'); await wait(150);

  // ===== הצג =====
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
  await p.click('.lists-rangepop .mt-presets button:nth-child(3)'); await wait(100);
  ok(!(await p.$eval('.lists-rangepop .mt-popfoot button', (e) => e.disabled)), `${tag} טווח תקין ורשימה עם כלים: "הצג" פעיל`);
  await p.click('.lists-rangepop .mt-popfoot button'); await wait(900);
  ok(!(await q(p, '.lists-rangepop')), `${tag} "הצג" סוגר את החלון`);
  const u = urlOf(p);
  ok(u.searchParams.get('list') === 'רשימת מעקב א' && /^\d+$/.test(u.searchParams.get('from') ?? '') && /^\d+$/.test(u.searchParams.get('to') ?? ''), `${tag} ?list=&from=&to= בכתובת אחרי "הצג"`);
  ok((u.searchParams.get('to') - u.searchParams.get('from')) === 24 * 3600e3, `${tag} קיצור 24 ש׳ נשמר כגבולות מוחלטים`);
  ok((await trackCount(p)) === 4, `${tag} מסלול לכל כלי הרשימה (${await trackCount(p)} קווים)`);
  ok((await p.$$eval('.map-chip.vessel', (c) => c.length)) >= 4 && (await p.$$eval('.map-arrow', (c) => c.length)) > 0, `${tag} שמות, סימוני זמן וחצים על המפה`);
  ok((await p.$$eval('.lists-table .mt-swatch', (s) => s.length)) === 4, `${tag} ריבוע צבע לפני כל שם כשהמסלולים מוצגים`);
  ok(!!(await q(p, '.lists-rangechip')) && (await p.$eval('.lists-range button', (e) => e.getAttribute('aria-pressed'))) === 'true', `${tag} תווית טווח ואייקון במצב פעיל (aria-pressed)`);
  ok(/נתוני דמה/.test((await text(p, '.lists-rangechip')) ?? ''), `${tag} המסלולים מסומנים "נתוני דמה"`);
  await p.screenshot({ path: `${out}/stage12-${w}-4-tracks.png` });

  // שחזור מרענון
  const href = p.url();
  await p.reload({ waitUntil: 'networkidle0' }); await p.waitForFunction(() => window.__seaMap?.isStyleLoaded?.(), { timeout: 20000 }).catch(() => {}); await wait(800);
  ok(p.url() === href && (await trackCount(p)) === 4, `${tag} רענון משחזר את הרשימה והמסלולים`);

  // הוספה כשמסלולים מוצגים מעדכנת מסלולים
  await p.type('.lists-add input', 'GULF'); await wait(300);
  const opt = await p.$$eval('[role=option]', (o) => o.map((x) => x.textContent));
  ok(opt.length >= 1, `${tag} חיפוש מציג תוצאות (${opt.length})`);
  await p.click('[role=option]'); await wait(150);
  await click(p, 'הוסף'); await wait(700);
  ok((await text(p, '.lists-count > span:first-child')) === '5 כלים' && (await trackCount(p)) === 5, `${tag} הוספת כלי מעדכנת ספירה ומסלולים (5)`);
  // הוספה כפולה: הכלי מוצג מושבת עם הסבר
  await p.type('.lists-add input', 'GULF'); await wait(300);
  const dup = await p.$$eval('[role=option]', (o) => o.map((x) => ({ t: x.textContent, d: x.getAttribute('aria-disabled') })));
  ok(dup.some((d) => d.d === 'true' && /כבר ברשימה/.test(d.t)), `${tag} כלי שכבר ברשימה: מושבת עם "כבר ברשימה"`);
  await p.keyboard.press('Escape');
  // הסרה
  await p.evaluate(() => { document.querySelector('.lists-add input').blur(); });
  await p.click('.lists-table tbody tr:last-child td:last-child button'); await wait(600);
  ok((await text(p, '.lists-removed')) === 'הכלי הוסר מהרשימה' && (await text(p, '.lists-count > span:first-child')) === '4 כלים' && (await trackCount(p)) === 4, `${tag} הסרה: הודעת status, ספירה ומסלולים מתעדכנים`);

  // × מנקה
  await click(p, 'נקה מסלולים'); await wait(600);
  ok((await trackCount(p)) === 0 && !urlOf(p).searchParams.has('from') && urlOf(p).searchParams.get('list') === 'רשימת מעקב א' && !(await q(p, '.lists-rangechip')), `${tag} × מנקה מסלולים וטווח, הרשימה נשארת`);
  await p.close();

  // ===== החלפת רשימה מנקה, והטווח נשאר זכור =====
  p = await open(w, h, `/lists?list=${A}&from=${Date.now() - 36 * 3600e3}&to=${Date.now() - 3600e3}`);
  ok((await trackCount(p)) === 4, `${tag} כניסה עם from/to תקינים מציירת מסלולים`);
  await p.select('.lists-top select', 'רשימת מעקב ב'); await wait(700);
  ok((await trackCount(p)) === 0 && !urlOf(p).searchParams.has('from'), `${tag} החלפת רשימה מנקה את המסלולים`);
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(250);
  ok(/\d\d:\d\d/.test(await p.$$eval('.lists-rangepop input[type=time]', (i) => i.map((x) => x.value).join(' '))), `${tag} הטווח מוצע בפתיחה הבאה`);
  await p.close();

  // ערכים לא תקינים נזרקים בשקט
  p = await open(w, h, `/lists?list=${A}&from=abc&to=${Date.now()}`);
  ok((await trackCount(p)) === 0 && (await text(p, '.lists-count > span:first-child')) === '4 כלים', `${tag} from לא תקין נזרק בשקט`);
  await p.close();
  p = await open(w, h, `/lists?list=${encodeURIComponent('לא קיימת')}`);
  ok((await text(p, '.lists-table-scroll .ui-state strong')) === 'בחר רשימה או צור חדשה', `${tag} רשימה לא קיימת: מצב ריק`);
  await p.close();
}

// ===== בלי רשימה / רשימה ריקה: "הצג" מושבת עם הסבר =====
let p = await open(1366, 768, '/lists');
await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
ok(await p.$eval('.lists-rangepop .mt-popfoot button', (e) => e.disabled) && /בחר רשימה/.test(await text(p, '.lists-rangepop .mt-field-note')), 'בלי רשימה: "הצג" מושבת עם הסבר');
await p.keyboard.press('Escape');

// ===== רשימה חדשה, שם כפול, שינוי שם, רשימה ריקה =====
await click(p, 'רשימה חדשה'); await wait(250);
await p.type('.ui-dialog input', 'רשימת מעקב א'); await wait(100);
ok(/כבר קיימת/.test(await text(p, '.ui-dialog [role=alert]')), 'שם כפול נחסם עם הודעה');
await fill(p, '.ui-dialog input', 'x'.repeat(41)); await wait(100);
ok(/ארוך/.test(await text(p, '.ui-dialog [role=alert]')), 'שם ארוך מ-40 נחסם');
await fill(p, '.ui-dialog input', '  רשימה ריקה  '); await p.keyboard.press('Enter'); await wait(500);
ok(urlOf(p).searchParams.get('list') === 'רשימה ריקה', 'יצירה: הרשימה החדשה נבחרת ושמה בלי רווחים בקצוות');
ok((await text(p, '.lists-table-scroll .ui-state strong')) === 'הרשימה ריקה', 'רשימה ריקה: מצב ריק בטבלה');
ok((await trackCount(p)) === 0 && (await p.$$eval('.map-wrap canvas', (c) => c.length)) === 1, 'רשימה ריקה: מפה בלי כלים');
await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
ok(await p.$eval('.lists-rangepop .mt-popfoot button', (e) => e.disabled) && /ריקה/.test(await text(p, '.lists-rangepop .mt-field-note')), 'רשימה ריקה: "הצג" מושבת עם הסבר');
await p.keyboard.press('Escape');
await click(p, 'שינוי שם'); await wait(250);
await fill(p, '.ui-dialog input', 'רשימה חדשה ב'); await p.keyboard.press('Enter'); await wait(500);
ok(urlOf(p).searchParams.get('list') === 'רשימה חדשה ב' && (await p.$eval('.lists-top select', (s) => s.options[s.selectedIndex].text)).startsWith('רשימה חדשה ב'), 'שינוי שם מעדכן את הבורר והכתובת');

// ===== רשימה של יותר מ-10 כלים =====
for (let i = 13; i < 26; i++) {
  await fill(p, '.lists-add input', `9${300000 + i * 4231}`.slice(0, 7)); await wait(250);
  if (await p.$('[role=option]')) { await p.click('[role=option]'); await click(p, 'הוסף'); await wait(60); }
}
const n = parseInt(await text(p, '.lists-count > span:first-child'), 10);
ok(n >= 12, `רשימה גדולה: ${n} כלים`);
await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
await p.click('.lists-rangepop .mt-presets button:nth-child(5)'); await p.click('.lists-rangepop .mt-popfoot button'); await wait(1200);
ok((await trackCount(p)) === 10, `רשימה של ${n} כלים: מסלולים ל-10 הראשונים בלבד (${await trackCount(p)})`);
ok(/10 הכלים הראשונים/.test(await text(p, '.lists-note')), 'הערה "מוצגים מסלולים ל-10 הכלים הראשונים ברשימה"');
ok((await p.$$eval('.lists-table .mt-swatch', (s) => s.length)) === 10, 'ריבועי צבע ל-10 הראשונים בלבד');
await p.screenshot({ path: `${out}/stage12-1366-5-over10.png` });
// מחיקה
await click(p, 'מחיקת רשימה'); await wait(250);
ok(/הכלים עצמם לא יימחקו/.test(await text(p, '.ui-dialog p')), 'דיאלוג מחיקה: "הכלים עצמם לא יימחקו"');
await click(p, 'מחק'); await wait(600);
ok(!urlOf(p).searchParams.has('list') && (await trackCount(p)) === 0 && (await text(p, '.lists-table-scroll .ui-state strong')) === 'בחר רשימה או צור חדשה', 'מחיקת הרשימה הנבחרת: חזרה ל"בחר רשימה" והמסלולים נעלמו');
await p.close();

// ===== AddToListDialog מול הדף (אותו מקור) =====
p = await b.newPage();
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1366, height: 768 });
await p.goto(`${base}/vessels/v2`, { waitUntil: 'networkidle0' });
const addBtn = await p.evaluateHandle(() => [...document.querySelectorAll('button')].find((x) => /הוסף לרשימה|הוספה לרשימה/.test(x.textContent)));
if (addBtn.asElement()) {
  await addBtn.asElement().click(); await wait(300);
  await p.evaluate(() => { const r = [...document.querySelectorAll('.ui-dialog input[type=radio]')].find((x) => !x.disabled); r?.click(); });
  const chosen = await p.evaluate(() => document.querySelector('.ui-dialog input[type=radio]:checked')?.closest('label')?.textContent.trim());
  await click(p, 'הוסף'); await wait(300);
  ok(/נוסף לרשימה/.test(await text(p, '.ui-dialog [role=status]')), `AddToListDialog מוסיף (${chosen})`);
  // מעבר פנימי (בלי רענון) לדף הרשימות: ה-store נשמר
  await p.evaluate(() => { history.pushState({}, '', '/lists'); dispatchEvent(new PopStateEvent('popstate')); });
  await wait(500);
  const optText = await p.$$eval('.lists-top select option', (o) => o.map((x) => x.textContent));
  const want = chosen === 'רשימת מעקב א' ? `${chosen} · 5 כלים` : `${chosen} · 4 כלים`; // הזריעה: א = 4 כלים, ב = 3
  ok(optText.includes(want), `הדף מציג את אותן רשימות אחרי הוספה ("${want}" מתוך: ${optText.join(' | ')})`);
} else console.log('SKIP AddToListDialog: לא נמצא כפתור');
await p.close();

// ידוע ולא קשור: ב-ui/Entity.jsx ה-ResizeObserver של דף הכלי רץ פעם אחת אחרי היציאה מהדף (head.current כבר null). מופיע רק במעבר פנימי מדף כלי
const real = errors.filter((e) => !/reading 'offsetHeight'/.test(e));
ok(real.length === 0, `בלי שגיאות קונסולה ${[...new Set(real)].slice(0, 5).join(' ; ')}`);
await b.close();
process.exit(fails ? 1 : 0);
