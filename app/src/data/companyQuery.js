// מצב חיפוש החברות ב-URL: מסננים, מיון, עימוד, עמודות גלויות והחברה הנבחרת.
import { EMPTY_QUERY, hasParams } from './companies.js';

const splitList = (s) => (s ? s.split('|').filter(Boolean) : []);

/** @param {URLSearchParams} p */
export function parseQuery(p) {
  const num = (k) => { const n = parseInt(p.get(k) ?? '', 10); return Number.isFinite(n) && n >= 0 ? n : null; };
  return {
    name: p.get('name') ?? '',
    country: p.get('country') ?? '',
    city: p.get('city') ?? '',
    // rel = סוגי הקשר (שלב 10); 'types' ישן נקרא כ-rel לתאימות לאחור לקישורים שמורים
    rel: splitList(p.get('rel') ?? p.get('types')),
    fleet: [num('fmin'), num('fmax')],
  };
}

/** @returns {Record<string,string>} רק פרמטרים לא-ברירת-מחדל */
export function queryToParams(q) {
  const out = {};
  if (q.name.trim()) out.name = q.name.trim();
  if (q.country) out.country = q.country;
  if (q.city) out.city = q.city;
  if (q.rel.length) out.rel = q.rel.join('|');
  if (q.fleet[0] !== null) out.fmin = String(q.fleet[0]);
  if (q.fleet[1] !== null) out.fmax = String(q.fleet[1]);
  return out;
}

export function parseView(p) {
  const [id, dir] = (p.get('sort') ?? '').split('.');
  return {
    sort: id && (dir === 'asc' || dir === 'desc') ? { id, dir } : null,
    page: Math.max(0, (parseInt(p.get('page') ?? '1', 10) || 1) - 1),
    size: [10, 25, 50].includes(+p.get('size')) ? +p.get('size') : 25,
    hidden: p.get('hide') ? p.get('hide').split(',') : [],
    selected: p.get('sel') ?? null,
  };
}

export { EMPTY_QUERY, hasParams };
