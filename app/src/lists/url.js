// מצב דף "רשימות" ב-URL (שלב 12ב) ובחירת הכלים שמציירים להם מסלול. פונקציות טהורות.
//   ?folder=<id>            תיקייה (רמה 2)
//   &list=<id>              רשימה (רמה 3); רשימה תקפה מגדירה גם את התיקייה שלה
//   &q=                     חיפוש כללי בכל הרמות: תיקיות / רשימות / כלים
//   &vq=                    חיפוש כלי בתוך הרשימה (רמה 3, שלב 12ט): מסנן את הטבלה ופותח את מגירת החיפוש
//   &sort=<עמודה>.<asc|desc>  מיון הטבלה (רמה 3)
//   &sel=<מזהה כלי>         כלי מודגש (רמה 3)
//   &from=&to=              טווח במילישניות, רק אחרי "הצג" (רמה 3); ערך לא תקין נזרק בשקט
// מזהה שלא קיים או תיקייה שנמחקה: חוזרים בשקט לרמה הגבוהה שתקפה.
import { HOUR, validateRange } from '../map/range.js';
import { MAX_VESSELS } from '../state/vesselColors.js';

export const MAX_DAYS = 30;
export const TRACK_LIMIT = MAX_VESSELS;
export const SORT_IDS = ['name', 'imo', 'flag', 'type', 'last'];
const Q_MAX = 100;

/** @returns {{ level: 1|2|3, folderId: string|null, listId: string|null, q: string, sort: {id:string,dir:'asc'|'desc'}|null, selId: string|null, range: {from:number,to:number}|null }} */
export function parseListsParams(search, state, now = Date.now()) {
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  const list = state.lists.find((l) => l.id === p.get('list'));
  const folder = list ? state.folders.find((f) => f.id === list.folderId) : state.folders.find((f) => f.id === p.get('folder'));
  const folderId = folder?.id ?? null;
  const listId = folder && list ? list.id : null;
  const level = listId ? 3 : folderId ? 2 : 1;
  const q = (p.get('q') ?? '').slice(0, Q_MAX);
  const vq = level === 3 ? (p.get('vq') ?? '').slice(0, Q_MAX) : '';
  const [sid, dir] = (p.get('sort') ?? '').split('.');
  const sort = level === 3 && SORT_IDS.includes(sid) && (dir === 'asc' || dir === 'desc') ? { id: sid, dir } : null;
  const sel = p.get('sel');
  const selId = level === 3 && sel && list.ids.includes(sel) ? sel : null;
  let range = null;
  const f = p.get('from');
  const t = p.get('to');
  if (level === 3 && f != null && t != null && /^\d+$/.test(f) && /^\d+$/.test(t)) {
    const from = Number(f);
    const to = Number(t);
    if (!validateRange(from, to, now, MAX_DAYS)) range = { from, to };
  }
  return { level, folderId, listId, q, vq, sort, selId, range };
}

/** פרמטרים לכתובת. שדות שאינם שייכים לרמה לא נכתבים; list כותב גם את folder (קריאות) */
export function buildListsParams({ folderId = null, listId = null, q = '', vq = '', sort = null, selId = null, range = null }, state) {
  const p = new URLSearchParams();
  // רשימה שנוצרה הרגע אולי עוד לא במצב שהועבר: אז folderId מהקורא
  const folder = state.lists.find((l) => l.id === listId)?.folderId ?? folderId;
  if (folder) p.set('folder', folder);
  if (listId) p.set('list', listId);
  if (q) p.set('q', q);
  if (listId) {
    if (vq) p.set('vq', vq);
    if (sort) p.set('sort', `${sort.id}.${sort.dir}`);
    if (selId) p.set('sel', selId);
    if (range) { p.set('from', String(Math.round(range.from))); p.set('to', String(Math.round(range.to))); }
  }
  return p;
}

/** כלי עם מיקום ומהירות: רק לו אפשר לצייר מסלול דמה */
export const hasTrackData = (v) => !!v && Number.isFinite(v.lat) && Number.isFinite(v.lon) && Number.isFinite(v.speed);

/**
 * מסלולים ל-10 הכלים הראשונים ברשימה. הצבע (vi) לפי המיקום ברשימה.
 * tracked: כלים שמציירים להם; noData: מהעשרה הראשונים, בלי מיקום או מהירות; over: כמה כלים בסוף הרשימה לא מקבלים מסלול.
 */
export function planTracks(vessels) {
  const first = vessels.slice(0, TRACK_LIMIT);
  const tracked = [];
  const noData = [];
  first.forEach((v, vi) => (hasTrackData(v) ? tracked : noData).push({ vessel: v, vi }));
  return { tracked, noData, over: Math.max(0, vessels.length - TRACK_LIMIT) };
}

export const rangeHours = (range) => (range.to - range.from) / HOUR;
