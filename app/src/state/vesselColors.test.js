import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_VESSELS, addVessel, allocateColor, byColor, removeVessel } from './vesselColors.js';

const empty = { ids: [], colors: {} };
const fill = (n) => Array.from({ length: n }, (_, i) => `v${i + 1}`).reduce(addVessel, empty);

test('allocateColor: הפנוי הנמוך ביותר, ו-null כשהכול תפוס', () => {
  assert.equal(MAX_VESSELS, 10);
  assert.equal(allocateColor(new Set()), 0);
  assert.equal(allocateColor(new Set([0, 1, 3])), 2);
  assert.equal(allocateColor(new Set([1, 2])), 0);
  assert.equal(allocateColor(new Set([...Array(10).keys()])), null);
});

test('קבלה 1: 10 בחירות רציפות נותנות 10 צבעים שונים לפי הסדר', () => {
  const s = fill(10);
  assert.deepEqual(s.ids.map((id) => s.colors[id]), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('קבלה 2: הסרת כלי 3 ובחירת כלי חדש נותנת לו את צבע 3; צבעי השאר לא משתנים', () => {
  const before = fill(5);
  const s = addVessel(removeVessel(before, 'v3'), 'v99');
  assert.equal(s.colors.v99, 2); // --map-vessel-3
  for (const id of ['v1', 'v2', 'v4', 'v5']) assert.equal(s.colors[id], before.colors[id]);
  assert.equal('v3' in s.colors, false); // הצבע שוחרר ולא נזכר
});

test('מגבלת 10: הכלי ה-11 לא נוסף; אחרי הסרה אפשר שוב', () => {
  const s = fill(10);
  assert.equal(addVessel(s, 'v11'), s);
  const t = addVessel(removeVessel(s, 'v10'), 'v11');
  assert.equal(t.ids.length, 10);
  assert.equal(t.colors.v11, 9);
});

test('כלי שכבר בסט לא נוסף שוב; כלי שהוסר ונוסף מקבל את הפנוי הנמוך; סדר לפי מספר', () => {
  const s = fill(3);
  assert.equal(addVessel(s, 'v2'), s);
  const t = addVessel(removeVessel(removeVessel(s, 'v1'), 'v3'), 'v3');
  assert.equal(t.colors.v3, 0);
  assert.deepEqual([...t.ids].sort(byColor(t.colors)), ['v3', 'v2']);
});
