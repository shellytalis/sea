import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmDone, confirmQuestion, confirmVerb } from './confirmText.js';

test('שאלה בלשון המקור עם גרשיים עבריים', () => {
  assert.equal(confirmQuestion('delete', 'תיקייה', 'חקירות'), 'למחוק את התיקייה ״חקירות״?');
  assert.equal(confirmQuestion('remove', 'כלי', 'X'), 'להסיר את הכלי ״X״?');
});
test('הודעת סיום לפי מגדר', () => {
  assert.equal(confirmDone('delete', 'תיקייה', 'f'), 'התיקייה נמחקה');
  assert.equal(confirmDone('delete', 'מדידה', 'f'), 'המדידה נמחקה');
  assert.equal(confirmDone('delete', 'כלי', 'm'), 'הכלי נמחק');
  assert.equal(confirmDone('remove', 'כלי', 'm', 'מהרשימה'), 'הכלי הוסר מהרשימה');
  assert.equal(confirmDone('remove', 'רשימה', 'f'), 'הרשימה הוסרה');
});
test('תוויות פעולה בשם פעולה בלי מגדר', () => {
  assert.equal(confirmVerb('delete').label, 'מחיקה');
  assert.equal(confirmVerb('remove').label, 'הסרה');
});
