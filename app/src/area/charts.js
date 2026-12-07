// גרפים של "חקירת שטח" (שלב 11, מדרגה א'): פונקציה טהורה אחת, לפי הפעילות הנבחרת (כל האירועים שלה, לא רק המוצגים).
// אותו קלט, אותה תוצאה (BR-09): בלי שעון ובלי אקראי. now משמש רק כשאין range.to.
import { fmtDay } from '../map/range.js';

export const CHART_KINDS = [
  { id: 'time', label: 'זמן (שבועות)' },
  { id: 'hour', label: 'שעה ביום' },
  { id: 'flag', label: 'דגל' },
  { id: 'type', label: 'סוג כלי שיט' },
];

export const WEEK = 7 * 86400e3;
/** כמה קטגוריות עצמאיות בגרף דגל / סוג, לפני "אחר" */
export const TOP_N = 5;
export const OTHER = 'אחר';
export const UNKNOWN = 'לא ידוע';

const p2 = (n) => String(n).padStart(2, '0');

/** דליי שבוע (7 ימים) מ-range.from, הדלי האחרון חלקי. הספירה לפי e.start (BR-02) */
function byWeek(events, range, now) {
  const to = range.to ?? now;
  const n = Math.max(1, Math.ceil((to - range.from) / WEEK));
  const counts = new Array(n).fill(0);
  for (const e of events) {
    if (e.start < range.from || e.start > to) continue;
    counts[Math.min(n - 1, Math.floor((e.start - range.from) / WEEK))]++;
  }
  return counts.map((count, i) => ({
    key: `w${i}`,
    label: fmtDay(range.from + i * WEEK),
    count,
    partial: i === n - 1 && (to - range.from) % WEEK !== 0,
  }));
}

/** 24 דליים לפי שעת ההתחלה, באזור הזמן המקומי של התצוגה (אותו אחד ש-fmtTime משתמש בו: getHours) */
function byHour(events) {
  const counts = new Array(24).fill(0);
  for (const e of events) counts[new Date(e.start).getHours()]++;
  return counts.map((count, h) => ({ key: `h${p2(h)}`, label: p2(h), count, axis: h % 6 === 0 }));
}

/** קטגוריות לפי כלי באירוע (במפגש STS נספרים שני הכלים): חמש הנפוצות, "אחר", ו"לא ידוע" תמיד אחרונה */
function byVesselField(events, field) {
  const map = new Map();
  let unknown = 0;
  for (const e of events) {
    for (const v of e.vessel2 ? [e.vessel, e.vessel2] : [e.vessel]) {
      const val = v?.[field];
      if (val == null || val === '') unknown++;
      else map.set(val, (map.get(val) ?? 0) + 1);
    }
  }
  const sorted = [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const buckets = sorted.slice(0, TOP_N).map(([label, count]) => ({ key: `${field}:${label}`, label, count }));
  const rest = sorted.slice(TOP_N).reduce((s, [, c]) => s + c, 0);
  if (rest > 0) buckets.push({ key: 'other', label: OTHER, count: rest, other: true });
  if (unknown > 0) buckets.push({ key: 'unknown', label: UNKNOWN, count: unknown, other: true });
  return buckets;
}

/**
 * @param {'time'|'hour'|'flag'|'type'} kind
 * @param {object[]} events  כל אירועי הפעילות הנבחרת
 * @param {{from: number, to: number}} range
 * @param {number} [now]
 * @returns {{orientation: 'vertical'|'horizontal', buckets: {key: string, label: string, count: number}[]}}
 */
export function buildChart(kind, events, range, now = Date.now()) {
  if (kind === 'hour') return { orientation: 'vertical', buckets: byHour(events) };
  if (kind === 'flag') return { orientation: 'horizontal', buckets: byVesselField(events, 'flag') };
  if (kind === 'type') return { orientation: 'horizontal', buckets: byVesselField(events, 'type') };
  return { orientation: 'vertical', buckets: byWeek(events, range, now) };
}

/** ביחידה: "N אירועים" בגרפי זמן, "N כלים" בדגל / סוג */
export const bucketText = (kind, count) => (kind === 'flag' || kind === 'type' ? `${count} ${count === 1 ? 'כלי' : 'כלים'}` : `${count} ${count === 1 ? 'אירוע' : 'אירועים'}`);
