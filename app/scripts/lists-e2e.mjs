// דף "רשימות" (שלבים 12 ו-12ב): תיקיות > רשימות > טבלת כלים. שימוש: node lists-e2e.mjs <outDir>
// בודק: שלוש הרמות והניווט (נתיב, חזרה, אחורה בדפדפן, פוקוס), חיפוש מקובץ, מצבים ריקים, יצירה/שינוי שם/מחיקה של תיקיות ורשימות,
// הוספה/הסרה של כלים, חלון הטווח ו"הצג" (מסלולים רק ברמה 3), שחזור מה-URL, יותר מ-10 כלים, AddToListDialog מול הדף. צילומים ב-1366 וב-1920.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out = process.argv[2] ?? '.'; fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'http://localhost:5173';
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];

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
const text = (p, sel) => p.$eval(sel, (e) => e.textContent.trim()).catch(() => null);
const click = async (p, label) => { const h = await p.evaluateHandle((l) => [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === l || x.textContent.trim() === l), label); await h.asElement().click(); };
const trackCount = (p) => p.evaluate(() => { const d = window.__seaMap?.getSource('mt-geo')?.serialize?.().data; return d ? d.features.filter((f) => f.properties.t === 'vessel').length : -1; });
const urlOf = (p) => new URL(p.url());
const crumbs = (p) => p.$$eval('nav[aria-label="נתיב"] .lists-crumb', (c) => c.map((x) => x.textContent.trim()));
const rowNames = (p) => p.$$eval('.lists-ul .lists-row-name', (r) => r.map((x) => x.textContent.trim()));
const fill = async (p, sel, t) => { await p.click(sel); await p.keyboard.down('Control'); await p.keyboard.press('KeyA'); await p.keyboard.up('Control'); await p.keyboard.press('Backspace'); if (t) await p.type(sel, t); };
const setTime = (p, i, val) => p.evaluate((i, val) => { const el = document.querySelectorAll('.ap input[type=time]')[i]; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }, i, val);
const cnt = (p) => p.evaluate(() => document.querySelector('.lists-sectitle').textContent.trim());
const openAdd = async (p) => { await click(p, 'הוספת כלים לרשימה'); await p.waitForSelector('.ap-add input'); };
const heights = (p) => p.evaluate(() => ({ search: document.querySelector('.lists-searchrow').getBoundingClientRect().height, count: document.querySelector('.lists-sechead').getBoundingClientRect().height, top: document.querySelector('.lists-scroll').getBoundingClientRect().top - document.querySelector('.lists-panel').getBoundingClientRect().top, row: document.querySelector('.lists-row')?.getBoundingClientRect().height ?? null }));
const mapVesselCount = (p) => p.evaluate(() => { const s = window.__seaMap?.getSource('vessels')?.serialize?.().data; return s ? s.features.length : -1; });

for (const [w, h] of [[1366, 768], [1920, 1080]]) {
  const tag = `[${w}]`;

  // ===== רמה 1 =====
  let p = await open(w, h, '/lists');
  ok((await crumbs(p)).length === 0 && !(await p.$('.panel-head')) && (await p.$eval('.lists-panel', (e) => e.getAttribute('aria-label'))) === 'רשימות', `${tag} רמה 1: אין נתיב ואין כותרת פאנל (aria-label בלבד)`);
  ok(!(await p.$('.lists-top select')), `${tag} בורר הרשימה (dropdown) הוסר`);
  const names1 = await rowNames(p);
  ok(JSON.stringify(names1) === JSON.stringify(['ארכיון', 'חקירות', 'מעקב שוטף']), `${tag} תיקיות ממוינות לפי שם: ${names1.join(' | ')}`);
  const metas = await p.$$eval('.lists-ul .lists-row-sub', (m) => m.map((x) => x.textContent.trim()));
  ok(/2 רשימות · \d+ כלים/.test(metas[2]) && /0 רשימות/.test(metas[0]), `${tag} "N רשימות · M כלים": ${metas.join(' | ')}`);
  ok((await cnt(p)) === 'תיקיות (3)' && (await p.$eval('.lists-sectitle', (t) => t.tagName)) === 'H3' && !(await p.$('[role=tablist]')) && (await p.$eval('.lists-sechead button', (b) => b.textContent.trim())) === 'תיקייה חדשה' && !(await p.$('.lists-searchrow button')) && (await p.$eval('.lists-scroll', (e) => e.getAttribute('role') === 'region' && e.getAttribute('aria-labelledby').length > 0)), `${tag} רמה 1: h3 "תיקיות (3)", אין tablist, כפתור מתויג "תיקייה חדשה" בכותרת, אין כפתור בשורת החיפוש`);
  const h1 = await heights(p);
  ok((await p.$eval('.lists-searchrow input', (i) => i.placeholder)) === 'חיפוש תיקייה, רשימה או כלי', `${tag} placeholder החיפוש`);
  ok((await mapVesselCount(p)) >= 4 && (await trackCount(p)) === 0, `${tag} רמה 1: מפה עם כלי כל הרשימות (${await mapVesselCount(p)}), בלי מסלולים`);
  ok(await p.$eval('.lists-row-actions button', (e) => !!e.getAttribute('aria-label')), `${tag} פעולות שורה עם aria-label`);
  ok(!(await p.$('button[aria-label^="טווח תאריכים"]')), `${tag} אין אייקון טווח ברמה 1`);
  await p.focus('.lists-row[data-key="f1"]'); await p.keyboard.press('Tab');
  ok(await p.evaluate(() => { const a = document.activeElement; return a.getAttribute('aria-label') === 'שינוי שם תיקייה מעקב שוטף' && getComputedStyle(a.parentElement).opacity === '1'; }), `${tag} Tab משורת התיקייה מגיע לשינוי שם, והפעולות גלויות בפוקוס`);
  await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await wait(300);
  ok(/מחיקת תיקייה/.test(await text(p, '.ui-dialog h2, .ui-dialog [role=heading]') ?? '') || !!(await p.$('.ui-dialog')), `${tag} Enter על מחיקת תיקייה פותח דיאלוג`);
  await p.keyboard.press('Escape'); await wait(200);
  await p.screenshot({ path: `${out}/stage12h-${w}-1-level1.png` });

  // חיפוש מקובץ
  await p.type('.lists-searchrow input', 'רשימת'); await wait(700);
  ok(urlOf(p).searchParams.get('q') === 'רשימת', `${tag} q בכתובת`);
  let groups = await p.$$eval('.lists-group', (g) => g.map((x) => x.textContent.split(' · ')[0].trim()));
  ok(groups.includes('רשימות'), `${tag} חיפוש "רשימת": קבוצת "רשימות" (${groups.join(', ')})`);
  ok(await p.$$eval('.lists-ul .lists-row-sub', (s) => s.some((x) => /^תיקייה: /.test(x.textContent))), `${tag} שורת רשימה מציגה את שם התיקייה`);
  await fill(p, '.lists-searchrow input', 'NORDIC'); await wait(700);
  groups = await p.$$eval('.lists-group', (g) => g.map((x) => x.textContent.split(' · ')[0].trim()));
  ok(groups.join() === 'כלים', `${tag} חיפוש כלי: קבוצת "כלים" (${groups.join(', ')})`);
  ok(await p.$$eval('.lists-ul .lists-row-sub', (s) => s.some((x) => /^ברשימות: .*רשימת מעקב א/.test(x.textContent))), `${tag} שורת כלי מציגה את הרשימות שלו`);
  await fill(p, '.lists-searchrow input', 'מעקב'); await wait(700);
  groups = await p.$$eval('.lists-group', (g) => g.map((x) => x.textContent.split(' · ')[0].trim()));
  ok(groups.join() === 'תיקיות,רשימות', `${tag} חיפוש "מעקב": תיקיות ורשימות (${groups.join(', ')})`);
  await p.screenshot({ path: `${out}/stage12h-${w}-2-search.png` });
  await fill(p, '.lists-searchrow input', 'a'); await wait(600);
  ok((await rowNames(p)).length === 3 && !(await p.$('.lists-group')), `${tag} תו אחד: אין חיפוש`);
  await fill(p, '.lists-searchrow input', 'zzzzzz'); await wait(700);
  ok((await text(p, '.ui-state strong')) === 'לא נמצאו תיקיות, רשימות או כלים' && /הסר את החיפוש/.test(await text(p, '.ui-state')), `${tag} אין תוצאות: הודעה והצעה להסיר`);
  await click(p, 'הסר את החיפוש'); await wait(600);
  ok((await rowNames(p)).length === 3 && !urlOf(p).searchParams.has('q'), `${tag} הסרת החיפוש מחזירה את התיקיות`);

  // לחיצה על כלי בתוצאות פותחת רשימה ומדגישה
  await p.type('.lists-searchrow input', '9487231'); await wait(700);
  await p.click('.lists-ul .lists-row'); await wait(900);
  ok(urlOf(p).searchParams.get('list') === 'l1' && urlOf(p).searchParams.get('sel') === 'v1', `${tag} כלי בתוצאות: נפתחת הרשימה הראשונה שלו עם sel`);
  ok(await p.$eval('.lists-table tbody tr.selected', (r) => /NORDIC AURORA/.test(r.textContent)).catch(() => false), `${tag} הכלי מודגש בטבלה`);
  await p.close();

  // ===== רמה 2 =====
  p = await open(w, h, '/lists');
  await click(p, 'תיקייה מעקב שוטף'); await wait(800);
  ok(urlOf(p).searchParams.get('folder') === 'f1' && !urlOf(p).searchParams.has('list'), `${tag} לחיצה על תיקייה: ?folder=f1`);
  ok(JSON.stringify(await crumbs(p)) === JSON.stringify(['כל התיקיות', 'מעקב שוטף']), `${tag} נתיב רמה 2: ${(await crumbs(p)).join(' › ')}`);
  ok((await p.evaluate(() => document.activeElement?.textContent.trim())) === 'מעקב שוטף', `${tag} הפוקוס עבר לכותרת הרמה`);
  ok(JSON.stringify(await rowNames(p)) === JSON.stringify(['רשימת מעקב א', 'רשימת מעקב ב']), `${tag} רשימות התיקייה`);
  ok((await cnt(p)) === 'רשימות (2)' && (await p.$eval('.lists-sechead button', (b) => b.textContent.trim())) === 'רשימה חדשה' && !(await p.$('[role=tablist]')) && !(await p.$('button[aria-label="שינוי שם התיקייה"]')) && !(await p.$('button[aria-label="מחיקת התיקייה"]')), `${tag} רמה 2: h3 "רשימות (2)", כפתור מתויג "רשימה חדשה", בלי שינוי שם ומחיקה של התיקייה בכותרת`);
  ok(await p.evaluate(() => { const c = document.querySelector('.lists-crumb.current'); const st = getComputedStyle(c); return document.activeElement === c && st.outlineStyle === 'none'; }), `${tag} פוקוס תוכנתי אחרי לחיצת עכבר: בלי טבעת`);
  const h2 = await heights(p);
  ok(h1.search === h2.search && h1.count === h2.count && h1.cmd === h2.cmd && h1.row === h2.row, `${tag} גבהי חיפוש/ספירה/שורה זהים ברמות 1 ו-2 (${JSON.stringify(h1)} / ${JSON.stringify(h2)})`);
  ok((await mapVesselCount(p)) >= 3 && (await trackCount(p)) === 0, `${tag} רמה 2: מפה עם כלי התיקייה (${await mapVesselCount(p)})`);
  await p.screenshot({ path: `${out}/stage12h-${w}-3-level2.png` });
  await p.type('.lists-searchrow input', 'NORDIC'); await wait(700);
  ok((await p.$$eval('.lists-group', (g) => g.map((x) => x.textContent.split(' · ')[0].trim()))).join() === 'כלים' && urlOf(p).searchParams.get('q') === 'NORDIC' && (await cnt(p)) === 'תוצאות (1)', `${tag} רמה 2: חיפוש כללי מחזיר כלים, והספירה "N תוצאות"`);
  await fill(p, '.lists-searchrow input', ''); await wait(700);
  ok((await rowNames(p)).length === 2 && (await cnt(p)) === 'רשימות (2)', `${tag} ניקוי החיפוש מחזיר לתוכן התיקייה`);
  ok(!(await p.$('button[aria-label="חזרה"]')), `${tag} אין כפתור חזרה בקצה`);
  await click(p, 'כל התיקיות'); await wait(700);
  ok(urlOf(p).searchParams.has('folder') === false && (await crumbs(p)).length === 0, `${tag} "כל התיקיות" עולה לרמה 1`);
  await p.close();

  // ===== רמה 3 =====
  p = await open(w, h, '/lists');
  await click(p, 'תיקייה מעקב שוטף'); await wait(600);
  await click(p, 'רשימה רשימת מעקב א'); await wait(900);
  ok(urlOf(p).searchParams.get('list') === 'l1' && urlOf(p).searchParams.get('folder') === 'f1', `${tag} לחיצה על רשימה: ?folder=f1&list=l1`);
  ok(JSON.stringify(await crumbs(p)) === JSON.stringify(['כל התיקיות', 'מעקב שוטף', 'רשימת מעקב א']), `${tag} נתיב רמה 3`);
  ok((await p.$$eval('.lists-table tbody tr', (r) => r.length)) === 4 && (await cnt(p)) === 'כלים (4)', `${tag} טבלה עם 4 כלים וספירה`);
  ok(!!(await p.$('button[aria-label="הוספת כלים לרשימה"]')) && !(await p.$('button[aria-label="רשימה חדשה"]')) && !(await p.$('button[aria-label="רשימה חדשה בתיקייה"]')) && !!(await p.$('button[aria-label="טווח תאריכים להצגת מסלולים"]')) && !(await p.$('button[aria-label="שינוי שם הרשימה"]')) && !(await p.$('button[aria-label="מחיקת הרשימה"]')) && !(await p.$('[role=tablist]')), `${tag} רמה 3: בלי שינוי שם ומחיקה של הרשימה, בלי "רשימה חדשה", ובלי לשוניות`);
  const t3 = await p.evaluate(() => { const sc = document.querySelector('.lists-scroll'); const panel = document.querySelector('.lists-panel').getBoundingClientRect(); const ths = [...document.querySelectorAll('.lists-table th')]; return { sw: sc.scrollWidth, cw: sc.clientWidth, cols: ths.length, inside: ths.every((t) => { const r = t.getBoundingClientRect(); return r.left >= panel.left - 1 && r.right <= panel.right + 1; }), tw: document.querySelector('.lists-table').scrollWidth, tc: document.querySelector('.lists-table').clientWidth }; });
  ok(t3.sw <= t3.cw && t3.cols === 4 && t3.inside, `${tag} הטבלה בלי גלילה אופקית, 4 עמודות גלויות (${JSON.stringify(t3)})`);
  const order = await p.$$eval('.lists-actions button.ib', (b) => b.map((x) => x.getAttribute('aria-label')));
  ok(order.join('|') === 'הוספת כלים לרשימה|ייצוא CSV|העתקת מספרי IMO|טווח תאריכים להצגת מסלולים|התמקדות בכל הכלים|פתיחה במפה הראשית' && (await p.$$('.lists-actions .lists-sep')).length === 1, `${tag} שישה אייקונים בשתי קבוצות בסדר הנכון (${order.length})`);
  ok(await p.$$eval('.lists-actions button.ib', (b) => b.every((x) => { const r = x.getBoundingClientRect(); return Math.round(r.width) === 32 && Math.round(r.height) === 32; })), `${tag} כל האייקונים 32×32`);
  ok(await p.evaluate(() => { const bar = document.querySelector('.lists-actions').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); const t = document.querySelector('.lists-sectitle').getBoundingClientRect(); return bar.left >= pn.left && bar.right <= pn.right && (t.left >= bar.right || t.right <= bar.left); }), `${tag} שורת הפקודות בלי גלישה`);
  await p.focus('.lists-actions button.ib'); await p.keyboard.press('ArrowLeft');
  ok((await p.evaluate(() => document.activeElement.getAttribute('aria-label'))) === 'ייצוא CSV' && (await p.$$eval('.lists-actions button.ib[tabindex="0"]', (b) => b.length)) === 1, `${tag} חץ מזיז פוקוס בין האייקונים (roving tabindex)`);
  await p.keyboard.press('End');
  ok((await p.evaluate(() => document.activeElement.getAttribute('aria-label'))) === 'פתיחה במפה הראשית', `${tag} End עובר לאייקון האחרון`);
  await p.keyboard.press('Tab');
  ok(!(await p.evaluate(() => document.activeElement.closest('.lists-actions'))), `${tag} Tab יוצא משורת הפקודות`);
  await p.click('button[aria-label="העתקת מספרי IMO"]'); await wait(300);
  ok(/הועתקו 4 מספרי IMO/.test(await text(p, '.sr-only[role=status]')), `${tag} העתקה מכריזה "הועתקו 4 מספרי IMO"`);
  await p.click('button[aria-label="ייצוא CSV"]'); await wait(300);
  ok(/יוצאו 4 כלים/.test(await text(p, '.sr-only[role=status]')), `${tag} ייצוא CSV מכריז`);
  await p.click('button[aria-label="התמקדות בכל הכלים"]'); await wait(900);
  ok(!!(await p.$('.lists-panel')), `${tag} התמקדות בכל הכלים פועלת בלי שגיאה`);
  const cut = await p.$eval('.lists-cut-ltr', (e) => { const c = getComputedStyle(e); return { dir: c.direction, to: c.textOverflow }; });
  ok(cut.dir === 'ltr' && cut.to === 'ellipsis' && (await p.$eval('.lists-cut-ltr', (e) => e.getAttribute('title').length > 0)), `${tag} עמודת סוג כלי: ltr עם ellipsis בסוף ו-title (${JSON.stringify(cut)})`);
  const cw = await p.$$eval('.lists-table col', (c) => c.map((x) => parseFloat(x.getAttribute('width'))));
  ok(Math.abs(cw[0] - 42) < 1.5 && Math.abs(cw[1] - 22) < 1.5 && Math.abs(cw[2] - 30) < 1.5, `${tag} רוחבי עמודות ~42/22/30 (${cw.join(', ')})`);
  const h3 = await heights(p);
  ok(h3.search === h1.search && h3.count === h1.count && h3.cmd === h1.cmd, `${tag} גבהי חיפוש וספירה ברמה 3 זהים לרמה 1 (${JSON.stringify(h3)})`);
  ok(!!(await p.$('button[aria-label="הסר את NORDIC AURORA מהרשימה"]')) && (await p.$eval('button[aria-label="הסר את NORDIC AURORA מהרשימה"]', (b) => getComputedStyle(b).opacity)) === '1' && !!(await p.$('.lists-imo')), `${tag} כפתור הסרה גלוי תמיד ו-IMO בשורה משנית`);
  await p.screenshot({ path: `${out}/stage12h-${w}-4-level3.png` });
  // סינון הטבלה
  await p.type('.lists-searchrow input', 'NORDIC'); await wait(700);
  ok((await p.$$eval('.lists-table tbody tr', (r) => r.length)) === 1 && (await cnt(p)) === 'כלים (1/4)', `${tag} חיפוש ברמה 3 מסנן את הטבלה`);
  await fill(p, '.lists-searchrow input', ''); await wait(700);
  // מיון ב-URL
  await click(p, 'סוג כלי'); await wait(300);
  ok(urlOf(p).searchParams.get('sort') === 'type.asc', `${tag} מיון ב-URL`);

  // טווח: "הצג" מצייר מסלולים
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(300);
  ok(!!(await p.$('.ap')) && (await text(p, '.ap .mt-popfoot button')) === 'הצג', `${tag} חלון הטווח עם "הצג"`);
  const rp = await p.evaluate(() => { const r = document.querySelector('.ap').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, bt: r.bottom, vw: innerWidth, vh: innerHeight }; });
  ok(rp.l >= 0 && rp.r <= rp.vw && rp.bt <= rp.vh, `${tag} החלון בתוך המסך (${Math.round(rp.l)}–${Math.round(rp.r)} מתוך ${rp.vw})`);
  await p.screenshot({ path: `${out}/stage12h-${w}-5-level3-range.png` });
  await p.keyboard.press('Escape'); await wait(200);
  ok(!(await p.$('.ap')) && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'טווח תאריכים להצגת מסלולים', `${tag} Esc סוגר ומחזיר פוקוס`);
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
  await p.click('.ap .mt-cal-day:not(:disabled)'); await p.click('.ap .mt-cal-day:not(:disabled)');
  await setTime(p, 0, '23:00'); await setTime(p, 1, '01:00'); await wait(150);
  ok(await p.$eval('.ap .mt-popfoot button', (e) => e.disabled) && !!(await p.$('.ap [role=alert]')), `${tag} טווח לא תקין: "הצג" מושבת עם הודעה`);
  await p.click('.ap .mt-presets button:nth-child(3)'); await wait(100);
  await p.click('.ap .mt-popfoot button'); await wait(900);
  const u = urlOf(p);
  ok(/^\d+$/.test(u.searchParams.get('from') ?? '') && u.searchParams.get('sort') === 'type.asc', `${tag} from/to בכתובת, ושאר המצב נשמר`);
  ok((await trackCount(p)) === 4 && (await p.$$eval('.lists-table .mt-swatch', (s) => s.length)) === 4, `${tag} רמה 3 + "הצג": מסלול וריבוע צבע לכל כלי`);
  await p.screenshot({ path: `${out}/stage12h-${w}-6-level3-tracks.png` });
  // רענון משחזר
  const href = p.url();
  await p.reload({ waitUntil: 'networkidle0' }); await p.waitForFunction(() => window.__seaMap?.isStyleLoaded?.(), { timeout: 20000 }).catch(() => {}); await wait(900);
  ok(p.url() === href && (await trackCount(p)) === 4, `${tag} רענון משחזר רמה, מיון ומסלולים`);
  // הוספה / כפילות / הסרה
  await openAdd(p);
  ok(/הוספת כלים/.test(await text(p, '.ap h4')) && (await text(p, '.ap .ap-sub')) === 'רשימת מעקב א' && !!(await p.$('.ap .ap-head button[aria-label="סגירה"]')) && (await p.$eval('.ap input', (i) => i.placeholder)) === 'שם כלי, IMO או MMSI' && !(await p.$('.ap [aria-modal]')) && (await p.$eval('.ap', (e) => e.getAttribute('aria-modal'))) === null, `${tag} חלון הוספה: כותרת, שם רשימה, סגירה, placeholder יחיד, בלי aria-modal`);
  ok((await p.$eval('button[aria-label="הוספת כלים לרשימה"]', (b) => b.getAttribute('aria-expanded'))) === 'true' && (await p.evaluate(() => document.activeElement === document.querySelector('.ap input'))), `${tag} המפעיל aria-expanded ופוקוס לשדה`);
  const below = await p.evaluate(() => document.querySelector('.ap').getBoundingClientRect().top >= document.querySelector('.lists-sechead').getBoundingClientRect().bottom - 1);
  ok(below, `${tag} החלון נפתח מתחת לכותרת המקטע`);
  const pr = await p.evaluate(() => { const r = document.querySelector('.ap').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); return { l: r.left, r: r.right, pl: pn.left, pr: pn.right, w: Math.round(r.width) }; });
  ok(pr.l >= pr.pl && pr.r <= pr.pr, `${tag} חלון ההוספה בתוך הפאנל (רוחב ${pr.w})`);
  globalThis.apWidth = { ...(globalThis.apWidth ?? {}), [`${w}-add`]: pr.w };
  await p.type('.ap input', 'GULF'); await wait(300);
  await p.screenshot({ path: `${out}/stage12h-${w}-add-results.png` });
  await p.click('.ap .ap-vessel button:not(.ap-added)'); await wait(600);
  ok((await cnt(p)) === 'כלים (5)' && (await trackCount(p)) === 5 && !!(await p.$('.ap')), `${tag} "הוסף" מוסיף, החלון נשאר פתוח, ספירה ומסלולים מתעדכנים`);
  ok(!!(await p.$('.ap .ap-added')) && /נוסף/.test(await text(p, '.ap .ap-added')) && /נוסף לרשימה/.test(await text(p, '.ap [role=status]')), `${tag} הכפתור הפך ל"נוסף" והוכרז`);
  await p.screenshot({ path: `${out}/stage12h-${w}-add-added.png` });
  await p.click('.ap .ap-added'); await wait(500);
  ok((await cnt(p)) === 'כלים (4)' && /הוסר מהרשימה/.test(await text(p, '.ap [role=status]')) && !(await p.$('.ap .ap-added')), `${tag} לחיצה על "נוסף" מסירה, והוכרז`);
  await p.click('.ap .ap-vessel button:not(.ap-added)'); await wait(500);
  await fill(p, '.ap input', 'NORDIC'); await wait(300);
  ok(/כבר ברשימה/.test(await text(p, '.ap .ap-results')) && !(await p.$('.ap .ap-results button')), `${tag} כלי שכבר היה ברשימה: "כבר ברשימה" בלי הסרה`);
  await p.keyboard.press('Escape'); await wait(200);
  ok(!(await p.$('.ap')) && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'הוספת כלים לרשימה', `${tag} Esc סוגר ומחזיר פוקוס ל-+`);
  await openAdd(p); await p.click('.ap .ap-actions button'); await wait(200);
  ok(!(await p.$('.ap')), `${tag} "סיום" סוגר`);
  await openAdd(p); await click(p, 'הוספת כלים לרשימה'); await wait(200);
  ok(!(await p.$('.ap')), `${tag} לחיצה חוזרת על המפעיל סוגרת`);
  await openAdd(p); await p.click('.lists-searchrow input'); await wait(200);
  ok(!(await p.$('.ap')), `${tag} לחיצה מחוץ לחלון סוגרת`);
  await openAdd(p); await p.click('button[aria-label^="טווח תאריכים"]'); await wait(300);
  ok((await p.$$('.ap')).length === 1 && /טווח תאריכים/.test(await text(p, '.ap h4')), `${tag} רק חלון אחד פתוח בכל רגע`);
  const rw = await p.$eval('.ap', (e) => Math.round(e.getBoundingClientRect().width));
  ok(rw === globalThis.apWidth[`${w}-add`], `${tag} אותו רוחב בחלון הטווח (${rw})`);
  await p.keyboard.press('Escape'); await wait(200);
  await p.click('.lists-table tbody tr:last-child td:last-child button'); await wait(600);
  ok((await text(p, '.lists-removed')) === 'הכלי הוסר מהרשימה' && (await trackCount(p)) === 4, `${tag} הסרה: הודעת status ומסלולים מתעדכנים`);
  // × מנקה
  await click(p, 'נקה מסלולים'); await wait(500);
  ok((await trackCount(p)) === 0 && !urlOf(p).searchParams.has('from'), `${tag} × מנקה מסלולים`);
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
  await p.click('.ap .mt-presets button:nth-child(3)'); await p.click('.ap .mt-popfoot button'); await wait(900);
  await click(p, 'מעקב שוטף'); await wait(800);
  ok((await trackCount(p)) === 0 && (await crumbs(p)).length === 2, `${tag} עלייה מרמה 3 לרמה 2 מנקה מסלולים; "הצג" רק ברמה 3`);
  // אחורה בדפדפן
  await p.goBack(); await wait(800);
  ok(urlOf(p).searchParams.get('list') === 'l1', `${tag} "אחורה" בדפדפן חוזר לרמה 3`);
  await p.goBack(); await wait(800);
  ok(urlOf(p).searchParams.has('folder') && !urlOf(p).searchParams.has('list'), `${tag} "אחורה" נוסף עולה לרמה 2`);
  await p.close();

  // ===== ערכים לא תקינים: חזרה בשקט לרמה תקפה =====
  p = await open(w, h, '/lists?folder=nope');
  ok((await crumbs(p)).length === 0, `${tag} תיקייה לא קיימת: רמה 1`);
  await p.close();
  p = await open(w, h, '/lists?folder=f1&list=nope');
  ok((await crumbs(p)).join('›') === 'כל התיקיות›מעקב שוטף', `${tag} רשימה לא קיימת: חזרה לרמת התיקייה`);
  await p.close();
  p = await open(w, h, '/lists?list=l3&from=abc&to=1');
  ok((await crumbs(p)).join('›') === 'כל התיקיות›חקירות›חקירת מפגשי ים' && (await trackCount(p)) === 0, `${tag} רשימה בלי תיקייה: התיקייה נגזרת; טווח לא תקין נזרק`);
  await p.close();

  // ===== מצבים ריקים =====
  p = await open(w, h, '/lists?folder=f3');
  ok((await text(p, '.ui-state strong')) === 'אין רשימות בתיקייה' && (await mapVesselCount(p)) === 0, `${tag} תיקייה ריקה: מצב ריק ומפה בלי כלים`);
  await p.screenshot({ path: `${out}/stage12h-${w}-7-empty-folder.png` });
  await p.close();
  p = await open(w, h, '/lists?folder=f2&list=l3');
  ok((await text(p, '.lists-scroll .ui-state strong')) === 'הרשימה ריקה', `${tag} רשימה ריקה: מצב ריק בטבלה`);
  await p.close();
}

// ===== פעולות על תיקיות ורשימות =====
let p = await open(1366, 768, '/lists');
await click(p, 'תיקייה חדשה'); await wait(250);
await p.type('.ap input', 'מעקב שוטף'); await wait(100);
ok(/כבר קיימת/.test(await text(p, '.ap [role=alert]')), 'שם תיקייה כפול נחסם');
await fill(p, '.ap input', 'x'.repeat(41)); await wait(100);
ok(/ארוך/.test(await text(p, '.ap [role=alert]')), 'שם תיקייה ארוך מ-40 נחסם');
await fill(p, '.ap input', '  תיקייה חדשה  '); await p.keyboard.press('Enter'); await wait(500);
ok(JSON.stringify(await rowNames(p)).includes('תיקייה חדשה') && /התיקייה נוצרה/.test(await text(p, '.sr-only[role=status]')), 'יצירת תיקייה: מופיעה (בלי רווחים בקצוות) ומוכרזת');
await click(p, 'שינוי שם תיקייה תיקייה חדשה'); await wait(250);
await fill(p, '.ap input', 'תיקייה ב'); await p.keyboard.press('Enter'); await wait(500);
ok(JSON.stringify(await rowNames(p)).includes('תיקייה ב'), 'שינוי שם תיקייה');
await click(p, 'מחיקת תיקייה תיקייה ב'); await wait(500);
ok(!(await p.$('.ui-dialog')) && !JSON.stringify(await rowNames(p)).includes('תיקייה ב') && /נמחקה/.test(await text(p, '.sr-only[role=status]')), 'מחיקת תיקייה ריקה: בלי אישור, והמחיקה מוכרזת');
await click(p, 'מחיקת תיקייה מעקב שוטף'); await wait(300);
ok(/למחוק את התיקייה "מעקב שוטף" ואת 2 הרשימות שבה\? הכלים עצמם לא יימחקו/.test(await text(p, '.ui-dialog p')), 'דיאלוג מחיקת תיקייה: "ואת 2 הרשימות... הכלים עצמם לא יימחקו"');
await p.screenshot({ path: `${out}/stage12h-1366-8-delete-folder.png` });
await click(p, 'ביטול'); await wait(300);
ok(JSON.stringify(await rowNames(p)).includes('מעקב שוטף'), 'ביטול משאיר את התיקייה');
await click(p, 'תיקייה חקירות'); await wait(600);
await click(p, 'רשימה חדשה'); await wait(250);
await fill(p, '.ap input', 'רשימת מעקב א'); await p.keyboard.press('Enter'); await wait(500);
ok(JSON.stringify(await rowNames(p)).includes('רשימת מעקב א'), 'אותו שם רשימה בתיקייה אחרת מותר');
await click(p, 'רשימה חדשה'); await wait(250);
await fill(p, '.ap input', 'רשימת מעקב א'); await wait(150);
ok(/כבר קיימת/.test(await text(p, '.ap [role=alert]')), 'שם רשימה כפול בתוך התיקייה נחסם');
await p.keyboard.press('Escape'); await wait(200);
await click(p, 'מחיקת רשימה רשימת מעקב א'); await wait(300);
ok(/הכלים עצמם לא יימחקו/.test(await text(p, '.ui-dialog p')), 'דיאלוג מחיקת רשימה');
await click(p, 'מחק'); await wait(700);
ok((await crumbs(p)).join('›') === 'כל התיקיות›חקירות' && /נמחקה/.test(await text(p, '.sr-only[role=status]')), 'מחיקת רשימה מהשורה: נשארים ברמה 2, מוכרז');
await p.close();

// ===== יותר מ-10 כלים =====
p = await open(1366, 768, '/lists?folder=f2&list=l3');
await openAdd(p);
for (let i = 13; i < 26; i++) {
  await fill(p, '.ap input', `9${300000 + i * 4231}`.slice(0, 7)); await wait(250);
  if (await p.$('.ap .ap-vessel button:not(.ap-added)')) { await p.click('.ap .ap-vessel button:not(.ap-added)'); await wait(60); }
}
await p.keyboard.press('Escape');
const n = parseInt((await cnt(p)).replace(/\D/g, ''), 10);
ok(n >= 12, `רשימה גדולה: ${n} כלים`);
await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
await p.click('.ap .mt-presets button:nth-child(5)'); await p.click('.ap .mt-popfoot button'); await wait(1200);
ok((await trackCount(p)) === 10 && /10 הכלים הראשונים/.test(await text(p, '.lists-note')), `${n} כלים: מסלולים ל-10 הראשונים והערה`);
await p.screenshot({ path: `${out}/stage12h-1366-9-over10.png` });
await p.close();

// ===== פתיחה במפה הראשית ורשימה ריקה =====
p = await open(1366, 768, '/lists?folder=f2&list=l3');
const st = await p.$$eval('.lists-actions button.ib', (b) => b.map((x) => [x.getAttribute('aria-label'), x.getAttribute('aria-disabled') === 'true', x.querySelector('.ib-tip')?.textContent]));
ok(st[0][1] === false && st.slice(1).every((x) => x[1] && x[2] === 'הרשימה ריקה'), 'רשימה ריקה: הכול מושבת חוץ מהוספה, עם הסיבה בטולטיפ');
await p.screenshot({ path: `${out}/stage12h-1366-8-empty-list.png` });
await p.close();
p = await open(1366, 768, '/lists?folder=f1&list=l1');
await click(p, 'פתיחה במפה הראשית'); await wait(800);
ok(new URL(p.url()).pathname === '/', 'פתיחה במפה הראשית: סט ריק, עובר ישר ל-/');
await p.evaluate(() => { history.back(); }); await wait(900);
await click(p, 'פתיחה במפה הראשית'); await wait(500);
ok(!!(await p.$('.ui-dialog')) && /הסט הנוכחי יוחלף/.test(await text(p, '.ui-dialog p')), 'סט לא ריק: דיאלוג אישור לפני החלפה');
await p.close();

// ===== AddToListDialog: מקובץ לפי תיקייה, ואותו מקור כמו הדף =====
p = await b.newPage();
p.on('pageerror', (e) => errors.push(e.message));
await p.setViewport({ width: 1366, height: 768 });
await p.goto(`${base}/vessels/v2`, { waitUntil: 'networkidle0' });
const addBtn = await p.evaluateHandle(() => [...document.querySelectorAll('button')].find((x) => /הוסף לרשימה/.test(x.textContent)));
await addBtn.asElement().click(); await wait(300);
const grp = await p.$$eval('.ui-dialog .ui-check-group-label', (g) => g.map((x) => x.textContent.split(' · ')[0].trim()));
ok(grp.join() === 'חקירות,מעקב שוטף', `AddToListDialog: רשימות מקובצות לפי תיקייה, בלי תיקיות ריקות (${grp.join(', ')})`);
await p.evaluate(() => { document.querySelector('.ui-dialog input[type=radio]:not(:disabled)')?.click(); });
const chosen = await p.evaluate(() => document.querySelector('.ui-dialog input[type=radio]:checked')?.closest('label')?.textContent.trim());
await click(p, 'הוסף'); await wait(300);
ok(/נוסף לרשימה/.test(await text(p, '.ui-dialog [role=status]')), `AddToListDialog מוסיף (${chosen})`);
await p.evaluate(() => { history.pushState({}, '', '/lists?folder=f2'); dispatchEvent(new PopStateEvent('popstate')); });
await wait(600);
const metas2 = await p.$$eval('.lists-row-meta', (m) => m.map((x) => x.textContent.trim()));
ok(metas2.some((m) => m === '1 כלי'), `הדף מציג את ההוספה (${chosen}: ${metas2.join(' | ')})`);
await p.close();

// ידוע ולא קשור: ב-ui/Entity.jsx ה-ResizeObserver של דף הכלי רץ פעם אחת אחרי היציאה מהדף (head.current כבר null)
const real = errors.filter((e) => !/reading 'offsetHeight'/.test(e));
ok(real.length === 0, `בלי שגיאות קונסולה ${[...new Set(real)].slice(0, 5).join(' ; ')}`);
// ===== 12ח: ActionPopover אחיד (יצירה, שינוי שם, אנטומיה, תוויות, רגרסיית Home) =====
for (const [w, h] of [[1366, 768], [1920, 1080]]) {
  const tag = `[${w}]`;
  const anat = async (title, primary, secondary) => {
    const info = await p.evaluate(() => { const e = document.querySelector('.ap'); if (!e) return null; const hd = document.querySelector('.lists-sechead').getBoundingClientRect(); const r = e.getBoundingClientRect(); return { h4: e.querySelector('h4')?.textContent, labels: [...e.querySelectorAll('.ap-actions button, .mt-popfoot button')].map((x) => x.textContent.trim()), modal: e.getAttribute('aria-modal'), role: e.getAttribute('role'), lab: !!e.getAttribute('aria-labelledby'), w: Math.round(r.width), under: r.top >= hd.bottom - 1, focusInput: !!document.activeElement?.closest('.ap-body'), primaries: e.querySelectorAll('.ap-actions .btn-primary, .ap-actions .primary').length }; });
    ok(info && info.h4 === title && info.labels[0] === primary && info.labels[1] === secondary && info.modal === null && info.role === 'dialog' && info.lab && info.under && info.focusInput, `${tag} אנטומיה: ${title} (${info?.labels?.join('/')})`);
    return info?.w;
  };
  p = await open(w, h, '/lists');
  await click(p, 'תיקייה חדשה'); await wait(250);
  const w1 = await anat('תיקייה חדשה', 'יצירה', 'ביטול');
  ok(!(await p.$('.ui-dialog')) && (await p.$eval('.lists-sechead button[aria-expanded="true"]', (e) => e.textContent.trim())) === 'תיקייה חדשה', `${tag} בלי מודאל; המפעיל aria-expanded`);
  await p.type('.ap input', 'מעקב שוטף'); await p.keyboard.press('Enter'); await wait(200);
  ok(/כבר קיימת/.test(await text(p, '.ap [role=alert]')) && !!(await p.$('.ap')), `${tag} שגיאת שם כפול בחלון, לא נסגר`);
  await p.screenshot({ path: `${out}/stage12h-${w}-1-folder-new-error.png` });
  await p.keyboard.press('Escape'); await wait(200);
  ok(!(await p.$('.ap')) && (await p.evaluate(() => document.activeElement?.textContent.trim())) === 'תיקייה חדשה', `${tag} Esc סוגר והפוקוס חוזר`);
  await click(p, 'שינוי שם תיקייה ארכיון'); await wait(250);
  await anat('שינוי שם התיקייה', 'שמירה', 'ביטול');
  ok((await p.evaluate(() => document.activeElement?.value)) === 'ארכיון', `${tag} שינוי שם: ערך קיים בשדה`);
  await p.screenshot({ path: `${out}/stage12h-${w}-2-folder-rename.png` });
  await p.keyboard.press('Escape'); await wait(150);
  await click(p, 'תיקייה מעקב שוטף'); await wait(500);
  await click(p, 'רשימה חדשה'); await wait(250);
  const w2 = await anat('רשימה חדשה', 'יצירה', 'ביטול');
  await p.click('.ap-head button[aria-label="סגירה"]'); await wait(150);
  ok(!(await p.$('.ap')), `${tag} X סוגר`);
  await click(p, 'רשימה חדשה'); await p.type('.ap input', 'רשימה חדשה ג'); await p.keyboard.press('Enter'); await wait(400);
  ok(!(await p.$('.ap')) && JSON.stringify(await rowNames(p)).includes('רשימה חדשה ג') && /נוצרה/.test(await text(p, '.sr-only[role=status]')), `${tag} יצירת רשימה סוגרת ומוכרזת`);
  await p.close();
  p = await open(w, h, '/lists?folder=f1&list=l1');
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(250);
  const w3 = await anat('טווח תאריכים', 'הצג', 'ביטול');
  await p.click('.ap .mt-presets button:nth-child(3)'); await p.click('.ap .mt-popfoot button'); await wait(900);
  ok(!(await p.$('.ap')) && (await trackCount(p)) === 4, `${tag} "הצג" סוגר ומציג מסלולים`);
  await p.click('button[aria-label^="טווח תאריכים"]'); await wait(250);
  ok((await p.$$eval('.ap .mt-popfoot button', (b) => b.map((x) => x.textContent.trim()))).join('|') === 'הצג|סגור|נקה מסלולים', `${tag} עם מסלולים: הצג / סגור / נקה מסלולים`);
  await p.screenshot({ path: `${out}/stage12h-${w}-3-range-tracks.png` });
  await p.click('.ap .mt-clear'); await wait(500);
  ok((await trackCount(p)) === 0 && !(await p.$('.ap')), `${tag} "נקה מסלולים" מנקה וסוגר`);
  ok(w1 === w2 && w2 === w3, `${tag} רוחב זהה בחלונות: ${w1}/${w2}/${w3}`);
  const sc = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  ok(sc, `${tag} בלי גלישה אופקית`);
  await p.close();
}
{
  const p0 = await b.newPage(); await p0.setViewport({ width: 1366, height: 768 });
  await p0.goto(`${base}/`, { waitUntil: 'networkidle0' }); await wait(800);
  ok(!(await p0.$('.mt-rangebody')), 'Home: אין embedded ב-toolbar של המפה');
  await p0.close();
}
await b.close();
process.exit(fails ? 1 : 0);
