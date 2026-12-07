import test from 'node:test';
import assert from 'node:assert/strict';
import { WEEK, bucketText, buildChart } from './charts.js';

const D = 86400e3;
// תאריכים מקומיים: "שעה ביום" מחושבת באזור הזמן המקומי, כמו fmtTime
const at = (y, m, d, h = 12) => new Date(y, m, d, h).getTime();
const FROM = at(2026, 10, 1, 0);
const RANGE = { from: FROM, to: FROM + 30 * D };
const V = (id, flag, type) => ({ id, name: id.toUpperCase(), flag, type });
let n = 0;
const ev = (start, vessel, vessel2) => ({ id: `e${++n}`, activity: 'anchorage', vessel, start, end: null, lat: 0, lon: 0, ...(vessel2 ? { vessel2 } : {}) });
const counts = (c) => c.buckets.map((b) => b.count);

test('זמן: דליי 7 ימים מתחילת הטווח, והדלי האחרון חלקי', () => {
  const c = buildChart('time', [ev(FROM + 1 * D, V('a')), ev(FROM + 6.9 * D, V('a')), ev(FROM + 7 * D, V('a')), ev(FROM + 29 * D, V('a')), ev(FROM + 30 * D, V('a'))], RANGE);
  assert.equal(c.orientation, 'vertical');
  assert.equal(c.buckets.length, 5); // 30 ימים = 4 שבועות + דלי של יומיים
  assert.deepEqual(counts(c), [2, 1, 0, 0, 2]);
  assert.deepEqual(c.buckets.map((b) => b.partial), [false, false, false, false, true]);
  assert.equal(c.buckets[0].label, '01.11');
  assert.equal(c.buckets[1].label, '08.11');
});

test('זמן: טווח של שבועות שלמים בלי דלי חלקי, ואירוע מחוץ לטווח לא נספר', () => {
  const r = { from: FROM, to: FROM + 14 * D };
  const c = buildChart('time', [ev(FROM + D, V('a')), ev(FROM - D, V('a')), ev(FROM + 20 * D, V('a'))], r);
  assert.deepEqual(counts(c), [1, 0]);
  assert.ok(c.buckets.every((b) => !b.partial));
  assert.equal(WEEK, 7 * D);
});

test('זמן: רשימה ריקה מחזירה דליים ריקים, ובלי נפילה', () => {
  const c = buildChart('time', [], RANGE);
  assert.equal(c.buckets.length, 5);
  assert.ok(counts(c).every((x) => x === 0));
});

test('שעה ביום: 24 דליים לפי שעת ההתחלה, ותוויות ציר כל 6 שעות', () => {
  const c = buildChart('hour', [ev(at(2026, 10, 3, 0), V('a')), ev(at(2026, 10, 4, 0), V('a')), ev(at(2026, 10, 3, 13), V('a')), ev(at(2026, 10, 3, 23), V('a'))], RANGE);
  assert.equal(c.orientation, 'vertical');
  assert.equal(c.buckets.length, 24);
  assert.equal(c.buckets[0].count, 2);
  assert.equal(c.buckets[13].count, 1);
  assert.equal(c.buckets[23].count, 1);
  assert.deepEqual(c.buckets.filter((b) => b.axis).map((b) => b.label), ['00', '06', '12', '18']);
  assert.equal(counts(c).reduce((s, x) => s + x, 0), 4);
});

test('דגל: ספירה לפי כלי, חמש נפוצות, "אחר" ו"לא ידוע" אחרונות', () => {
  const flags = ['A', 'A', 'A', 'B', 'B', 'C', 'D', 'E', 'F', 'G', 'G'];
  const events = flags.map((f, i) => ev(FROM + i * 1000, V(`v${i}`, f)));
  events.push(ev(FROM, V('x', null)), ev(FROM, V('y', '')));
  const c = buildChart('flag', events, RANGE);
  assert.equal(c.orientation, 'horizontal');
  // A=3, B=2, G=2, ואז C,D,E,F בכל אחד 1 (שוויון: לפי תווית); חמש ראשונות A,B,G,C,D
  assert.deepEqual(c.buckets.map((b) => b.label), ['A', 'B', 'G', 'C', 'D', 'אחר', 'לא ידוע']);
  assert.deepEqual(counts(c), [3, 2, 2, 1, 1, 2, 2]);
});

test('דגל: בלי חריגים אין "אחר", ובלי null אין "לא ידוע"', () => {
  const c = buildChart('flag', [ev(FROM, V('a', 'פנמה')), ev(FROM, V('b', 'ליבריה'))], RANGE);
  assert.deepEqual(c.buckets.map((b) => b.label), ['ליבריה', 'פנמה']);
});

test('מפגש STS נספר לפי שני הכלים', () => {
  const c = buildChart('flag', [ev(FROM, V('a', 'פנמה'), V('b', 'פנמה')), ev(FROM, V('c', 'ליבריה'), V('d', null))], RANGE);
  assert.deepEqual(c.buckets.map((b) => [b.label, b.count]), [['פנמה', 2], ['ליבריה', 1], ['לא ידוע', 1]]);
});

test('סוג כלי שיט: אותו כלל, וכלי בלי סוג הוא "לא ידוע"', () => {
  const c = buildChart('type', [ev(FROM, V('a', 'x', 'Bulk Carrier')), ev(FROM, V('b', 'x', 'Bulk Carrier')), ev(FROM, V('c', 'x', 'Container Ship')), ev(FROM, V('d', 'x', null)), ev(FROM, V('e', 'x'))], RANGE);
  assert.equal(c.orientation, 'horizontal');
  assert.deepEqual(c.buckets.map((b) => [b.label, b.count]), [['Bulk Carrier', 2], ['Container Ship', 1], ['לא ידוע', 2]]);
});

test('דטרמיניסטי: אותו קלט בכל סדר, אותה תוצאה', () => {
  const events = ['Z', 'Y', 'X', 'W', 'V', 'U', 'T'].map((f, i) => ev(FROM + i, V(`v${i}`, f)));
  const a = buildChart('flag', events, RANGE);
  const b = buildChart('flag', [...events].reverse(), RANGE);
  assert.deepEqual(a, b);
  assert.deepEqual(a.buckets.map((x) => x.label), ['T', 'U', 'V', 'W', 'X', 'אחר']); // שוויון לפי תווית
});

test('רשימה ריקה: גרף דגל וסוג בלי קטגוריות, ושעה עם 24 אפסים', () => {
  assert.deepEqual(buildChart('flag', [], RANGE).buckets, []);
  assert.deepEqual(buildChart('type', [], RANGE).buckets, []);
  assert.ok(counts(buildChart('hour', [], RANGE)).every((x) => x === 0));
});

test('טקסט ה-tooltip: אירועים בגרפי זמן, כלים בדגל וסוג', () => {
  assert.equal(bucketText('time', 3), '3 אירועים');
  assert.equal(bucketText('hour', 1), '1 אירוע');
  assert.equal(bucketText('flag', 2), '2 כלים');
  assert.equal(bucketText('type', 1), '1 כלי');
});
