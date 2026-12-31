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
const setTime = (p, i, val) => p.evaluate((i, val) => { const el = document.querySelectorAll('.ip input[type=time]')[i]; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }, i, val);
const cnt = (p) => p.evaluate(() => document.querySelector('.lists-sectitle').textContent.trim());
const openAdd = async (p) => { await click(p, 'הוספת כלים לרשימה'); await p.waitForSelector('.ip-add input'); };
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
  ok(/^למחוק את התיקייה ״/.test(await text(p, '.ui-dialog h2') ?? '') || !!(await p.$('.ui-dialog')), `${tag} Enter על מחיקת תיקייה פותח דיאלוג`);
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
  ok((await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 4 && (await cnt(p)) === 'כלים (4)', `${tag} טבלה עם 4 כלים וספירה`);
  ok(!!(await p.$('button[aria-label="הוספת כלים לרשימה"]')) && !(await p.$('button[aria-label="רשימה חדשה"]')) && !(await p.$('button[aria-label="רשימה חדשה בתיקייה"]')) && !!(await p.$('button[aria-label="טווח תאריכים להצגת מסלולים"]')) && !(await p.$('button[aria-label="שינוי שם הרשימה"]')) && !(await p.$('button[aria-label="מחיקת הרשימה"]')) && !(await p.$('[role=tablist]')), `${tag} רמה 3: בלי שינוי שם ומחיקה של הרשימה, בלי "רשימה חדשה", ובלי לשוניות`);
  const t3 = await p.evaluate(() => { const sc = document.querySelector('.lists-scroll'); const panel = document.querySelector('.lists-panel').getBoundingClientRect(); const ths = [...document.querySelectorAll('.lists-table th')]; return { sw: sc.scrollWidth, cw: sc.clientWidth, cols: ths.length, inside: ths.every((t) => { const r = t.getBoundingClientRect(); return r.left >= panel.left - 1 && r.right <= panel.right + 1; }), tw: document.querySelector('.lists-table').scrollWidth, tc: document.querySelector('.lists-table').clientWidth }; });
  ok(t3.sw <= t3.cw && t3.cols === 4 && t3.inside, `${tag} הטבלה בלי גלילה אופקית, 4 עמודות גלויות (${JSON.stringify(t3)})`);
  const order = await p.$$eval('.lists-actions button.ib', (b) => b.map((x) => x.getAttribute('aria-label')));
  ok(order.join('|') === 'הוספת כלים לרשימה|חיפוש כלי ברשימה|ייצוא CSV|העתקת מספרי IMO|טווח תאריכים להצגת מסלולים|התמקדות בכל הכלים|פתיחה במפה הראשית' && (await p.$$('.lists-actions .lists-sep')).length === 1, `${tag} שישה אייקונים בשתי קבוצות בסדר הנכון (${order.length})`);
  ok(await p.$$eval('.lists-actions button.ib', (b) => b.every((x) => { const r = x.getBoundingClientRect(); return Math.round(r.width) === 32 && Math.round(r.height) === 32; })), `${tag} כל האייקונים 32×32`);
  ok(await p.evaluate(() => { const bar = document.querySelector('.lists-actions').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); const t = document.querySelector('.lists-sectitle').getBoundingClientRect(); return bar.left >= pn.left && bar.right <= pn.right && (t.left >= bar.right || t.right <= bar.left); }), `${tag} שורת הפקודות בלי גלישה`);
  await p.focus('.lists-actions button.ib'); await p.keyboard.press('ArrowLeft');
  ok((await p.evaluate(() => document.activeElement.getAttribute('aria-label'))) === 'חיפוש כלי ברשימה' && (await p.$$eval('.lists-actions button.ib[tabindex="0"]', (b) => b.length)) === 1, `${tag} חץ מזיז פוקוס בין האייקונים (roving tabindex)`);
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
  ok(Math.abs(cw[0] - 36) < 1.5 && Math.abs(cw[1] - 20) < 1.5 && Math.abs(cw[2] - 25) < 1.5 && Math.abs(cw[3] - 19) < 1.5, `${tag} רוחבי עמודות ~36/20/25/19 (${cw.join(', ')})`);
  const h3 = await heights(p);
  ok(h3.search === h1.search && h3.count === h1.count && h3.cmd === h1.cmd, `${tag} גבהי חיפוש וספירה ברמה 3 זהים לרמה 1 (${JSON.stringify(h3)})`);
  ok(!!(await p.$('button[aria-label="הסר את NORDIC AURORA מהרשימה"]')) && (await (async () => { await p.focus('button[aria-label="הסר את NORDIC AURORA מהרשימה"]'); return p.$eval('button[aria-label="הסר את NORDIC AURORA מהרשימה"]', (b) => getComputedStyle(b.parentElement).opacity); })()) === '1' && !!(await p.$('.lists-imo')), `${tag} כפתורי הפעולות גלויים בפוקוס ו-IMO בשורה משנית`);
  await p.screenshot({ path: `${out}/stage12h-${w}-4-level3.png` });
  // חיפוש כלי ברשימה (מגירה): סינון חי, vq ב-URL, N מתוך M
  await click(p, 'חיפוש כלי ברשימה'); await wait(250);
  ok(!!(await p.$('.ip')) && /חיפוש כלי ברשימה/.test(await text(p, '.ip h4')) && (await p.$eval('.ip input', (i) => i.placeholder)) === 'שם, IMO, MMSI או הערה' && (await p.evaluate(() => document.activeElement === document.querySelector('.ip input'))), `${tag} מגירת חיפוש כלי: כותרת, placeholder, פוקוס`);
  await p.type('.ip input', 'chiq'); await wait(300);
  ok((await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 0 && /לא נמצאו כלים ברשימה/.test(await text(p, '.lists-scroll .ui-state')), `${tag} אין תוצאות: "לא נמצאו כלים ברשימה"`);
  await p.screenshot({ path: `${out}/stage12i-${w}-find-none.png` });
  await fill(p, '.ip input', 'nordic'); await wait(300);
  ok((await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 1 && (await cnt(p)) === 'כלים (1 מתוך 4)' && urlOf(p).searchParams.get('vq') === 'nordic' && /1 מתוך 4 כלים/.test(await text(p, '.ip .ip-hint')), `${tag} סינון חי (לא תלוי רישיות), "N מתוך M", vq ב-URL`);
  await fill(p, '.ip input', 'חיפה'); await wait(300);
  ok((await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 1, `${tag} הסינון מתאים גם להערה`);
  await fill(p, '.ip input', 'liberia'); await fill(p, '.ip input', 'ליבריה'); await wait(300);
  ok((await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 1, `${tag} הסינון מתאים גם לדגל`);
  await fill(p, '.ip input', 'cargo'); await wait(300);
  ok((await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 1, `${tag} הסינון מתאים גם לסוג כלי`);
  await fill(p, '.ip input', 'nordic'); await wait(300);
  await p.screenshot({ path: `${out}/stage12i-${w}-find-filtered.png` });
  const href0 = p.url();
  await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
  ok(p.url() === href0 && !!(await p.$('.ip')) && (await p.$eval('.ip input', (i) => i.value)) === 'nordic' && (await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 1, `${tag} רענון עם vq פותח את המגירה עם הערך`);
  ok((await p.$eval('button[aria-label="העתקת מספרי IMO"]', (b) => b.getAttribute('aria-describedby') && document.getElementById(b.getAttribute('aria-describedby')).textContent)) === 'העתקת מספרי IMO. מועתקים כל 4 הכלים ברשימה', `${tag} טולטיפ ההעתקה בזמן סינון`);
  await p.click('button[aria-label="העתקת מספרי IMO"]'); await wait(300);
  ok(/הועתקו 4 מספרי IMO/.test(await text(p, '.sr-only[role=status]')), `${tag} העתקה על כל הכלים גם בסינון`);
  await p.keyboard.press('Escape'); await wait(250);
  ok(!(await p.$('.ip')) && !urlOf(p).searchParams.has('vq') && (await p.$$eval('.lists-table tbody tr:not(.lists-detail)', (r) => r.length)) === 4 && (await cnt(p)) === 'כלים (4)', `${tag} סגירת המגירה מנקה את הסינון`);
  await p.type('.lists-searchrow input', 'NORDIC'); await wait(700);
  ok((await text(p, '.lists-sectitle')) === 'תוצאות (1)' && !(await p.$('.lists-actions')) && !!(await p.$('.lists-group')), `${tag} חיפוש כללי ברמה 3: "תוצאות (N)", בלי פעולות, תוצאות מקובצות`);
  await p.screenshot({ path: `${out}/stage12i-${w}-global-level3.png` });
  await fill(p, '.lists-searchrow input', 'N'); await wait(700);
  ok((await p.$eval('button[aria-label="חיפוש כלי ברשימה"]', (b) => b.getAttribute('aria-disabled'))) === 'true', `${tag} עם חיפוש כללי האייקון מושבת`);
  await fill(p, '.lists-searchrow input', ''); await wait(700);
  // מיון ב-URL
  await click(p, 'סוג כלי'); await wait(300);
  ok(urlOf(p).searchParams.get('sort') === 'type.asc', `${tag} מיון ב-URL`);

  // טווח: המגירה נשארת פתוחה אחרי "הצג" ו"נקה"
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(300);
  ok(!!(await p.$('.ip')) && (await text(p, '.ip .mt-popfoot button')) === 'הצג' && !(await p.$('.ip .mt-cal')) && !(await p.$('.lists-rangerow')), `${tag} מגירת טווח: "הצג", בלי לוח שנה פתוח, בלי שורת סטטוס`);
  ok((await p.$eval('.ip .mt-clear', (e) => e.disabled)), `${tag} "נקה" מושבת כשאין מסלולים`);
  ok((await p.$$eval('.ip .mt-presets button', (b) => b.map((x) => x.textContent.trim()))).join('|') === '24 שעות|7 ימים|30 ימים|מותאם' && (await p.$$eval('.ip .mt-presets button[aria-pressed=true]', (b) => b.length)) === 1, `${tag} צ'יפים: 24 שעות / 7 ימים / 30 ימים / מותאם, אחד נבחר`);
  ok(await p.$eval('.ip .mt-clear', (e) => { const c = getComputedStyle(e); return c.opacity === '1' && c.borderTopWidth === '0px' && c.color !== 'rgba(0, 0, 0, 0)'; }), `${tag} "נקה" מושבת: ghost, בלי opacity ובלי מסגרת`);
  ok((await p.$$eval('.ip .mt-rgrid > *', (c) => c.length)) === 6 && !!(await p.$('.ip .mt-datefield svg')) && /^\d+ (ימים|שעות) · עד 30 ימים בבחירה$/.test(await text(p, '.ip .mt-rhelp')), `${tag} שתי שורות גריד (תווית/תאריך/שעה), אייקון לוח שנה ושורת עזר`);
  ok(/^נתוני דמה$/.test(await text(p, '.ip .ip-status span:last-child')) && (await text(p, '.ip .ip-status span:first-child')) === '', `${tag} שורת מצב: ריקה בלי מסלולים, "נתוני דמה" בקצה`);
  await p.click('.ip .mt-presets button:nth-child(2)'); await wait(100);
  ok(/^7 ימים · עד 30 ימים בבחירה$/.test(await text(p, '.ip .mt-rhelp')) && (await p.$eval('.ip .mt-presets button:nth-child(2)', (b) => b.getAttribute('aria-pressed'))) === 'true', `${tag} בחירת "7 ימים" מעדכנת צ'יפ ושורת עזר`);
  await setTime(p, 0, '10:00'); await wait(100);
  ok((await p.$eval('.ip .mt-presets button:nth-child(4)', (b) => b.getAttribute('aria-pressed'))) === 'true' && (await p.$eval('.ip .mt-presets button:nth-child(2)', (b) => b.getAttribute('aria-pressed'))) === 'false', `${tag} עריכה ידנית מעבירה ל"מותאם"`);
  await p.click('.ip .mt-presets button:nth-child(3)'); await p.click('.ip .mt-presets button:nth-child(4)'); await wait(100);
  ok((await p.evaluate(() => document.activeElement?.getAttribute('data-rfield'))) === 'from' && (await p.$eval('.ip .mt-presets button:nth-child(4)', (b) => b.getAttribute('aria-pressed'))) === 'true', `${tag} "מותאם" משאיר ערכים וממקד את "מ-"`);
  await setTime(p, 0, '00:00'); await p.click('.ip .mt-datefield[data-rfield=from]'); await wait(100);
  { const days = await p.$$eval('.ip .mt-cal-day:not(:disabled)', (d) => d.length); await p.click('.ip .mt-cal-head button:first-child'); await wait(100); await p.click('.ip .mt-cal-day:not(:disabled)'); await wait(100);
    ok(/הטווח המרבי הוא 30 יום/.test(await text(p, '.ip [role=alert]')) && !(await p.$eval('.ip .mt-popfoot button', (e) => e.disabled)) && days > 0, `${tag} חריגה מ-30 יום: הודעת שגיאה (role=alert), "הצג" לא מושבת`); }
  await p.click('.ip .mt-presets button:nth-child(1)'); await wait(100);
  const rp = await p.evaluate(() => { const r = document.querySelector('.ip').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); const rows = [...document.querySelectorAll('.lists-table tbody tr:not(.lists-detail)')].filter((x) => x.getBoundingClientRect().bottom <= innerHeight).length; return { l: r.left, r: r.right, h: Math.round(r.height), ph: Math.round(pn.height), rows }; });
  ok(rp.l >= 0 && rp.h <= rp.ph * 0.45 + 1, `${tag} המגירה בתוך הפאנל ועד 45% מגובהו (${rp.h}/${rp.ph}); שורות טבלה גלויות: ${rp.rows}`);
  await p.screenshot({ path: `${out}/stage12i-${w}-range-before.png` });
  await p.click('.ip .mt-datefield[data-rfield=from]'); await wait(200);
  const calH = await p.evaluate(() => { const r = document.querySelector('.ip').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); const rows = [...document.querySelectorAll('.lists-table tbody tr:not(.lists-detail)')].filter((x) => x.getBoundingClientRect().bottom <= innerHeight).length; return { h: Math.round(r.height), ph: Math.round(pn.height), cal: !!document.querySelector('.ip .mt-cal'), rows }; });
  ok(calH.cal && calH.h <= calH.ph * 0.45 + 1, `${tag} לוח שנה נפתח בפוקוס על תאריך, המגירה ≤45% (${calH.h}/${calH.ph}); שורות גלויות: ${calH.rows}`);
  await p.screenshot({ path: `${out}/stage12i-${w}-range-calendar.png` });
  await p.keyboard.press('Escape'); await wait(200);
  ok(!(await p.$('.ip')) && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'טווח תאריכים להצגת מסלולים', `${tag} Esc סוגר ומחזיר פוקוס`);
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
  await p.click('.ip .mt-datefield[data-rfield=from]'); await wait(150);
  await p.click('.ip .mt-cal-day:not(:disabled)'); await p.click('.ip .mt-datefield[data-rfield=to]'); await p.click('.ip .mt-cal-day:not(:disabled)');
  await setTime(p, 0, '23:00'); await setTime(p, 1, '01:00'); await wait(150);
  ok(!(await p.$eval('.ip .mt-popfoot button', (e) => e.disabled)) && /לפני/.test(await text(p, '.ip [role=alert]')), `${tag} "עד" לפני "מ-": הודעת שגיאה ו"הצג" לא מושבת`);
  const u0 = p.url(); await p.click('.ip .mt-popfoot button'); await wait(300);
  ok(p.url() === u0 && (await p.evaluate(() => document.activeElement?.getAttribute('data-rfield'))) === 'to', `${tag} "הצג" עם שגיאה לא מחיל וממקד את השדה הבעייתי`);
  await p.click('.ip .mt-presets button:nth-child(1)'); await wait(100);
  await p.click('.ip .mt-popfoot button'); await wait(900);
  const u = urlOf(p);
  ok(!!(await p.$('.ip')) && /^\d+$/.test(u.searchParams.get('from') ?? '') && u.searchParams.get('sort') === 'type.asc', `${tag} אחרי "הצג" המגירה נשארת פתוחה, from/to בכתובת ושאר המצב נשמר`);
  ok((await trackCount(p)) === 4 && (await p.$$eval('.lists-table .mt-swatch', (s) => s.length)) === 4 && !(await p.$('.lists-rangerow')), `${tag} רמה 3 + "הצג": מסלול וריבוע צבע לכל כלי, בלי שורת סטטוס`);
  ok(!(await p.$eval('.ip .mt-clear', (e) => e.disabled)) && /^מוצג: מסלולים · \d\d\.\d\d – \d\d\.\d\d$/.test(await text(p, '.ip .ip-status span:first-child')), `${tag} "נקה" פעיל ושורת מצב "מוצג: מסלולים · טווח"`);
  await p.screenshot({ path: `${out}/stage12i-${w}-range-after.png` });
  await p.click('.ip .mt-presets button:nth-child(2)'); await p.click('.ip .mt-popfoot button'); await wait(900);
  ok(!!(await p.$('.ip')) && (await trackCount(p)) === 4 && /^\d+$/.test(urlOf(p).searchParams.get('to') ?? ''), `${tag} שינוי טווח ו"הצג" שוב מעדכן`);
  const zoom0 = await p.evaluate(() => window.__seaMap.getZoom());
  await p.click('.ip .mt-clear'); await wait(500);
  ok(!!(await p.$('.ip')) && (await trackCount(p)) === 0 && !urlOf(p).searchParams.has('from') && /המסלולים נוקו/.test(await text(p, '.sr-only[role=status]')) && (await p.$eval('.ip .mt-clear', (e) => e.disabled)) && Math.abs((await p.evaluate(() => window.__seaMap.getZoom())) - zoom0) < 0.01, `${tag} "נקה": מסלולים ו-from/to נעלמים, המגירה פתוחה, זום נשמר, והכפתור מושבת`);
  await p.screenshot({ path: `${out}/stage12i-${w}-range-cleared.png` });
  await p.click('.ip .mt-popfoot button'); await wait(900);
  await p.click('button[aria-label^="טווח תאריכים"]'); await wait(300);
  ok(!(await p.$('.ip')) && !!(await p.$('button.dot[aria-label^="טווח תאריכים: "]')) && /מסלולים מוצגים/.test(await p.$eval('button.dot[aria-label^="טווח תאריכים"]', (b) => b.getAttribute('aria-label'))), `${tag} מגירה סגורה עם מסלולים: נקודת מצב וטולטיפ`);
  await p.screenshot({ path: `${out}/stage12i-${w}-range-dot.png` });
  await p.click('button[aria-label^="טווח תאריכים"]'); await wait(300);
  ok(!!(await p.$('.ip .mt-popfoot')), `${tag} פתיחה מחדש משחזרת את הערכים`);
  await p.keyboard.press('Escape'); await wait(200);
  await p.screenshot({ path: `${out}/stage12h-${w}-6-level3-tracks.png` });
  // רענון משחזר
  const href = p.url();
  await p.reload({ waitUntil: 'networkidle0' }); await p.waitForFunction(() => window.__seaMap?.isStyleLoaded?.(), { timeout: 20000 }).catch(() => {}); await wait(900);
  ok(p.url() === href && (await trackCount(p)) === 4, `${tag} רענון משחזר רמה, מיון ומסלולים`);
  // הוספה / כפילות / הסרה
  await openAdd(p);
  ok(/הוספת כלים/.test(await text(p, '.ip h4')) && (await text(p, '.ip .ip-sub')) === 'רשימת מעקב א' && !!(await p.$('.ip .ip-head button[aria-label="סגירה"]')) && (await p.$eval('.ip-add input[type=search]', (i) => i.placeholder)) === 'שם כלי, IMO או MMSI' && (await p.$$eval('.ip-field .ui-label', (l) => l.map((x) => x.textContent.trim()))).join() === 'כלי,סיבה' && (await p.$eval('.ip', (e) => e.getAttribute('aria-modal'))) === null, `${tag} מגירת הוספה: כותרת, שם רשימה, סגירה, שדות "כלי" ו"סיבה", בלי aria-modal`);
  ok((await p.$eval('button[aria-label="הוספת כלים לרשימה"]', (b) => b.getAttribute('aria-expanded'))) === 'true' && (await p.evaluate(() => document.activeElement === document.querySelector('.ip input'))), `${tag} המפעיל aria-expanded ופוקוס לשדה הכלי`);
  const below = await p.evaluate(() => document.querySelector('.ip').getBoundingClientRect().top >= document.querySelector('.lists-sechead').getBoundingClientRect().bottom - 1);
  ok(below, `${tag} המגירה נפתחת מתחת לכותרת המקטע`);
  const pr = await p.evaluate(() => { const r = document.querySelector('.ip').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); return { l: r.left, r: r.right, pl: pn.left, pr: pn.right, w: Math.round(r.width) }; });
  ok(pr.l >= pr.pl && pr.r <= pr.pr, `${tag} המגירה בתוך הפאנל (רוחב ${pr.w})`);
  globalThis.apWidth = { ...(globalThis.apWidth ?? {}), [`${w}-add`]: pr.w };
  await p.click('.ip-actions button'); await wait(150);
  ok(/בחר כלי/.test(await text(p, '.ip [role=alert]')) && !!(await p.$('.ip')) && !(await p.$eval('.ip-actions button', (b) => b.disabled)), `${tag} "הוספה" בלי כלי: שגיאה "בחר כלי", הכפתור לא מושבת והמגירה פתוחה`);
  await p.type('.ip input[type=search]', 'GULF'); await wait(300);
  await p.click('.ip .ip-pick'); await wait(200);
  ok(!!(await p.$('.ip .ip-picked')) && /GULF/.test(await text(p, '.ip .ip-picked')) && !(await p.$('.ip .ip-results')) && !(await p.$('.ip [role=alert]')), `${tag} בחירת תוצאה ממלאת את השדה (שם + IMO) ומסתירה תוצאות`);
  await p.type('.ip input[placeholder="סיבה (לא חובה)"]', 'סיבת בדיקה'); await p.keyboard.press('Enter'); await wait(600);
  ok((await cnt(p)) === 'כלים (5)' && (await trackCount(p)) === 5 && !!(await p.$('.ip')) && !(await p.$('.ip .ip-picked')) && (await p.$eval('.ip input[type=search]', (i) => i.value)) === '' && (await p.$eval('.ip input[placeholder="סיבה (לא חובה)"]', (i) => i.value)) === '' && /נוסף לרשימה/.test(await text(p, '.ip [role=status]')), `${tag} Enter בסיבה מוסיף: השדות מתרוקנים, המגירה פתוחה, ספירה ומסלולים מתעדכנים, הכרזה`);
  ok(await p.evaluate(() => document.activeElement === document.querySelector('.ip input[type=search]')), `${tag} אחרי הוספה הפוקוס חוזר לשדה הכלי`);
  await p.type('.ip input[type=search]', 'GULF PIONEER'); await wait(300);
  ok(/כבר ברשימה/.test(await text(p, '.ip .ip-results')) && !(await p.$('.ip .ip-pick')), `${tag} כלי שנוסף עכשיו: "כבר ברשימה" ולא ניתן לבחירה`);
  await fill(p, '.ip input[type=search]', 'NORDIC'); await wait(300);
  ok(/כבר ברשימה/.test(await text(p, '.ip .ip-results')) && !(await p.$('.ip .ip-pick')), `${tag} כלי שהיה ברשימה: "כבר ברשימה" ולא ניתן לבחירה`);
  await p.screenshot({ path: `${out}/stage12j-${w}-add-drawer.png` });
  await p.keyboard.press('Escape'); await wait(200);
  ok(!(await p.$('.ip')) && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'הוספת כלים לרשימה', `${tag} Esc סוגר ומחזיר פוקוס ל-+`);
  await openAdd(p); await p.click('.ip .ip-head button[aria-label="סגירה"]'); await wait(200);
  ok(!(await p.$('.ip')) && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'הוספת כלים לרשימה', `${tag} X סוגר ומחזיר פוקוס`);
  await openAdd(p); await click(p, 'הוספת כלים לרשימה'); await wait(200);
  ok(!(await p.$('.ip')), `${tag} לחיצה חוזרת על המפעיל סוגרת`);
  await openAdd(p); await p.click('button[aria-label^="טווח תאריכים"]'); await wait(300);
  ok((await p.$$('.ip')).length === 1 && /טווח תאריכים/.test(await text(p, '.ip h4')), `${tag} רק חלון אחד פתוח בכל רגע`);
  const rw = await p.$eval('.ip', (e) => Math.round(e.getBoundingClientRect().width));
  ok(rw === globalThis.apWidth[`${w}-add`], `${tag} אותו רוחב בחלון הטווח (${rw})`);
  await p.keyboard.press('Escape'); await wait(200);
  { const rms = await p.$$('.lists-rm'); await rms[rms.length - 1].click(); await wait(200); ok(/^להסיר את הכלי ״[^״]+״\?$/.test(await text(p, '.ui-confirm h2')) && /הכלי יוסר מהרשימה ״.+״ ויישאר במערכת/.test(await text(p, '.ui-confirm')) && /הסיבה שהוזנה לו ברשימה הזו תימחק/.test(await text(p, '.ui-confirm')) && !/אי אפשר לשחזר/.test(await text(p, '.ui-confirm')) && (await p.$$eval('.ui-confirm footer button', (b) => b.map((x) => x.textContent.trim()))).join('/') === 'הסרה/ביטול', `${tag} ConfirmDialog הסרת כלי: ניסוח, בלי "אי אפשר לשחזר", הסרה/ביטול`); await p.click('.ui-confirm .ui-btn.danger'); await wait(100); ok(await p.evaluate(() => document.activeElement?.classList.contains('lists-sectitle')), `${tag} אחרי הסרה הפוקוס בכותרת המקטע`); } await wait(600);
  ok((await text(p, '.lists-removed')) === 'הכלי הוסר מהרשימה' && (await trackCount(p)) === 4, `${tag} הסרה: הודעת status ומסלולים מתעדכנים`);
  // × מנקה
  await p.click('button[aria-label^="טווח תאריכים"]'); await wait(300); await p.click('.ip .mt-clear'); await wait(500);
  ok((await trackCount(p)) === 0 && !urlOf(p).searchParams.has('from'), `${tag} "נקה" מנקה מסלולים`);
  await p.click('.ip .mt-presets button:nth-child(1)'); await p.click('.ip .mt-popfoot button'); await wait(900);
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

// ===== פעולות על תיקיות ורשימות (מגירה מוטמעת + שינוי שם בשורה) =====
let p = await open(1366, 768, '/lists');
await click(p, 'תיקייה חדשה'); await wait(250);
ok(!!(await p.$('.ip')) && (await p.$eval('.ip', (e) => e.getAttribute('role'))) === 'group' && !(await p.$('.ui-dialog')) && (await p.$eval('.lists-sechead button[aria-expanded="true"]', (b) => b.getAttribute('aria-controls'))) === 'lists-drawer', 'תיקייה חדשה: מגירה (role=group), בלי מודאל, המפעיל aria-expanded/aria-controls');
ok(await p.evaluate(() => { const d = document.querySelector('.ip').getBoundingClientRect(); const sc = document.querySelector('.lists-scroll').getBoundingClientRect(); const h = document.querySelector('.lists-sechead').getBoundingClientRect(); return d.top >= h.bottom - 1 && sc.top >= d.bottom - 1; }), 'המגירה בתוך הזרימה: מתחת לכותרת והתוכן יורד מתחתיה');
await p.type('.ip input', 'מעקב שוטף'); await wait(100);
ok(/כבר קיימת/.test(await text(p, '.ip [role=alert]')), 'שם תיקייה כפול נחסם');
await p.keyboard.press('Enter'); await wait(150);
ok(!!(await p.$('.ip')), 'שגיאת ולידציה לא סוגרת את המגירה');
await fill(p, '.ip input', 'x'.repeat(41)); await wait(100);
ok(/ארוך/.test(await text(p, '.ip [role=alert]')), 'שם תיקייה ארוך מ-40 נחסם');
await p.screenshot({ path: `${out}/stage12i-1366-folder-new-error.png` });
await click(p, 'תיקייה חדשה'); await wait(200);
ok(!(await p.$('.ip')), 'לחיצה חוזרת על המפעיל סוגרת');
await click(p, 'תיקייה חדשה'); await wait(200);
ok((await p.$eval('.ip input', (i) => i.value)) === 'x'.repeat(41), 'פתיחה מחדש באותה רמה משחזרת את הערך שהוקלד');
await fill(p, '.ip input', '  תיקייה חדשה  '); await p.keyboard.press('Enter'); await wait(600);
ok((await crumbs(p)).join('›') === 'כל התיקיות›תיקייה חדשה' && /התיקייה נוצרה/.test(await text(p, '.sr-only[role=status]')) && !(await p.$('.ip')), 'יצירת תיקייה: נסגרת, נפתחת התיקייה החדשה (בלי רווחים בקצוות) ומוכרזת');
await click(p, 'כל התיקיות'); await wait(600);
await click(p, 'שינוי שם תיקייה תיקייה חדשה'); await wait(250);
ok(!(await p.$('.ip')) && !(await p.$('.ui-dialog')) && (await p.evaluate(() => document.activeElement?.classList.contains('lists-edit-input') && document.activeElement.selectionStart === 0 && document.activeElement.selectionEnd === document.activeElement.value.length)), 'שינוי שם בתוך השורה: שדה עם הערך מסומן, בלי מגירה ובלי מודאל');
await p.screenshot({ path: `${out}/stage12i-1366-rename-inline.png` });
await p.keyboard.type('ארכיון'); await p.keyboard.press('Enter'); await wait(200);
ok(/כבר קיימת/.test(await text(p, '.lists-edit-err')) && !!(await p.$('.lists-edit-input')), 'שינוי שם: שגיאה מתחת לשדה, נשאר בעריכה');
await p.keyboard.press('Escape'); await wait(250);
ok(!(await p.$('.lists-edit-input')) && (await p.evaluate(() => document.activeElement?.getAttribute('data-rename'))) !== null && JSON.stringify(await rowNames(p)).includes('תיקייה חדשה'), 'Esc מבטל והפוקוס חוזר לעיפרון');
await click(p, 'שינוי שם תיקייה תיקייה חדשה'); await wait(250);
await p.keyboard.type('תיקייה ב'); await p.keyboard.press('Enter'); await wait(500);
ok(JSON.stringify(await rowNames(p)).includes('תיקייה ב') && /שונה/.test(await text(p, '.sr-only[role=status]')), 'שינוי שם תיקייה בשורה (Enter שומר)');
await click(p, 'מחיקת תיקייה תיקייה ב'); await wait(500);
ok(!(await p.$('.ui-dialog')) && !JSON.stringify(await rowNames(p)).includes('תיקייה ב') && /נמחקה/.test(await text(p, '.sr-only[role=status]')), 'מחיקת תיקייה ריקה: בלי אישור, והמחיקה מוכרזת');
await click(p, 'מחיקת תיקייה מעקב שוטף'); await wait(300);
{
  const dl = () => p.evaluate(() => { const d = document.querySelector('.ui-confirm'); if (!d) return null; const bs = [...d.querySelectorAll('footer button')]; const r = (x) => x.getBoundingClientRect(); const dg = d.querySelector('.ui-btn.danger'); const cs = getComputedStyle(dg); return { h: d.querySelector('h2').textContent.trim(), paras: d.querySelectorAll('.ui-confirm-text').length, br: d.querySelectorAll('.ui-confirm-text br').length, text: d.querySelector('.ui-confirm-text')?.textContent.trim(), color: getComputedStyle(d.querySelector('.ui-confirm-text')).color === getComputedStyle(d.querySelector('h2')).color, border: getComputedStyle(d.querySelector('footer')).borderTopWidth, foot: bs.map((x) => x.textContent.trim()), order: r(bs[0]).left > r(bs[1]).left, focus: document.activeElement?.textContent.trim(), w: Math.round(r(d).width), bg: cs.backgroundColor, bdi: !!d.querySelector('h2 bdi'), lis: d.querySelectorAll('li').length, svg: d.querySelectorAll('h2 svg, .ui-confirm-text svg').length }; });
  const f = await dl();
  ok(f.h === 'למחוק את התיקייה ״מעקב שוטף״?' && f.bdi && f.paras === 1 && f.text === 'התיקייה ו-2 הרשימות שבה יימחקו. הכלים עצמם לא יימחקו.אי אפשר לשחזר את המחיקה.' && f.br === 1 && f.color && f.lis === 0 && f.svg === 0, 'ConfirmDialog תיקייה: כותרת עם bdi, פסקה אחת ברצף בצבע ראשי, בלי תבליטים ואייקון');
  ok(f.border === '0px', 'Dialog: אין קו הפרדה מעל ה-footer');
  ok(f.foot.join('/') === 'מחיקה/ביטול' && f.order && f.w <= 440 && f.bg !== 'rgba(0, 0, 0, 0)', 'ConfirmDialog: "מחיקה" בצד ההתחלה (ימין) לפני "ביטול", כפתור danger, רוחב עד 440');
  ok(f.focus === 'ביטול', 'ConfirmDialog: פוקוס התחלתי על "ביטול"');
  await p.keyboard.press('Enter'); await wait(300);
  ok(!(await p.$('.ui-confirm')) && JSON.stringify(await rowNames(p)).includes('מעקב שוטף'), 'ConfirmDialog: Enter על "ביטול" מבטל ולא מוחק');
  await click(p, 'מחיקת תיקייה מעקב שוטף'); await wait(300);
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  ok(await p.evaluate(() => document.querySelector('.ui-confirm').contains(document.activeElement)), 'ConfirmDialog: Tab לכוד בדיאלוג');
  await p.keyboard.press('Escape'); await wait(250);
  ok(!(await p.$('.ui-confirm')) && JSON.stringify(await rowNames(p)).includes('מעקב שוטף'), 'ConfirmDialog: Esc מבטל');
  await click(p, 'מחיקת תיקייה מעקב שוטף'); await wait(300);
  await p.mouse.click(5, 5); await wait(250);
  ok(!(await p.$('.ui-confirm')), 'ConfirmDialog: לחיצה על הרקע מבטלת');
  await click(p, 'מחיקת תיקייה מעקב שוטף'); await wait(300);
  ok(!(await p.$('.ui-confirm header button')) && await p.evaluate(() => { const h = document.querySelector('.ui-confirm header').getBoundingClientRect(); const t = document.querySelector('.ui-confirm h2').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('.ui-confirm header')); return t.width >= h.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 1; }), 'ConfirmDialog: אין X והכותרת תופסת את כל רוחב הכותרת');
  await p.keyboard.press('Escape'); await wait(250);
  ok(!(await p.$('.ui-confirm')) && JSON.stringify(await rowNames(p)).includes('מעקב שוטף'), 'ConfirmDialog: Esc מבטל (ללא X)');
  await click(p, 'מחיקת תיקייה מעקב שוטף'); await wait(300);
}
await click(p, 'ביטול'); await wait(300);
ok(JSON.stringify(await rowNames(p)).includes('מעקב שוטף'), 'ביטול משאיר את התיקייה');
await click(p, 'תיקייה חקירות'); await wait(600);
await click(p, 'רשימה חדשה'); await wait(250);
await fill(p, '.ip input', 'רשימת מעקב א'); await p.keyboard.press('Enter'); await wait(700);
ok((await crumbs(p)).join('›') === 'כל התיקיות›חקירות›רשימת מעקב א' && (await text(p, '.lists-scroll .ui-state strong')) === 'הרשימה ריקה', 'אותו שם רשימה בתיקייה אחרת מותר, והרשימה החדשה נפתחת');
await click(p, 'חקירות'); await wait(600);
await click(p, 'רשימה חדשה'); await wait(250);
await fill(p, '.ip input', 'רשימת מעקב א'); await wait(150);
ok(/כבר קיימת/.test(await text(p, '.ip [role=alert]')), 'שם רשימה כפול בתוך התיקייה נחסם');
await p.keyboard.press('Escape'); await wait(200);
ok(!(await p.$('.ip')) && (await p.evaluate(() => document.activeElement?.textContent.trim())) === 'רשימה חדשה', 'Esc סוגר והפוקוס חוזר למפעיל');
await click(p, 'שינוי שם רשימה רשימת מעקב א'); await wait(250);
await p.keyboard.type('רשימה ב'); await p.keyboard.press('Enter'); await wait(400);
ok(JSON.stringify(await rowNames(p)).includes('רשימה ב'), 'שינוי שם רשימה בשורה');
await click(p, 'מחיקת רשימה רשימה ב'); await wait(300);
ok(/^למחוק את הרשימה ״רשימה ב״\?$/.test(await text(p, '.ui-dialog h2')) && /הרשימה והסיבות שהוזנו לכלים בה יימחקו/.test(await text(p, '.ui-dialog')) && /הכלים עצמם לא יימחקו/.test(await text(p, '.ui-dialog')), 'דיאלוג מחיקת רשימה: ניסוח ושורות תוצאה');
await p.click('.ui-confirm .ui-btn.danger'); await wait(700);
ok((await crumbs(p)).join('›') === 'כל התיקיות›חקירות' && /נמחקה/.test(await text(p, '.sr-only[role=status]')), 'מחיקת רשימה מהשורה: נשארים ברמה 2, מוכרז');
await p.close();

// ===== 12יג: כלי בכמה רשימות בתוצאות החיפוש הכללי =====
p = await open(1366, 768, '/lists?folder=f1&list=l2');
{
  const go = async (u) => { await p.evaluate((x) => { history.pushState({}, '', x); dispatchEvent(new PopStateEvent('popstate')); }, u); await wait(700); };
  const addNordic = async () => { await openAdd(p); await p.type('.ip input[type=search]', 'NORDIC'); await wait(300); await p.click('.ip .ip-pick'); await p.click('.ip-actions button'); await wait(500); await p.keyboard.press('Escape'); await wait(200); };
  const rowsOf = () => p.$$eval('.lists-vg-row', (r) => r.map((x) => x.getAttribute('aria-label')));
  await addNordic();
  await go('/lists?folder=f2&list=l3'); await addNordic();
  await go('/lists?q=NORDIC');
  ok((await p.$$('.lists-vg')).length === 1 && (await text(p, '.lists-group')) === 'כלים · 1', '12יג: כלי בשלוש רשימות: קבוצה אחת, הספירה סופרת כלים');
  ok(await p.$eval('.lists-vg', (g) => g.getAttribute('role') === 'group' && /NORDIC AURORA/.test(g.getAttribute('aria-label')) && !g.querySelector('.lists-vg-head button:not(.ib)') && g.querySelector('.lists-vg-head').tagName === 'DIV') && (await p.$$('.lists-vg-row')).length === 3, '12יג: כותרת הכלי לא לחיצה (role=group, aria-label) ושלוש שורות רשימה');
  ok((await rowsOf()).join('|') === 'חקירות › חקירת מפגשי ים|מעקב שוטף › רשימת מעקב א|מעקב שוטף › רשימת מעקב ב', '12יג: סדר לפי תיקייה ואז רשימה');
  ok((await p.$$eval('.lists-vg-reason', (r) => r.map((x) => x.textContent.trim() + '#' + x.title))).join('|').includes('לא צוינה סיבה#לא צוינה סיבה') && /לבדוק עצירה ממושכת/.test(await text(p, '.lists-vg-row[aria-label$="רשימת מעקב א"] .lists-vg-reason')) && /נוסף ע״י/.test(await text(p, '.lists-vg-row .lists-vg-by')), '12יג: סיבה (עם title) או "לא צוינה סיבה", ו"נוסף ע״י"');
  await p.click('.lists-vg-row[aria-label$="רשימת מעקב ב"]'); await wait(800);
  ok(urlOf(p).searchParams.get('list') === 'l2' && urlOf(p).searchParams.get('sel') === 'v1', '12יג: לחיצה על שורת רשימה פותחת את אותה רשימה (לא הראשונה)');
  await go('/lists?q=NORDIC'); await p.click('.lists-vg-row'); await wait(800);
  ok(urlOf(p).searchParams.get('list') === 'l3', '12יג: השורה הראשונה פותחת את חקירת מפגשי ים');
  await go('/lists?folder=f1&list=l2&q=NORDIC');
  ok((await rowsOf())[0] === 'מעקב שוטף › רשימת מעקב ב', '12יג: הרשימה הנוכחית ראשונה');
  await p.click('button[aria-label="פתיחת דף הכלי"]'); await wait(700);
  ok(new URL(p.url()).pathname === '/vessels/v1', '12יג: האייקון פותח את דף הכלי');
  await go('/lists?folder=f1');
  for (const n of ['ל1', 'ל2', 'ל3']) { await click(p, 'רשימה חדשה'); await wait(250); await fill(p, '.ip input', n); await p.keyboard.press('Enter'); await wait(700); await addNordic(); await go('/lists?folder=f1'); }
  await go('/lists?q=NORDIC');
  ok((await p.$$('.lists-vg-row')).length === 5 && /^ועוד רשימה אחת$/.test(await text(p, '.lists-vg-more')), '12יג: עד 5 שורות וכפתור "ועוד רשימה אחת"');
  await p.click('.lists-vg-more'); await wait(200);
  ok((await p.$$('.lists-vg-row')).length === 6 && !(await p.$('.lists-vg-more')), '12יג: "ועוד" מרחיב במקום');
}
await p.close();

// ===== יותר מ-10 כלים =====
p = await open(1366, 768, '/lists?folder=f2&list=l3');
await openAdd(p);
for (let i = 13; i < 26; i++) {
  await fill(p, '.ip input', `9${300000 + i * 4231}`.slice(0, 7)); await wait(250);
  if (await p.$('.ip .ip-pick')) { await p.click('.ip .ip-pick'); await p.click('.ip-actions button'); await wait(80); }
}
await p.keyboard.press('Escape');
const n = parseInt((await cnt(p)).replace(/\D/g, ''), 10);
ok(n >= 12, `רשימה גדולה: ${n} כלים`);
await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(200);
await p.click('.ip .mt-presets button:nth-child(2)'); await p.click('.ip .mt-popfoot button'); await wait(1200);
ok((await trackCount(p)) === 10 && /10 הכלים הראשונים/.test(await text(p, '.ip-foot:nth-of-type(2)') ?? '') || /10 הכלים הראשונים/.test(await text(p, '.ip')), `${n} כלים: מסלולים ל-10 הראשונים והערה`);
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
ok(!(await p.$('.ui-dialog header button')) && (await p.$$eval('.ui-dialog footer button', (b) => b.map((x) => x.textContent.trim()).join('/'))) === 'הוספה/ביטול', 'AddToListDialog: אין X, footer הוספה/ביטול');
await p.mouse.click(5, 5); await wait(250);
ok(!!(await p.$('.ui-dialog')), 'Dialog dirty: לחיצה על הרקע לא סוגרת כשיש בחירה');
await p.evaluate(() => document.querySelector('.ui-dialog input[type=radio]:checked').focus()); await p.keyboard.press('Enter'); await wait(300);
ok(/נוסף לרשימה/.test(await text(p, '.ui-dialog [role=status]')), `AddToListDialog מוסיף (${chosen})`);
await p.evaluate(() => { history.pushState({}, '', '/lists?folder=f2'); dispatchEvent(new PopStateEvent('popstate')); });
await wait(600);
const metas2 = await p.$$eval('.lists-row-meta', (m) => m.map((x) => x.textContent.trim()));
ok(metas2.some((m) => m === '1 כלי'), `הדף מציג את ההוספה (${chosen}: ${metas2.join(' | ')})`);
await p.close();

// ידוע ולא קשור: ב-ui/Entity.jsx ה-ResizeObserver של דף הכלי רץ פעם אחת אחרי היציאה מהדף (head.current כבר null)
const real = errors.filter((e) => !/reading 'offsetHeight'/.test(e));
ok(real.length === 0, `בלי שגיאות קונסולה ${[...new Set(real)].slice(0, 5).join(' ; ')}`);
// ===== 12ט: מגירה מוטמעת אחידה (אנטומיה, תוויות), הערות בטבלה, כותרת ב-400px, רגרסיית Home =====
for (const [w, h] of [[1366, 768], [1920, 1080]]) {
  const tag = `[${w}]`;
  const anat = async (title, primary) => {
    const info = await p.evaluate(() => { const e = document.querySelector('.ip'); if (!e) return null; const hd = document.querySelector('.lists-sechead').getBoundingClientRect(); const r = e.getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); return { h4: e.querySelector('h4')?.textContent, labels: [...e.querySelectorAll('.ip-actions button, .mt-popfoot button')].map((x) => x.textContent.trim()), modal: e.getAttribute('aria-modal'), role: e.getAttribute('role'), lab: !!e.getAttribute('aria-labelledby'), w: Math.round(r.width), pw: Math.round(pn.width), under: r.top >= hd.bottom - 1, focusIn: !!document.activeElement?.closest('.ip-body'), x: !!e.querySelector('.ip-head button[aria-label="סגירה"]'), tableBelow: document.querySelector('.lists-scroll').getBoundingClientRect().top >= r.bottom - 1, hRatio: r.height / pn.height }; });
    ok(info && info.h4 === title && (primary === null || info.labels[0] === primary) && info.modal === null && info.role === 'group' && info.lab && info.under && info.focusIn && info.x && info.tableBelow && info.hRatio <= 0.451, `${tag} אנטומיה: ${title} (${info?.labels?.join('/')}), נדחפת תוכן, ≤45% (${info?.hRatio?.toFixed(2)})`);
    return info?.w;
  };
  p = await open(w, h, '/lists');
  await click(p, 'תיקייה חדשה'); await wait(250);
  const w1 = await anat('תיקייה חדשה', 'יצירה');
  ok((await p.$$eval('.ip-actions button', (b) => b.map((x) => x.textContent.trim()))).join('/') === 'יצירה/ביטול', `${tag} תוויות: יצירה/ביטול`);
  await p.type('.ip input', 'מעקב שוטף'); await p.keyboard.press('Enter'); await wait(200);
  await p.screenshot({ path: `${out}/stage12i-${w}-folder-new-error.png` });
  await p.keyboard.press('Escape'); await wait(200);
  ok(!(await p.$('.ip')) && (await p.evaluate(() => document.activeElement?.textContent.trim())) === 'תיקייה חדשה', `${tag} Esc סוגר והפוקוס חוזר`);
  await click(p, 'שינוי שם תיקייה ארכיון'); await wait(250);
  await p.screenshot({ path: `${out}/stage12i-${w}-rename-inline.png` });
  await p.keyboard.press('Escape'); await wait(150);
  await click(p, 'תיקייה מעקב שוטף'); await wait(500);
  await click(p, 'רשימה חדשה'); await wait(250);
  const w2 = await anat('רשימה חדשה', 'יצירה');
  await p.click('.ip-head button[aria-label="סגירה"]'); await wait(150);
  ok(!(await p.$('.ip')), `${tag} X סוגר`);
  await p.close();

  p = await open(w, h, '/lists?folder=f1&list=l1');
  await click(p, 'הוספת כלים לרשימה'); await wait(250);
  const w3 = await anat('הוספת כלים', 'הוספה');
  ok((await p.$$eval('.ip-actions button', (b) => b.map((x) => x.textContent.trim()))).join() === 'הוספה', `${tag} הוספת כלים: כפתור ראשי "הוספה" בלבד`);
  await p.keyboard.press('Escape'); await wait(150);
  await click(p, 'טווח תאריכים להצגת מסלולים'); await wait(250);
  const w4 = await anat('טווח תאריכים', 'הצג');
  ok((await p.$$eval('.ip .mt-popfoot button', (b) => b.map((x) => x.textContent.trim()))).join('/') === 'הצג/נקה', `${tag} טווח: הצג / נקה`);
  ok(w1 === w2 && w2 === w3 && w3 === w4, `${tag} רוחב זהה בכל המגירות: ${w1}/${w2}/${w3}/${w4}`);
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.lists-scroll').scrollWidth <= document.querySelector('.lists-scroll').clientWidth), `${tag} בלי גלישה אופקית`);
  await p.keyboard.press('Escape'); await wait(150);
  // פירוט שורה: סיבה, נוסף על ידי, תאריך
  const cv = 'button[aria-label^="פירוט PACIFIC LOTUS"]';
  ok(!(await p.$('.lists-noterow')) && !(await p.$('button[aria-label^="הוספת הערה"]')) && (await p.$eval(cv, (b) => getComputedStyle(b).opacity)) === '1' && (await p.$eval(cv, (b) => b.getAttribute('aria-expanded'))) === 'false', `${tag} אין שורת הערה; חץ הפירוט תמיד גלוי וסגור`);
  const vis = await p.$$eval('.lists-chev', (bs) => bs.map((b) => { const r = b.getBoundingClientRect(); const td = b.closest('td').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && r.left >= td.left - 0.5 && r.right <= td.right + 0.5 && r.left >= pn.left && r.right <= pn.right && !!el && b.contains(el); }));
  ok(vis.length === 4 && vis.every(Boolean), `${tag} חץ הפירוט גלוי באמת בכל שורה: בתוך התא והפאנל, ונקלט בלחיצה (${vis.join()})`);
  await p.focus('.lists-rm');
  ok(await p.$eval('.lists-rm', (b) => { const r = b.getBoundingClientRect(); const td = b.closest('td').getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.left >= td.left - 0.5 && r.right <= td.right + 0.5 && b.contains(el) && getComputedStyle(b).opacity === '1'; }), `${tag} כפתור ההסרה בפוקוס גלוי ובתוך התא`);
  await p.click(cv); await p.click('button[aria-label^="פירוט NORDIC AURORA"]'); await wait(200);
  ok((await p.$$('.lists-detail')).length === 2 && (await p.$eval(cv, (b) => b.getAttribute('aria-expanded'))) === 'true' && !urlOf(p).search.includes('open'), `${tag} פירוט נפתח בכמה שורות במקביל, ולא ב-URL`);
  const dt = await p.$$eval('.lists-detail', (d) => d.map((x) => [...x.querySelectorAll('dt')].map((t) => t.textContent.trim()).join('|') + '#' + x.querySelector('dd .lists-reason')?.textContent.trim()));
  ok(dt.some((x) => x.startsWith('סיבה:|נוסף על ידי:|נוסף בתאריך:#לא צוינה סיבה')) && dt.some((x) => /חיפה/.test(x)), `${tag} פירוט: סיבה (או "לא צוינה סיבה"), נוסף על ידי, נוסף בתאריך`);
  ok(await p.$$eval('.lists-detail dd', (d) => d.some((x) => x.textContent.includes('משתמש דמה'))), `${tag} "נוסף על ידי": משתמש דמה לכלי שנזרע`);
  await p.screenshot({ path: `${out}/stage12j-${w}-detail.png` });
  const at0 = await p.$$eval('.lists-detail', (d) => d.map((x) => x.querySelectorAll('dd')[2].textContent.trim()));
  await p.click('button[aria-label^="עריכת הסיבה ל-PACIFIC LOTUS"]'); await wait(150);
  ok(!!(await p.$('.lists-note-edit input')) && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'סיבה', `${tag} עריכת סיבה בשורה`);
  await p.keyboard.type('x'); await p.keyboard.press('Escape'); await wait(150);
  ok(!(await p.$('.lists-note-edit')), `${tag} Esc מבטל`);
  await p.click('button[aria-label^="עריכת הסיבה ל-PACIFIC LOTUS"]'); await wait(100);
  await fill(p, '.lists-note-edit input', 'y'.repeat(170)); await wait(100);
  ok(/170\/200/.test(await text(p, '.lists-note-count')), `${tag} מונה מ-160`);
  await p.keyboard.press('Enter'); await wait(300);
  const at1 = await p.$$eval('.lists-detail', (d) => d.map((x) => x.querySelectorAll('dd')[2].textContent.trim()));
  ok(/הסיבה נשמרה/.test(await text(p, '.sr-only[role=status]')) && at1.join() === at0.join() && (await p.$$eval('.lists-detail dd', (d) => d.filter((x) => x.textContent.includes('משתמש דמה')).length)) === 2, `${tag} שמירת סיבה מוכרזת; "נוסף על ידי" והתאריך לא השתנו`);
  await p.click('button[aria-label^="עריכת הסיבה ל-PACIFIC LOTUS"]'); await wait(100);
  await fill(p, '.lists-note-edit input', ''); await p.keyboard.press('Enter'); await wait(300);
  ok(await p.$$eval('.lists-detail', (d) => d.filter((x) => x.textContent.includes('לא צוינה סיבה')).length === 1), `${tag} ריק מוחק את הסיבה`);
  await p.click(cv); await wait(100);
  ok((await p.$$('.lists-detail')).length === 1, `${tag} סגירת פירוט`);
  // הוספה בלי סיבה
  await openAdd(p); await p.type('.ip input[type=search]', 'GULF MERIDIAN'); await wait(300);
  await p.click('.ip .ip-pick'); await p.click('.ip-actions button'); await wait(500);
  ok((await cnt(p)) === 'כלים (5)', `${tag} הוספה בלי סיבה מצליחה`);
  await p.keyboard.press('Escape'); await wait(150);
  await p.click('button[aria-label^="פירוט GULF MERIDIAN"]'); await wait(150);
  ok((await p.$$eval('.lists-detail .lists-reason.none', (r) => r.length)) >= 1, `${tag} פירוט לכלי בלי סיבה`);
  { const rms = await p.$$('.lists-rm'); await rms[rms.length - 1].click(); await wait(200); await p.click('.ui-confirm .ui-btn.danger'); } await wait(400);
  await p.screenshot({ path: `${out}/stage12j-${w}-table.png` });
  const ov = await p.evaluate(() => { const tb = document.querySelector('.lists-table'); const sc = document.querySelector('.lists-scroll'); const nm = [...document.querySelectorAll('.lists-name .cell-link')].every((a) => a.scrollWidth <= a.clientWidth + 1); return { ok: sc.scrollWidth <= sc.clientWidth && nm }; });
  ok(ov.ok, `${tag} בלי גלישה ושם הכלי לא נחתך`);
  await p.close();
  // 40 תווים בשם כלי בתוצאת הוספה לא נחתך
  p = await open(w, h, '/lists?folder=f1&list=l1');
  await click(p, 'הוספת כלים לרשימה'); await wait(200);
  await p.type('.ip input', 'GULF'); await wait(300);
  ok(await p.$$eval('.ip-vessel strong', (s) => s.every((e) => e.scrollWidth <= e.clientWidth + 1)), `${tag} שם כלי בתוצאה לא נחתך`);
  await p.close();
}
{
  // כותרת עם שבעה אייקונים ב-400px
  const p4 = await open(1366, 768, '/lists?folder=f1&list=l1');
  const fit = await p4.evaluate(() => { const bar = document.querySelector('.lists-actions').getBoundingClientRect(); const pn = document.querySelector('.lists-panel').getBoundingClientRect(); const t = document.querySelector('.lists-sectitle').getBoundingClientRect(); return { pw: Math.round(pn.width), bar: Math.round(bar.width), inside: bar.left >= pn.left && bar.right <= pn.right, apart: t.left >= bar.right || t.right <= bar.left, n: document.querySelectorAll('.lists-actions button.ib').length }; });
  ok(fit.n === 7 && fit.inside && fit.apart, `כותרת עם 7 אייקונים בפאנל ${fit.pw}px: סרגל ${fit.bar}px, ללא חפיפה`);
  await p4.screenshot({ path: `${out}/stage12i-1366-header-7icons.png`, clip: { x: 890, y: 130, width: 410, height: 90 } });
  await p4.close();
  const p0 = await b.newPage(); await p0.setViewport({ width: 1366, height: 768 });
  await p0.goto(`${base}/`, { waitUntil: 'networkidle0' }); await wait(800);
  ok(!(await p0.$('.mt-rangebody')) && !(await p0.$('.ip')), 'Home: ה-toolbar של המפה ללא שינוי');
  { const bt = await p0.$('.mt-datebtn'); if (bt) { await bt.click(); await wait(300); ok((await p0.$$eval('.mt-presets button', (x) => x.length)) === 6 && !(await p0.$('.mt-datefield')) && !!(await p0.$('.mt-fields')), 'Home: RangePopover במפה ללא שינוי (6 קיצורים, שדות כרטיס)'); } }
  { await p0.evaluate(() => [...document.querySelectorAll('.mt-tool')].find((x) => x.textContent.includes('מרחק')).click()); await wait(400);
    await p0.mouse.click(500, 400); await wait(200); await p0.mouse.click(700, 450); await wait(200); await p0.mouse.click(700, 450); await wait(400); await p0.keyboard.press('Enter'); await wait(400);
    const del = await p0.$('button[aria-label^="מחק "]'); ok(!!del, 'Home: נוצרה מדידה עם אייקון מחיקה');
    if (del) { await del.click(); await wait(300);
      ok(/^למחוק את המדידה ״.+״\?$/.test(await text(p0, '.ui-confirm h2')) && /המדידה תוסר מהמפה/.test(await text(p0, '.ui-confirm')) && (await p0.evaluate(() => document.activeElement?.textContent.trim())) === 'ביטול', 'ConfirmDialog מדידה: ניסוח, שורת תוצאה ופוקוס על "ביטול"');
      await p0.keyboard.press('Enter'); await wait(250);
      ok(!(await p0.$('.ui-confirm')) && (await p0.$$eval('.mt-saved li', (l) => l.length)) === 1, 'מדידה: Enter על "ביטול" לא מוחק');
      await (await p0.$('button[aria-label^="מחק "]')).click(); await wait(250); await p0.click('.ui-confirm .ui-btn.danger'); await wait(300);
      ok((await p0.$$eval('.mt-saved li', (l) => l.length)) === 0, 'מדידה: אישור מוחק פעם אחת'); } }
  await p0.close();
}
await b.close();
process.exit(fails ? 1 : 0);
