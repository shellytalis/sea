import test from 'node:test';
import assert from 'node:assert/strict';
import { NAME_MAX, addToList, createList, deleteList, removeFromList, renameList, seedLists, validateListName } from './model.js';
import { TRACK_LIMIT, buildListsParams, hasTrackData, parseListsParams, planTracks } from './url.js';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 15, 12);

test('validateListName: ריק, רווחים בלבד, ארוך מדי וכפילות נחסמים; רווחים בקצוות מוסרים', () => {
  const names = ['רשימה א', 'List B'];
  assert.match(validateListName('', names), /שם/);
  assert.match(validateListName('   ', names), /שם/);
  assert.match(validateListName('x'.repeat(NAME_MAX + 1), names), /ארוך/);
  assert.equal(validateListName('x'.repeat(NAME_MAX), names), null);
  assert.match(validateListName('רשימה א', names), /כבר קיימת/);
  assert.match(validateListName('  רשימה א  ', names), /כבר קיימת/, 'כפילות אחרי הסרת רווחים');
  assert.match(validateListName('list b', names), /כבר קיימת/, 'לא תלוי באותיות גדולות');
  assert.equal(validateListName('  רשימה חדשה  ', names), null);
  assert.equal(validateListName('רשימה א', names, 'רשימה א'), null, 'שינוי שם לאותו שם אינו כפילות');
});

test('seedLists: שיוך לפי vessel.lists, בסדר הכלים', () => {
  const vs = [{ id: 'a', lists: ['X'] }, { id: 'b', lists: [] }, { id: 'c', lists: ['X', 'Y'] }];
  assert.deepEqual(seedLists(['X', 'Y', 'Z'], vs), [{ name: 'X', ids: ['a', 'c'] }, { name: 'Y', ids: ['c'] }, { name: 'Z', ids: [] }]);
});

test('createList / renameList: שם מנוקה, כפילות נחסמת והמצב לא משתנה', () => {
  let lists = [{ name: 'א', ids: ['v1'] }];
  const c = createList(lists, '  ב  ');
  assert.equal(c.ok, true);
  assert.equal(c.name, 'ב');
  assert.deepEqual(c.lists.map((l) => l.name), ['א', 'ב']);
  const dup = createList(c.lists, 'א');
  assert.equal(dup.ok, false);
  assert.equal(dup.lists, c.lists);
  lists = c.lists;
  const r = renameList(lists, 'א', 'ג');
  assert.deepEqual(r.lists.map((l) => l.name), ['ג', 'ב']);
  assert.deepEqual(r.lists[0].ids, ['v1'], 'הכלים נשמרים בשינוי שם');
  assert.equal(renameList(lists, 'א', 'ב').ok, false);
  assert.equal(renameList(lists, 'לא קיימת', 'ד').ok, false);
});

test('addToList: הוספה כפולה נחסמת; כלי יכול להיות בכמה רשימות', () => {
  const lists = [{ name: 'א', ids: [] }, { name: 'ב', ids: [] }];
  const a = addToList(lists, 'א', 'v1');
  assert.equal(a.ok, true);
  assert.deepEqual(a.lists[0].ids, ['v1']);
  const again = addToList(a.lists, 'א', 'v1');
  assert.equal(again.ok, false);
  assert.equal(again.lists, a.lists);
  const other = addToList(a.lists, 'ב', 'v1');
  assert.equal(other.ok, true);
  assert.deepEqual(other.lists.map((l) => l.ids), [['v1'], ['v1']]);
  assert.equal(addToList(lists, 'אין', 'v1').ok, false);
});

test('removeFromList / deleteList: מסירים רק את מה שביקשו', () => {
  const lists = [{ name: 'א', ids: ['v1', 'v2'] }, { name: 'ב', ids: ['v1'] }];
  const r = removeFromList(lists, 'א', 'v1');
  assert.deepEqual(r.lists.map((l) => l.ids), [['v2'], ['v1']]);
  assert.equal(removeFromList(lists, 'א', 'v9').ok, false);
  const d = deleteList(lists, 'א');
  assert.deepEqual(d.lists.map((l) => l.name), ['ב']);
  assert.deepEqual(d.lists[0].ids, ['v1'], 'רשימה אחרת לא נפגעת');
  assert.equal(deleteList(lists, 'אין').ok, false);
});

test('parseListsParams: ערכים תקינים משוחזרים', () => {
  const q = buildListsParams({ list: 'רשימה א', range: { from: NOW - 2 * DAY, to: NOW - HOUR } });
  const r = parseListsParams(q.toString(), ['רשימה א', 'ב'], NOW);
  assert.equal(r.list, 'רשימה א');
  assert.deepEqual(r.range, { from: NOW - 2 * DAY, to: NOW - HOUR });
});

test('parseListsParams: רשימה לא קיימת, טווח לא מספרי, הפוך, עתידי או ארוך מדי נזרקים בשקט', () => {
  const names = ['א'];
  assert.deepEqual(parseListsParams('list=לא-קיימת', names, NOW), { list: null, range: null });
  assert.deepEqual(parseListsParams('', names, NOW), { list: null, range: null });
  const base = `list=${encodeURIComponent('א')}`;
  assert.deepEqual(parseListsParams(`${base}&from=abc&to=${NOW}`, names, NOW), { list: 'א', range: null });
  assert.deepEqual(parseListsParams(`${base}&from=${NOW - 1000}&to=${NOW - DAY}`, names, NOW), { list: 'א', range: null }, 'הפוך');
  assert.deepEqual(parseListsParams(`${base}&from=${NOW - DAY}&to=${NOW + DAY}`, names, NOW), { list: 'א', range: null }, 'עתידי');
  assert.deepEqual(parseListsParams(`${base}&from=${NOW - 31 * DAY}&to=${NOW}`, names, NOW), { list: 'א', range: null }, 'מעל 30 יום');
  assert.deepEqual(parseListsParams(`${base}&from=${NOW - 30 * DAY}&to=${NOW}`, names, NOW).range, { from: NOW - 30 * DAY, to: NOW });
  assert.deepEqual(parseListsParams(`${base}&from=${NOW - DAY}`, names, NOW), { list: 'א', range: null }, 'חסר to');
  assert.deepEqual(parseListsParams(`from=${NOW - DAY}&to=${NOW}`, names, NOW), { list: null, range: null }, 'טווח בלי רשימה');
});

test('buildListsParams: בלי רשימה אין פרמטרים; בלי טווח רק list', () => {
  assert.equal(buildListsParams({ list: null, range: { from: 1, to: 2 } }).toString(), '');
  assert.equal(buildListsParams({ list: 'א', range: null }).toString(), `list=${encodeURIComponent('א')}`);
});

test('planTracks: מסלולים ל-10 הראשונים בלבד, צבע לפי מיקום ברשימה; כלי בלי נתונים לא מצויר', () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: `v${i}`, lat: 30, lon: 30, speed: 5 }));
  const small = planTracks(mk(4));
  assert.deepEqual([small.tracked.length, small.noData.length, small.over], [4, 0, 0]);
  const big = planTracks(mk(14));
  assert.equal(TRACK_LIMIT, 10);
  assert.deepEqual(big.tracked.map((t) => t.vi), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(big.over, 4);
  const vs = mk(3);
  vs[1] = { id: 'x', lat: 30, lon: 30 };
  const p = planTracks(vs);
  assert.deepEqual(p.tracked.map((t) => [t.vessel.id, t.vi]), [['v0', 0], ['v2', 2]]);
  assert.deepEqual(p.noData.map((t) => t.vessel.id), ['x']);
  assert.equal(hasTrackData({ lat: 1, lon: 2 }), false);
  assert.equal(hasTrackData(null), false);
});
