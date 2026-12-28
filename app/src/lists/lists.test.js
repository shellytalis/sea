import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NAME_MAX, addToList, createFolder, createList, deleteFolder, deleteList, folderOf, folderStats, REASON_MAX, DEMO_USER, normalizeState, removeFromList, renameFolder, renameList, setReason,
  searchAll, seedState, sortedFolders, validateFolderName, validateListName, vesselIdsOf,
} from './model.js';
import { TRACK_LIMIT, buildListsParams, hasTrackData, parseListsParams, planTracks } from './url.js';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 15, 12);

const S = () => ({
  folders: [{ id: 'f1', name: 'מעקב' }, { id: 'f2', name: 'חקירות' }, { id: 'f3', name: 'ארכיון' }],
  lists: [
    { id: 'l1', folderId: 'f1', name: 'רשימה א', ids: ['v1', 'v2'] },
    { id: 'l2', folderId: 'f1', name: 'רשימה ב', ids: ['v2'] },
    { id: 'l3', folderId: 'f2', name: 'רשימה א', ids: [] },
  ],
});

test('שם תיקייה: ריק, ארוך מדי וכפילות נחסמים; רווחים בקצוות מוסרים', () => {
  const { folders } = S();
  assert.match(validateFolderName('  ', folders), /שם/);
  assert.match(validateFolderName('x'.repeat(NAME_MAX + 1), folders), /ארוך/);
  assert.equal(validateFolderName('x'.repeat(NAME_MAX), folders), null);
  assert.match(validateFolderName(' מעקב ', folders), /כבר קיימת/);
  assert.equal(validateFolderName('מעקב', folders, 'f1'), null, 'שינוי שם לאותו שם אינו כפילות');
});

test('שם רשימה: ייחודי בתוך התיקייה בלבד', () => {
  const { lists } = S();
  assert.match(validateListName('רשימה א', lists, 'f1'), /כבר קיימת/);
  assert.equal(validateListName('רשימה א', lists, 'f3'), null, 'אותו שם בתיקייה אחרת מותר');
  assert.equal(validateListName('רשימה ב', lists, 'f2'), null);
  assert.match(validateListName('x'.repeat(41), lists, 'f1'), /ארוך/);
  assert.equal(validateListName('רשימה א', lists, 'f1', 'l1'), null);
});

test('seedState: תיקיות, רשימות והכלים לפי vessel.lists', () => {
  const seed = [{ id: 'a', name: 'ת', lists: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }] }, { id: 'b', name: 'ריקה', lists: [] }];
  const st = seedState(seed, [{ id: 'v1', lists: ['X'] }, { id: 'v2', lists: ['X', 'Y'] }, { id: 'v3', lists: [] }]);
  assert.deepEqual(st.folders.map((f) => f.id), ['a', 'b']);
  assert.deepEqual(st.lists.map((l) => [l.id, l.folderId, l.ids]), [['x', 'a', ['v1', 'v2']], ['y', 'a', ['v2']]]);
});

test('createFolder / renameFolder: שם מנוקה, כפילות נחסמת והמצב לא משתנה', () => {
  const s = S();
  const c = createFolder(s, '  חדשה  ', 'fx');
  assert.equal(c.ok, true);
  assert.equal(c.state.folders.at(-1).name, 'חדשה');
  const dup = createFolder(s, 'מעקב');
  assert.equal(dup.ok, false);
  assert.equal(dup.state, s);
  const r = renameFolder(s, 'f1', 'מעקב שוטף');
  assert.equal(r.state.folders[0].name, 'מעקב שוטף');
  assert.deepEqual(r.state.lists, s.lists, 'הרשימות נשארות בתיקייה');
  assert.equal(renameFolder(s, 'f1', 'חקירות').ok, false);
  assert.equal(renameFolder(s, 'nope', 'x').ok, false);
});

test('createList / renameList: ייחודיות לפי תיקייה', () => {
  const s = S();
  const c = createList(s, 'f2', 'רשימה ב', 'lx');
  assert.equal(c.ok, true, 'אותו שם בתיקייה אחרת');
  assert.deepEqual(c.state.lists.at(-1), { id: 'lx', folderId: 'f2', name: 'רשימה ב', ids: [], meta: {} });
  assert.equal(createList(s, 'f1', 'רשימה א').ok, false);
  assert.equal(createList(s, 'nope', 'x').ok, false);
  assert.equal(renameList(s, 'l1', 'רשימה ב').ok, false, 'כפילות בתיקייה');
  const r = renameList(s, 'l1', 'שם חדש');
  assert.equal(r.state.lists[0].name, 'שם חדש');
  assert.deepEqual(r.state.lists[0].ids, ['v1', 'v2']);
});

test('deleteFolder: מוחק גם את הרשימות שבתיקייה ומדווח כמה; הכלים נשארים בשאר הרשימות', () => {
  const s = S();
  const d = deleteFolder(s, 'f1');
  assert.equal(d.removedLists, 2);
  assert.deepEqual(d.state.folders.map((f) => f.id), ['f2', 'f3']);
  assert.deepEqual(d.state.lists.map((l) => l.id), ['l3']);
  assert.equal(deleteFolder(s, 'f3').removedLists, 0, 'תיקייה ריקה');
  assert.equal(deleteFolder(s, 'nope').ok, false);
});

test('deleteList / addToList / removeFromList', () => {
  const s = S();
  assert.deepEqual(deleteList(s, 'l1').state.lists.map((l) => l.id), ['l2', 'l3']);
  assert.equal(deleteList(s, 'nope').ok, false);
  const a = addToList(s, 'l3', 'v9');
  assert.deepEqual(a.state.lists[2].ids, ['v9']);
  const again = addToList(a.state, 'l3', 'v9');
  assert.equal(again.ok, false);
  assert.equal(again.state, a.state, 'הוספה כפולה נחסמת');
  assert.equal(addToList(s, 'l2', 'v1').ok, true, 'כלי בכמה רשימות');
  assert.deepEqual(removeFromList(s, 'l1', 'v1').state.lists[0].ids, ['v2']);
  assert.equal(removeFromList(s, 'l1', 'v9').ok, false);
});

test('שאילתות: מיון תיקיות, תיקיית רשימה, כלים בלי כפילויות וסטטיסטיקה', () => {
  const s = S();
  assert.deepEqual(sortedFolders(s).map((f) => f.name), ['ארכיון', 'חקירות', 'מעקב']);
  assert.equal(folderOf(s, 'l3').id, 'f2');
  assert.equal(folderOf(s, 'nope'), null);
  assert.deepEqual(vesselIdsOf(s), ['v1', 'v2']);
  assert.deepEqual(vesselIdsOf(s, 'f2'), []);
  assert.deepEqual(folderStats(s, 'f1'), { lists: 2, vessels: 2 });
  assert.deepEqual(folderStats(s, 'f3'), { lists: 0, vessels: 0 });
});

test('searchAll: פחות מ-2 תווים אין חיפוש; תיקיות, רשימות עם תיקייה וכלים עם רשימות', () => {
  const s = S();
  const vessels = [{ id: 'v1', name: 'ALPHA ONE', imo: '9111111', mmsi: '200000001' }, { id: 'v2', name: 'ALPHA TWO', imo: '9222222', mmsi: '200000002' }, { id: 'v3', name: 'OTHER', imo: '9333333', mmsi: '1' }];
  assert.equal(searchAll(s, 'a', vessels), null);
  assert.equal(searchAll(s, ' ', vessels), null);
  const fr = searchAll(s, 'חקירות', vessels);
  assert.deepEqual([fr.folders.map((f) => f.id), fr.lists.length, fr.vessels.length], [['f2'], 0, 0]);
  const lr = searchAll(s, 'רשימה א', vessels);
  assert.deepEqual(lr.lists.map((x) => [x.list.id, x.folder.id]), [['l1', 'f1'], ['l3', 'f2']], 'רשימה עם התיקייה שלה');
  const vr = searchAll(s, 'alpha', vessels);
  assert.deepEqual(vr.vessels.map((h) => [h.vessel.id, h.lists.map((x) => x.list.id)]), [['v1', ['l1']], ['v2', ['l1', 'l2']]]);
  assert.equal(searchAll(s, '9333', vessels).empty, true, 'כלי שלא באף רשימה לא מוצג');
  assert.equal(searchAll(s, '9222', vessels).vessels.length, 1, 'לפי IMO');
  assert.equal(searchAll(s, 'zzzz', vessels).empty, true);
});

test('parseListsParams: רמות, מזהה לא קיים וחזרה לרמה תקפה', () => {
  const s = S();
  assert.deepEqual(parseListsParams('', s, NOW), { level: 1, folderId: null, listId: null, q: '', vq: '', sort: null, selId: null, range: null });
  assert.equal(parseListsParams('folder=f2', s, NOW).level, 2);
  assert.deepEqual(parseListsParams('folder=nope', s, NOW).level, 1);
  const l = parseListsParams('folder=f1&list=l1', s, NOW);
  assert.deepEqual([l.level, l.folderId, l.listId], [3, 'f1', 'l1']);
  const noFolder = parseListsParams('list=l3', s, NOW);
  assert.deepEqual([noFolder.level, noFolder.folderId], [3, 'f2'], 'רשימה בלי תיקייה: התיקייה נגזרת מהרשימה');
  const wrong = parseListsParams('folder=f1&list=l3', s, NOW);
  assert.equal(wrong.folderId, 'f2', 'הרשימה קובעת');
  const bad = parseListsParams('folder=f2&list=nope', s, NOW);
  assert.deepEqual([bad.level, bad.folderId, bad.listId], [2, 'f2', null], 'רשימה לא קיימת: חוזרים לתיקייה');
});

test('parseListsParams: q, sort ו-sel (רק ברמה 3 ורק תקינים)', () => {
  const s = S();
  assert.equal(parseListsParams('q=abc', s, NOW).q, 'abc');
  assert.equal(parseListsParams(`q=${'x'.repeat(300)}`, s, NOW).q.length, 100);
  assert.deepEqual(parseListsParams('list=l1&sort=imo.desc', s, NOW).sort, { id: 'imo', dir: 'desc' });
  assert.equal(parseListsParams('list=l1&sort=hack.asc', s, NOW).sort, null);
  assert.equal(parseListsParams('list=l1&sort=imo.up', s, NOW).sort, null);
  assert.equal(parseListsParams('folder=f1&sort=imo.asc', s, NOW).sort, null, 'מיון רק ברמה 3');
  assert.equal(parseListsParams('list=l1&sel=v2', s, NOW).selId, 'v2');
  assert.equal(parseListsParams('list=l1&sel=v9', s, NOW).selId, null, 'כלי שלא ברשימה');
});

test('parseListsParams: טווח תקין משוחזר; לא מספרי, הפוך, עתידי, ארוך מדי או בלי רשימה נזרקים', () => {
  const s = S();
  const base = 'folder=f1&list=l1';
  assert.deepEqual(parseListsParams(`${base}&from=${NOW - 2 * DAY}&to=${NOW - HOUR}`, s, NOW).range, { from: NOW - 2 * DAY, to: NOW - HOUR });
  assert.equal(parseListsParams(`${base}&from=abc&to=${NOW}`, s, NOW).range, null);
  assert.equal(parseListsParams(`${base}&from=${NOW - 1000}&to=${NOW - DAY}`, s, NOW).range, null, 'הפוך');
  assert.equal(parseListsParams(`${base}&from=${NOW - DAY}&to=${NOW + DAY}`, s, NOW).range, null, 'עתידי');
  assert.equal(parseListsParams(`${base}&from=${NOW - 31 * DAY}&to=${NOW}`, s, NOW).range, null, 'מעל 30 יום');
  assert.deepEqual(parseListsParams(`${base}&from=${NOW - 30 * DAY}&to=${NOW}`, s, NOW).range, { from: NOW - 30 * DAY, to: NOW });
  assert.equal(parseListsParams(`${base}&from=${NOW - DAY}`, s, NOW).range, null, 'חסר to');
  assert.equal(parseListsParams(`folder=f1&from=${NOW - DAY}&to=${NOW}`, s, NOW).range, null, 'טווח בלי רשימה');
});

test('buildListsParams: רק מה ששייך לרמה; round-trip', () => {
  const s = S();
  assert.equal(buildListsParams({}, s).toString(), '');
  assert.equal(buildListsParams({ folderId: 'f1', q: 'x' }, s).toString(), 'folder=f1&q=x');
  const range = { from: NOW - DAY, to: NOW };
  const p = buildListsParams({ listId: 'l3', sort: { id: 'name', dir: 'asc' }, selId: 'v1', range, q: 'a' }, s);
  assert.equal(p.get('folder'), 'f2', 'list כותב גם folder');
  const back = parseListsParams(p, { ...s, lists: s.lists.map((l) => (l.id === 'l3' ? { ...l, ids: ['v1'] } : l)) }, NOW);
  assert.deepEqual([back.listId, back.sort, back.selId, back.range, back.q], ['l3', { id: 'name', dir: 'asc' }, 'v1', range, 'a']);
  assert.equal(buildListsParams({ folderId: 'f1', sort: { id: 'name', dir: 'asc' }, range }, s).has('sort'), false, 'בלי רשימה אין מיון וטווח');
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

test('buildListCsv: כותרות, מרכאות ופסיקים בשמות, MMSI כטקסט', async () => {
  const { buildListCsv, imoLines, csvFileName, LIST_CSV_COLUMNS } = await import('./export.js');
  const vs = [
    { id: 'v1', name: 'SEA "STAR", I', imo: '9487231', mmsi: '000123456', flag: 'נורווגיה', type: 'Crude Oil Tanker' },
    { id: 'v2', name: 'B', imo: '9612045', mmsi: '257184000', flag: undefined, type: 'LNG, Carrier' },
  ];
  const csv = buildListCsv(vs, { v1: { reason: 'סיבה "א", ב', by: 'דנה' } });
  assert.ok(csv.startsWith('\uFEFF'));
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], LIST_CSV_COLUMNS.map((c) => `"${c}"`).join(','));
  assert.equal(lines[1], '"SEA ""STAR"", I","9487231",="000123456","נורווגיה","Crude Oil Tanker","סיבה ""א"", ב","דנה"');
  assert.equal(lines[2], '"B","9612045",="257184000","","LNG, Carrier","",""');
  assert.equal(imoLines(vs), '9487231\n9612045');
  assert.equal(imoLines([]), '');
  assert.equal(csvFileName('רשימה: א/ב'), 'רשימה אב.csv');
  assert.equal(csvFileName('  '), 'רשימה.csv');
});

test('setReason: חיתוך, ריק, REASON_MAX; by ו-at לא משתנים; כלי שלא ברשימה נחסם', () => {
  const s = addToList(S(), 'l1', 'v9', { reason: ' ראשונה ', by: 'דנה', at: 1000 }).state;
  assert.deepEqual(s.lists[0].meta.v9, { reason: 'ראשונה', by: 'דנה', at: 1000 });
  const a = setReason(s, 'l1', 'v9', '  בדיקה  ');
  assert.equal(a.ok, true);
  assert.deepEqual(a.state.lists[0].meta.v9, { reason: 'בדיקה', by: 'דנה', at: 1000 });
  assert.equal(setReason(a.state, 'l1', 'v9', '   ').state.lists[0].meta.v9.reason, '', 'ריק = אין סיבה');
  assert.equal(setReason(s, 'l1', 'v9', 'x'.repeat(300)).state.lists[0].meta.v9.reason.length, REASON_MAX);
  assert.equal(addToList(S(), 'l1', 'v8', { reason: 'y'.repeat(300) }).state.lists[0].meta.v8.reason.length, REASON_MAX);
  assert.equal(setReason(s, 'l1', 'v1x', 'a').ok, false);
  assert.equal(setReason(s, 'nope', 'v9', 'a').ok, false);
  assert.equal(addToList(S(), 'l1', 'v7').state.lists[0].meta.v7.by, DEMO_USER, 'ברירת מחדל: משתמש דמה');
});

test('meta: הסרת כלי ומחיקת רשימה מוחקות; מיגרציה מ-notes', () => {
  const s = addToList(addToList(S(), 'l1', 'v9', { reason: 'א' }).state, 'l2', 'v8', { reason: 'ב' }).state;
  assert.equal(removeFromList(s, 'l1', 'v9').state.lists[0].meta.v9, undefined);
  assert.equal(deleteList(s, 'l2').state.lists.every((l) => l.id !== 'l2'), true);
  const old = S();
  const mig = normalizeState({ ...old, lists: [{ ...old.lists[0], notes: { v1: 'א', gone: 'ב' } }, ...old.lists.slice(1)] }, 5000);
  assert.deepEqual(mig.lists[0].meta.v1, { reason: 'א', by: DEMO_USER, at: 5000 });
  assert.deepEqual(mig.lists[0].meta.v2, { reason: '', by: DEMO_USER, at: 5000 });
  assert.equal(mig.lists[0].meta.gone, undefined);
  assert.equal('notes' in mig.lists[0], false);
  assert.deepEqual(normalizeState(mig, 9999).lists[0].meta.v1.at, 5000, 'מיגרציה חוזרת לא משנה');
});

test('parseListsParams / buildListsParams: vq רק ברמה 3', () => {
  const s = S();
  assert.equal(parseListsParams('list=l1&vq=abc', s, NOW).vq, 'abc');
  assert.equal(parseListsParams('folder=f1&vq=abc', s, NOW).vq, '');
  const p = buildListsParams({ folderId: 'f1', listId: 'l1', vq: 'abc' }, s);
  assert.equal(p.get('vq'), 'abc');
  assert.equal(buildListsParams({ folderId: 'f1', vq: 'abc' }, s).has('vq'), false);
});
