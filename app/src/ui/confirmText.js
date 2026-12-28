/** ניסוח דקדוקי לדיאלוג אישור (ConfirmDialog): פועל לפי פעולה ומגדר. */
const VERB = {
  delete: { inf: 'למחוק', label: 'מחיקה', f: 'נמחקה', m: 'נמחק' },
  remove: { inf: 'להסיר', label: 'הסרה', f: 'הוסרה', m: 'הוסר' },
};
export const confirmVerb = (action) => VERB[action] ?? VERB.delete;

/** "למחוק את ה<noun> ״name״?" (בלשון המקור, ניטרלית למגדר) */
export const confirmQuestion = (action, noun, name) => `${confirmVerb(action).inf} את ה${noun} ״${name}״?`;

/** הודעת סיום: "התיקייה נמחקה" / "הכלי הוסר מהרשימה" (suffix אופציונלי) */
export const confirmDone = (action, noun, gender, suffix = '') => {
  const v = confirmVerb(action);
  return `ה${noun} ${gender === 'f' ? v.f : v.m}${suffix ? ` ${suffix}` : ''}`;
};
