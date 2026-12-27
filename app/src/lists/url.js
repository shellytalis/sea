// מצב דף "רשימות" ב-URL, ובחירת הכלים שמציירים להם מסלול (שלב 12). פונקציות טהורות.
//   ?list=<שם>            הרשימה הנבחרת (חייבת להתקיים)
//   &from=&to=            טווח בגבולות מוחלטים (ms), רק אחרי "הצג"; ערך לא תקין נזרק בשקט
import { HOUR, validateRange } from '../map/range.js';
import { MAX_VESSELS } from '../state/vesselColors.js';

export const MAX_DAYS = 30;
export const TRACK_LIMIT = MAX_VESSELS;

/** @returns {{ list: string|null, range: {from:number,to:number}|null }} */
export function parseListsParams(search, names, now = Date.now()) {
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  const rawList = p.get('list');
  const list = rawList && names.includes(rawList) ? rawList : null;
  let range = null;
  const f = p.get('from');
  const t = p.get('to');
  if (list && f != null && t != null && /^\d+$/.test(f) && /^\d+$/.test(t)) {
    const from = Number(f);
    const to = Number(t);
    if (!validateRange(from, to, now, MAX_DAYS)) range = { from, to };
  }
  return { list, range };
}

/** פרמטרים לכתובת. טווח בלי רשימה לא נכתב */
export function buildListsParams({ list, range }) {
  const p = new URLSearchParams();
  if (!list) return p;
  p.set('list', list);
  if (range) { p.set('from', String(Math.round(range.from))); p.set('to', String(Math.round(range.to))); }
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
