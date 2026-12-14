// דף חברה: הכותרת היא שם החברה בלבד, ומתחתיה כרטיס "פרטי חברה". שימוש: node company-head-e2e.mjs <outDir>
// בודק ב-1280 וב-1920, Dark ו-Light: כותרת, חמשת הנתונים בשורה אחת, ModelSummary, כותרת דביקה, ניווט מקטעים ומקלדת.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const out = process.argv[2] ?? '.'; fs.mkdirSync(out, { recursive: true });
const base = process.env.BASE ?? 'http://localhost:5173';
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const errors = [];

for (const w of [1280, 1920]) for (const th of ['dark', 'light']) for (const id of ['c13', 'c2']) {
  const p = await b.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.setViewport({ width: w, height: 800 });
  await p.evaluateOnNewDocument((t) => { try { localStorage.setItem('sea-theme', t); } catch { /* */ } }, th);
  await p.goto(`${base}/companies/${id}`, { waitUntil: 'networkidle0' });
  await p.waitForSelector('#details');
  const tag = `[${w} ${th} ${id}]`;
  const i = await p.evaluate(() => {
    const head = document.querySelector('.entity-head');
    const facts = [...document.querySelectorAll('#details .ui-fact')];
    const stack = [...document.querySelector('.entity-stack').children];
    return {
      headText: head.textContent.trim(), h1: head.querySelector('h1').textContent, size: getComputedStyle(head.querySelector('h1')).fontSize,
      extra: head.querySelectorAll('.entity-meta, .entity-badges, .entity-title-tags, .ui-chip').length,
      labels: facts.map((f) => f.querySelector('dt').textContent), values: facts.map((f) => f.querySelector('dd').textContent),
      tops: new Set(facts.map((f) => Math.round(f.getBoundingClientRect().top))).size,
      overflow: facts.some((f) => f.querySelector('dd').scrollWidth > f.querySelector('dd').clientWidth + 1),
      order: stack.map((e) => e.id || e.className), model: stack[1].textContent.includes('תוצרי מודל'),
      cardText: document.querySelector('#details').textContent, profileModel: !!document.querySelector('#details .company-profile .ui-model'),
      modelW: Math.round(stack[1].getBoundingClientRect().width), cardW: Math.round(stack[0].getBoundingClientRect().width),
    };
  });
  ok(i.headText === i.h1 && i.extra === 0 && i.size === '24px', `${tag} כותרת: שם בלבד, 24px ("${i.headText}")`);
  ok(JSON.stringify(i.labels) === JSON.stringify(['מדינה', 'עיר', 'גודל צי', 'פרופיל', 'עדכון אחרון']), `${tag} חמשת הנתונים: ${i.values.join(' | ')}`);
  ok(i.tops === 1 && !i.overflow, `${tag} שורה אחת בלי חיתוך`);
  ok(i.order[0] === 'details' && i.modelW === i.cardW && i.model, `${tag} כרטיס הפרטים מתחת לכותרת, ו-ModelSummary אחריו ברוחב מלא`);
  ok(i.profileModel, `${tag} פרופיל עם התווית "מודל"`);
  await p.screenshot({ path: `${out}/company-${id}-${w}-${th}.png` });

  // כותרת דביקה
  await p.$eval('.entity-scroll', (e) => e.scrollTo(0, 300)); await wait(400);
  const s = await p.evaluate(() => { const h = document.querySelector('.entity-head'); const sc = document.querySelector('.entity-scroll'); return { compact: h.classList.contains('compact'), stuck: Math.abs(h.getBoundingClientRect().top - sc.getBoundingClientRect().top) <= 1, h: Math.round(h.getBoundingClientRect().height), visible: h.querySelector('h1').getBoundingClientRect().height > 0 }; });
  ok(s.compact && s.stuck && s.visible, `${tag} כותרת דביקה מכווצת (${s.h}px)`);
  await p.screenshot({ path: `${out}/company-${id}-${w}-${th}-compact.png` });

  // ניווט צדדי במקלדת
  await p.$eval('.entity-scroll', (e) => e.scrollTo(0, 0)); await wait(400);
  await p.focus('.entity-nav a[href="#registration"]'); await p.keyboard.press('Enter'); await wait(900);
  const n = await p.evaluate(() => ({ cur: document.querySelector('.entity-nav a[aria-current]')?.textContent, top: document.querySelector('#registration').getBoundingClientRect().top - document.querySelector('.entity-head').getBoundingClientRect().bottom, scrolled: document.querySelector('.entity-scroll').scrollTop }));
  ok(n.scrolled > 0 && n.top >= 0,`${tag} ניווט מקטעים במקלדת (נוכחי: ${n.cur}, מתחת לכותרת ${Math.round(n.top)}px)`);
  await p.close();
}
ok(errors.length === 0, `בלי שגיאות קונסולה ${[...new Set(errors)].join(' ; ')}`);
await b.close();
process.exit(fails ? 1 : 0);
