import test from 'node:test';
import assert from 'node:assert/strict';
import { multiSummary } from '../ui/multiSummary.js';
import { COMPANIES, EMPTY_QUERY, RELATION_TYPES, hasParams, orText, relationSummary, relationText, searchCompanies } from '../data/companies.js';
import { parseQuery, queryToParams } from '../data/companyQuery.js';

const P = (s) => new URLSearchParams(s);

test('parseQuery: rel עם מפריד |', () => {
  assert.deepEqual(parseQuery(P('rel=בעלים רשום|מנהל טכני')).rel, ['בעלים רשום', 'מנהל טכני']);
});
test('parseQuery: תאימות לאחור, types נקרא כ-rel', () => {
  assert.deepEqual(parseQuery(P('types=מפעיל')).rel, ['מפעיל']);
  assert.deepEqual(parseQuery(P('types=מפעיל&rel=סוכן')).rel, ['סוכן'], 'rel גובר על types');
});
test('parseQuery: ללא פרמטר, רשימה ריקה', () => {
  assert.deepEqual(parseQuery(P('')).rel, []);
  assert.deepEqual(parseQuery(P('rel=')).rel, []);
});
test('queryToParams: כותב rel בלבד (לא types) ובלי ערך ריק', () => {
  const out = queryToParams({ ...EMPTY_QUERY, rel: ['מפעיל', 'סוכן'] });
  assert.equal(out.rel, 'מפעיל|סוכן');
  assert.equal('types' in out, false);
  assert.deepEqual(queryToParams(EMPTY_QUERY), {});
});
test('סבב: queryToParams ואחריו parseQuery', () => {
  const q = { ...EMPTY_QUERY, name: 'a', rel: ['בעלים רשום', 'מנהל מסחרי'], fleet: [3, null] };
  assert.deepEqual(parseQuery(new URLSearchParams(queryToParams(q))), q);
});
test('hasParams: סוג הקשר לבדו הוא פרמטר', () => {
  assert.equal(hasParams({ ...EMPTY_QUERY, rel: ['סוכן'] }), true);
  assert.equal(hasParams(EMPTY_QUERY), false);
});

const ids = (q) => searchCompanies({ ...EMPTY_QUERY, ...q }).map((c) => c.id);
test('סינון: חברה נכללת אם יש לה לפחות קשר אחד מאחד הסוגים (או)', () => {
  const owner = ids({ rel: ['בעלים רשום'] }), tech = ids({ rel: ['מנהל טכני'] }), both = ids({ rel: ['בעלים רשום', 'מנהל טכני'] });
  assert.deepEqual([...new Set([...owner, ...tech])].sort(), [...both].sort());
  assert.ok(both.length > owner.length && both.length > tech.length);
});
test('סינון: חברה עם קשר בעלים רשום בלבד לא מופיעה בסינון מנהל טכני', () => {
  const onlyOwner = COMPANIES.find((c) => c.roles.every((r) => r.role === 'בעלים רשום'));
  assert.ok(onlyOwner);
  assert.equal(ids({ rel: ['מנהל טכני'] }).includes(onlyOwner.id), false);
  assert.equal(ids({ rel: ['בעלים רשום'] }).includes(onlyOwner.id), true);
});
test('סינון: לפי רשימת הקשרים ולא לפי שדה בודד (חברה עם סוג ראשון אחר)', () => {
  const c = COMPANIES.find((x) => x.type !== 'מפעיל' && x.roles.some((r) => r.role === 'מפעיל'));
  assert.ok(c, 'קיימת חברה שהסוג הראשון שלה אינו מפעיל אך יש לה קשר מפעיל');
  assert.ok(ids({ rel: ['מפעיל'] }).includes(c.id));
});

test('דאטה: סוגי הקשר ב-roles שווים ל-roleList, בלי כפילות כלי+סוג, וכלים ≤ גודל הצי', () => {
  for (const c of COMPANIES) {
    assert.deepEqual([...new Set(c.roles.map((r) => r.role))].sort(), [...c.roleList].sort(), c.id);
    assert.equal(new Set(c.roles.map((r) => `${r.vessel}:${r.role}`)).size, c.roles.length, c.id);
    assert.ok(c.vesselIds.length <= c.fleetSize, c.id);
    for (const r of c.roles) assert.ok(RELATION_TYPES.includes(r.role));
  }
});
test('דאטה: קיימים לפחות שני קשרים כפולים (שני סוגים לאותו כלי)', () => {
  const dual = COMPANIES.filter((c) => c.roles.length > c.vesselIds.length);
  assert.ok(dual.length >= 2);
});
test('relationSummary / relationText: סדר קבוע וכמויות, ו"—" בלי קשרים', () => {
  const c = { roles: [{ vessel: 'a', role: 'מנהל טכני' }, { vessel: 'b', role: 'מנהל טכני' }, { vessel: 'c', role: 'בעלים רשום' }] };
  assert.equal(relationText(c), 'בעלים רשום (1), מנהל טכני (2)');
  assert.deepEqual(relationSummary(c).map((x) => x.type), ['בעלים רשום', 'מנהל טכני']);
  assert.equal(relationText({ roles: [] }), '—');
});

test('orText: ניסוח "או" לפי מספר הערכים', () => {
  assert.equal(orText(['בעלים רשום']), 'בעלים רשום');
  assert.equal(orText(['בעלים רשום', 'מנהל טכני']), 'בעלים רשום או מנהל טכני');
  assert.equal(orText(['בעלים רשום', 'מפעיל', 'מנהל טכני']), 'בעלים רשום, מפעיל או מנהל טכני');
  assert.equal(orText([]), '');
});
test('multiSummary: השדה הסגור בסינון "או"', () => {
  assert.equal(multiSummary([]), 'הכל');
  assert.equal(multiSummary(['מפעיל']), 'מפעיל');
  assert.equal(multiSummary(['בעלים רשום', 'מנהל טכני']), 'בעלים רשום או מנהל טכני');
  assert.equal(multiSummary(['א', 'ב', 'ג']), '3 נבחרו (לפחות אחד מהם)');
  assert.equal(multiSummary(['א', 'ב', 'ג', 'ד']), '4 נבחרו (לפחות אחד מהם)');
});
test('סינון לפי סוג הקשר לא משנה את תצוגת הקשרים של החברה ולא את מיון התוצאות', () => {
  const all = ids({ fleet: [0, null] });
  const filtered = searchCompanies({ ...EMPTY_QUERY, rel: ['מנהל טכני'] });
  // סדר התוצאות זהה לסדר ב-COMPANIES (הסינון רק מסנן, לא ממיין)
  assert.deepEqual(filtered.map((c) => c.id), all.filter((id) => filtered.some((c) => c.id === id)));
  // התצוגה אינה תלויה בסינון: relationText מקבל חברה בלבד
  const c = filtered.find((x) => x.roles.some((r) => r.role !== 'מנהל טכני'));
  assert.ok(c);
  assert.equal(relationText(c), relationText(COMPANIES.find((x) => x.id === c.id)));
  assert.equal(relationText.length, 1);
});
