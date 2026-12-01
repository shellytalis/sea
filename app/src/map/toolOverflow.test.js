import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_VISIBLE_TOOLS, splitTools } from './toolOverflow.js';

test('עד 5 כלים גלויים; עם 3 אין תפריט; העודפים לתפריט לפי הסדר', () => {
  assert.equal(MAX_VISIBLE_TOOLS, 5);
  assert.deepEqual(splitTools([1, 2, 3]), { visible: [1, 2, 3], overflow: [] });
  assert.deepEqual(splitTools([1, 2, 3, 4, 5]).overflow, []);
  assert.deepEqual(splitTools([1, 2, 3, 4, 5, 6, 7]), { visible: [1, 2, 3, 4, 5], overflow: [6, 7] });
});
