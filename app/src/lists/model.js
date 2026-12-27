// מודל הרשימות (שלב 12): פונקציות טהורות על מצב { name, ids }[]. ה-store (state/lists.jsx) רק עוטף אותן.
// כל פעולה מחזירה { lists, ok, error? }; פעולה שנחסמת מחזירה את המצב כמות שהוא.

export const NAME_MAX = 40;

/** שם רשימה אחרי ניקוי רווחים בקצוות */
export const normalizeName = (raw) => String(raw ?? '').trim();

/**
 * מחזיר הודעת שגיאה, או null אם השם תקין: 1 עד 40 תווים (אחרי הסרת רווחים בקצוות) וייחודי.
 * except: השם הנוכחי בשינוי שם (לא נחשב כפילות של עצמו).
 */
export function validateListName(raw, names, except = null) {
  const n = normalizeName(raw);
  if (!n) return 'יש להזין שם לרשימה';
  if (n.length > NAME_MAX) return `השם ארוך מדי. עד ${NAME_MAX} תווים`;
  const lower = n.toLowerCase();
  if (names.some((x) => x !== except && x.toLowerCase() === lower)) return 'כבר קיימת רשימה בשם הזה';
  return null;
}

/** זריעה מנתוני הדמה: לכל שם ברשימת השמות, הכלים ששייכים אליה לפי vessel.lists (בסדר הכלים) */
export function seedLists(names, vessels) {
  return names.map((name) => ({ name, ids: vessels.filter((v) => v.lists?.includes(name)).map((v) => v.id) }));
}

const blocked = (lists, error) => ({ lists, ok: false, error });

export function createList(lists, raw) {
  const error = validateListName(raw, lists.map((l) => l.name));
  if (error) return blocked(lists, error);
  const name = normalizeName(raw);
  return { lists: [...lists, { name, ids: [] }], ok: true, name };
}

export function renameList(lists, from, raw) {
  if (!lists.some((l) => l.name === from)) return blocked(lists, 'הרשימה לא נמצאה');
  const error = validateListName(raw, lists.map((l) => l.name), from);
  if (error) return blocked(lists, error);
  const name = normalizeName(raw);
  return { lists: lists.map((l) => (l.name === from ? { ...l, name } : l)), ok: true, name };
}

/** מחיקת רשימה: הכלים עצמם לא נמחקים (הם לא שייכים לרשימה) */
export function deleteList(lists, name) {
  if (!lists.some((l) => l.name === name)) return blocked(lists, 'הרשימה לא נמצאה');
  return { lists: lists.filter((l) => l.name !== name), ok: true };
}

/** הוספת כלי: בתוך רשימה אחת הוא מופיע פעם אחת (הוספה כפולה נחסמת); כלי יכול להיות בכמה רשימות */
export function addToList(lists, name, vesselId) {
  const l = lists.find((x) => x.name === name);
  if (!l) return blocked(lists, 'הרשימה לא נמצאה');
  if (l.ids.includes(vesselId)) return blocked(lists, 'הכלי כבר קיים ברשימה');
  return { lists: lists.map((x) => (x === l ? { ...x, ids: [...x.ids, vesselId] } : x)), ok: true };
}

export function removeFromList(lists, name, vesselId) {
  const l = lists.find((x) => x.name === name);
  if (!l || !l.ids.includes(vesselId)) return blocked(lists, 'הכלי לא נמצא ברשימה');
  return { lists: lists.map((x) => (x === l ? { ...x, ids: x.ids.filter((i) => i !== vesselId) } : x)), ok: true };
}
