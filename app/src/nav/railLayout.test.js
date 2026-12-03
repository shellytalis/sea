import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_VISIBLE_NAV, breaksBefore, layoutRail } from './railLayout.js';

const mk = (n, groupOf = (i) => (i < 3 ? 'core' : 'analysis')) => Array.from({ length: n }, (_, i) => ({ id: `i${i}`, group: groupOf(i) }));
const H = 64;

test('7 יעדים בגובה גדול: כולם גלויים, בלי "עוד", עם קו מפריד בין הקבוצות', () => {
  const r = layoutRail({ items: mk(7), available: 712, itemH: H });
  assert.equal(r.visible.length, 7);
  assert.deepEqual([r.overflow.length, r.separators, r.moreActive], [0, true, false]);
  assert.deepEqual(breaksBefore(r.visible), [3]);
});

test('קבוצה אחת בלבד: אין קו מפריד', () => {
  const r = layoutRail({ items: mk(5, () => 'core'), available: 712, itemH: H });
  assert.equal(r.separators, false);
});

test('גובה קטן: הפריטים האחרונים עוברים ל"עוד" לפי הסדר, ו"עוד" תופס שורה', () => {
  // 400px: (400 - 64) / 64 = 5 גלויים
  const r = layoutRail({ items: mk(7), available: 400, itemH: H });
  assert.deepEqual(r.visible.map((i) => i.id), ['i0', 'i1', 'i2', 'i3', 'i4']);
  assert.deepEqual(r.overflow.map((i) => i.id), ['i5', 'i6']);
  assert.equal(r.separators, false, 'הקבוצות לא גלויות במלואן');
});

test('שינוי גובה מעדכן את מספר הפריטים הגלויים', () => {
  // 440: 7 פריטים וקו (449) לא נכנסים, ולכן "עוד" תופס שורה: floor((440-64)/64) = 5 גלויים
  const counts = [712, 440, 330].map((available) => layoutRail({ items: mk(7), available, itemH: H }).visible.length);
  assert.deepEqual(counts, [7, 5, 4]);
});

test('מקסימום 8 גלויים גם כשיש מקום; 10 ו-12 יעדים: 8 גלויים והשאר ב"עוד"', () => {
  assert.equal(MAX_VISIBLE_NAV, 8);
  for (const [n, over] of [[10, 2], [12, 4]]) {
    const r = layoutRail({ items: mk(n), available: 712, itemH: H });
    assert.deepEqual([r.visible.length, r.overflow.length, r.separators], [8, over, false], `${n}`);
  }
  assert.equal(layoutRail({ items: mk(8), available: 712, itemH: H }).overflow.length, 0);
});

test('הפריט הפעיל בתוך "עוד": moreActive; הפעיל גלוי: לא', () => {
  const items = mk(10);
  assert.equal(layoutRail({ items, available: 712, itemH: H, activeId: 'i9' }).moreActive, true);
  assert.equal(layoutRail({ items, available: 712, itemH: H, activeId: 'i0' }).moreActive, false);
  assert.equal(layoutRail({ items: mk(7), available: 712, itemH: H, activeId: 'i6' }).moreActive, false);
});

test('גובה זעיר: אפס גלויים וכולם ב"עוד", בלי שגיאה', () => {
  const r = layoutRail({ items: mk(7), available: 40, itemH: H, activeId: 'i1' });
  assert.deepEqual([r.visible.length, r.overflow.length, r.moreActive], [0, 7, true]);
});

test('שורת הקבוצות: מעבר קבוצה מסמן קו, גם עם שלוש קבוצות', () => {
  assert.deepEqual(breaksBefore(mk(6, (i) => ['a', 'a', 'b', 'b', 'c', 'c'][i])), [2, 4]);
  assert.deepEqual(breaksBefore([]), []);
});
