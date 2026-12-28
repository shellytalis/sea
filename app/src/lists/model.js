// מודל התיקיות והרשימות (שלבים 12 ו-12ב): פונקציות טהורות על מצב { folders: [{id,name}], lists: [{id,folderId,name,ids}] }.
// תיקיות שטוחות (הצעה), רשימה שייכת לתיקייה אחת, כלי יכול להיות בכמה רשימות. כל פעולה מחזירה { state, ok, error?, id? };
// פעולה שנחסמת מחזירה את אותו מצב.

export const NAME_MAX = 40;
export const REASON_MAX = 200; // סיבה להוספת כלי לרשימה (שלב 12י; בשלב 12ט נקראה "הערה")
/** שם הוסיף כשאין משתמש מחובר באפליקציה (דמה) */
export const DEMO_USER = 'משתמש דמה';

/** שם אחרי ניקוי רווחים בקצוות */
export const normalizeName = (raw) => String(raw ?? '').trim();

function checkName(raw, taken, noun) {
  const n = normalizeName(raw);
  if (!n) return `יש להזין שם ל${noun}`;
  if (n.length > NAME_MAX) return `השם ארוך מדי. עד ${NAME_MAX} תווים`;
  const lower = n.toLowerCase();
  if (taken.some((x) => x.toLowerCase() === lower)) return noun === 'תיקייה' ? 'כבר קיימת תיקייה בשם הזה' : 'כבר קיימת רשימה בשם הזה בתיקייה';
  return null;
}

/** שם תיקייה: 1–40 תווים, ייחודי. exceptId: התיקייה עצמה בשינוי שם */
export const validateFolderName = (raw, folders, exceptId = null) =>
  checkName(raw, folders.filter((f) => f.id !== exceptId).map((f) => f.name), 'תיקייה');

/** שם רשימה: 1–40 תווים, ייחודי בתוך התיקייה */
export const validateListName = (raw, lists, folderId, exceptId = null) =>
  checkName(raw, lists.filter((l) => l.folderId === folderId && l.id !== exceptId).map((l) => l.name), 'רשימה');

/** זריעה: seed = [{ id, name, lists: [{ id, name, notes? }] }]; הכלים לפי vessel.lists (שם הרשימה) */
export function seedState(seed, vessels) {
  const folders = seed.map((f) => ({ id: f.id, name: f.name }));
  const lists = seed.flatMap((f) => f.lists.map((l) => ({ id: l.id, folderId: f.id, name: l.name, ids: vessels.filter((v) => v.lists?.includes(l.name)).map((v) => v.id), notes: l.notes ?? {} })));
  return { folders, lists };
}

let seq = 0;
export const newId = (prefix) => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;

const blocked = (state, error) => ({ state, ok: false, error });

export function createFolder(state, raw, id = newId('f')) {
  const error = validateFolderName(raw, state.folders);
  if (error) return blocked(state, error);
  return { state: { ...state, folders: [...state.folders, { id, name: normalizeName(raw) }] }, ok: true, id };
}

export function renameFolder(state, id, raw) {
  if (!state.folders.some((f) => f.id === id)) return blocked(state, 'התיקייה לא נמצאה');
  const error = validateFolderName(raw, state.folders, id);
  if (error) return blocked(state, error);
  return { state: { ...state, folders: state.folders.map((f) => (f.id === id ? { ...f, name: normalizeName(raw) } : f)) }, ok: true, id };
}

/** מחיקת תיקייה מוחקת גם את הרשימות שבה (הכלים עצמם לא נמחקים). removedLists: כמה רשימות נמחקו */
export function deleteFolder(state, id) {
  if (!state.folders.some((f) => f.id === id)) return blocked(state, 'התיקייה לא נמצאה');
  const removedLists = state.lists.filter((l) => l.folderId === id).length;
  return { state: { folders: state.folders.filter((f) => f.id !== id), lists: state.lists.filter((l) => l.folderId !== id) }, ok: true, removedLists };
}

export function createList(state, folderId, raw, id = newId('l')) {
  if (!state.folders.some((f) => f.id === folderId)) return blocked(state, 'התיקייה לא נמצאה');
  const error = validateListName(raw, state.lists, folderId);
  if (error) return blocked(state, error);
  return { state: { ...state, lists: [...state.lists, { id, folderId, name: normalizeName(raw), ids: [], meta: {} }] }, ok: true, id };
}

export function renameList(state, id, raw) {
  const l = state.lists.find((x) => x.id === id);
  if (!l) return blocked(state, 'הרשימה לא נמצאה');
  const error = validateListName(raw, state.lists, l.folderId, id);
  if (error) return blocked(state, error);
  return { state: { ...state, lists: state.lists.map((x) => (x.id === id ? { ...x, name: normalizeName(raw) } : x)) }, ok: true, id };
}

export function deleteList(state, id) {
  if (!state.lists.some((l) => l.id === id)) return blocked(state, 'הרשימה לא נמצאה');
  return { state: { ...state, lists: state.lists.filter((l) => l.id !== id) }, ok: true };
}

/** הוספת כלי: בתוך רשימה אחת הוא מופיע פעם אחת (הוספה כפולה נחסמת) */
/** meta (לכל כלי ברשימה): { reason, by, at }. reason רשות; by שם המוסיף; at זמן ההוספה (ms) */
const cleanReason = (raw) => String(raw ?? '').trim().slice(0, REASON_MAX);

export function addToList(state, id, vesselId, { reason = '', by = DEMO_USER, at = Date.now() } = {}) {
  const l = state.lists.find((x) => x.id === id);
  if (!l) return blocked(state, 'הרשימה לא נמצאה');
  if (l.ids.includes(vesselId)) return blocked(state, 'הכלי כבר קיים ברשימה');
  return { state: { ...state, lists: state.lists.map((x) => (x === l ? { ...x, ids: [...x.ids, vesselId], meta: { ...(x.meta ?? {}), [vesselId]: { reason: cleanReason(reason), by, at } } } : x)) }, ok: true };
}

export function removeFromList(state, id, vesselId) {
  const l = state.lists.find((x) => x.id === id);
  if (!l || !l.ids.includes(vesselId)) return blocked(state, 'הכלי לא נמצא ברשימה');
  return { state: { ...state, lists: state.lists.map((x) => (x === l ? { ...x, ids: x.ids.filter((i) => i !== vesselId), meta: withoutKey(x.meta, vesselId) } : x)) }, ok: true };
}

const withoutKey = (obj = {}, key) => { const { [key]: _drop, ...rest } = obj; return rest; };

/** סיבה לכלי בתוך רשימה (עורכת רק reason; by ו-at לא משתנים): רווחים נחתכים, ריק = אין סיבה, חיתוך ל-REASON_MAX. מחזיר גם reason שנשמר */
export function setReason(state, id, vesselId, raw) {
  const l = state.lists.find((x) => x.id === id);
  if (!l || !l.ids.includes(vesselId)) return blocked(state, 'הכלי לא נמצא ברשימה');
  const reason = cleanReason(raw);
  const prev = l.meta?.[vesselId] ?? { by: DEMO_USER, at: Date.now() };
  return { state: { ...state, lists: state.lists.map((x) => (x === l ? { ...x, meta: { ...(x.meta ?? {}), [vesselId]: { ...prev, reason } } } : x)) }, ok: true, reason };
}

/** מיגרציה שקטה: הערות (notes) הופכות ל-reason; לכל כלי ברשימה יש meta (by דמה ו-at עכשיו כשחסר); meta של כלים שכבר לא ברשימה נזרק */
export const normalizeState = (state, now = Date.now()) => ({
  ...state,
  lists: state.lists.map(({ notes, ...l }) => ({
    ...l,
    meta: Object.fromEntries(l.ids.map((vid) => {
      const old = l.meta?.[vid];
      return [vid, { reason: cleanReason(old?.reason ?? notes?.[vid]), by: old?.by ?? DEMO_USER, at: old?.at ?? now }];
    })),
  })),
});

// ===== שאילתות =====
const byName = (a, b) => a.name.localeCompare(b.name, 'he');
export const sortedFolders = (state) => [...state.folders].sort(byName);
export const listsOf = (state, folderId) => state.lists.filter((l) => l.folderId === folderId);
export const folderOf = (state, listId) => {
  const l = state.lists.find((x) => x.id === listId);
  return l ? state.folders.find((f) => f.id === l.folderId) ?? null : null;
};
const uniq = (ids) => [...new Set(ids)];
/** כלי הרשימות של תיקייה (בלי כפילויות); folderId=null: כל הרשימות */
export const vesselIdsOf = (state, folderId = null) => uniq(state.lists.filter((l) => folderId == null || l.folderId === folderId).flatMap((l) => l.ids));
export const folderStats = (state, folderId) => ({ lists: listsOf(state, folderId).length, vessels: vesselIdsOf(state, folderId).length });

/**
 * חיפוש מקובץ ברמה 1 (לפחות 2 תווים, אחרת null): תיקיות לפי שם; רשימות לפי שם (עם התיקייה); כלים לפי שם, IMO או MMSI
 * (עם הרשימות שהם נמצאים בהן, בסדר המצב; הראשונה היא זו שנפתחת). vessels: כל הכלים שאפשר למצוא.
 */
export function searchAll(state, raw, vessels, limit = 8) {
  const q = normalizeName(raw).toLowerCase();
  if (q.length < 2) return null;
  const folders = sortedFolders(state).filter((f) => f.name.toLowerCase().includes(q));
  const lists = state.lists.filter((l) => l.name.toLowerCase().includes(q))
    .map((list) => ({ list, folder: state.folders.find((f) => f.id === list.folderId) })).filter((x) => x.folder)
    .sort((a, b) => byName(a.list, b.list));
  const found = vessels.filter((v) => v.name.toLowerCase().includes(q) || v.imo.includes(q) || v.mmsi.includes(q));
  const hits = found.map((vessel) => ({
    vessel,
    lists: state.lists.filter((l) => l.ids.includes(vessel.id)).map((list) => ({ list, folder: state.folders.find((f) => f.id === list.folderId) })),
  })).filter((h) => h.lists.length > 0).slice(0, limit);
  return { folders, lists, vessels: hits, empty: !folders.length && !lists.length && !hits.length };
}
