import test from 'node:test';
import assert from 'node:assert/strict';
import { ADVANCED_SEARCH_COMPACT_BELOW, advancedSearchView } from './advancedSearch.js';

test('רוחב רגיל: טקסט גלוי, בלי aria-label ובלי tooltip', () => {
  assert.deepEqual(advancedSearchView(false), { showText: true });
});

test('מתחת לנקודת המעבר: אייקון בלבד עם aria-label ו-tooltip "חיפוש מתקדם"', () => {
  assert.deepEqual(advancedSearchView(true), { showText: false, ariaLabel: 'חיפוש מתקדם', tooltip: 'חיפוש מתקדם' });
});

test('נקודת המעבר נמוכה מ-1366, כך שהתווית מוצגת ב-1366', () => {
  assert.ok(ADVANCED_SEARCH_COMPACT_BELOW < 1366);
});
