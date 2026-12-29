import { useCallback, useState } from 'react';

// יחידות מרחק: מייל ימי (ברירת מחדל), ק"מ, מטר, רגל. קשר = מייל ימי לשעה (לשלבים הבאים).
export const NM = 1852;
export const UNITS = {
  nm: { label: 'מייל ימי', short: 'NM', m: NM, area: 'NM²', decimals: 2 },
  km: { label: 'ק"מ', short: 'ק"מ', m: 1000, area: 'קמ"ר', decimals: 2 },
  m: { label: 'מטר', short: 'מ׳', m: 1, area: 'מ"ר', decimals: 0 },
  ft: { label: 'רגל', short: 'ft', m: 0.3048, area: 'ft²', decimals: 0 },
};
export const KNOT_MS = NM / 3600;

export const toUnit = (meters, unit) => meters / UNITS[unit].m;
export const fromUnit = (value, unit) => value * UNITS[unit].m;
export const areaToUnit = (m2, unit) => m2 / UNITS[unit].m ** 2;

/** מספר באנגלית (tabular), עם הפרדת אלפים ומספר ספרות לפי היחידה */
export const fmt = (n, decimals = 2) => n.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
export const formatDistance = (m, unit) => ({ value: fmt(toUnit(m, unit), UNITS[unit].decimals), unit: UNITS[unit].short });
export const formatArea = (m2, unit) => ({ value: fmt(areaToUnit(m2, unit), UNITS[unit].decimals), unit: UNITS[unit].area });
export const formatBearing = (d) => `${Math.round(d)}°`;

/** שעות הפלגה במרחק נתון (מטרים) ובמהירות נתונה (קשר = מייל ימי לשעה) */
export const travelHours = (m, knots) => (knots > 0 ? m / (knots * NM) : Infinity);

/** משך בעברית בלי אפסים מיותרים: "1 יום, 14 שעות", "5 שעות, 12 דקות", "40 דקות" */
export function formatDuration(hours) {
  if (!Number.isFinite(hours)) return '—';
  const t = Math.round(hours * 60);
  const d = Math.floor(t / 1440);
  const h = Math.floor((t % 1440) / 60);
  const m = t % 60;
  const part = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const parts = d ? [part(d, 'יום', 'ימים'), h && part(h, 'שעה', 'שעות')] : [h && part(h, 'שעה', 'שעות'), m && part(m, 'דקה', 'דקות')];
  const out = parts.filter(Boolean);
  return out.length ? out.join(', ') : '0 דקות';
}

/** שדות תאריך ושעה באזור הזמן הנבחר: 'local' (שעון מקומי) או 'utc' */
const parts = (ms, tz) => {
  const d = new Date(ms);
  const u = tz === 'utc';
  return { D: u ? d.getUTCDate() : d.getDate(), M: (u ? d.getUTCMonth() : d.getMonth()) + 1, Y: u ? d.getUTCFullYear() : d.getFullYear(), h: u ? d.getUTCHours() : d.getHours(), m: u ? d.getUTCMinutes() : d.getMinutes() };
};
const p2 = (n) => String(n).padStart(2, '0');

/** שעת הגעה: dd.mm.yyyy HH:mm (שעון מקומי כברירת מחדל, או UTC) */
export function formatEta(ms, tz = 'local') {
  if (!Number.isFinite(ms)) return '—';
  const t = parts(ms, tz);
  return `${p2(t.D)}.${p2(t.M)}.${t.Y} ${p2(t.h)}:${p2(t.m)}`;
}

/** שעת הגעה קצרה לטבלאות: dd.mm HH:mm */
export function formatEtaShort(ms, tz = 'local') {
  if (!Number.isFinite(ms)) return '—';
  const t = parts(ms, tz);
  return `${p2(t.D)}.${p2(t.M)} ${p2(t.h)}:${p2(t.m)}`;
}

/** תווית אזור הזמן שמוצמדת לשעת הגעה */
export const zoneLabel = (tz) => (tz === 'utc' ? 'UTC' : 'מקומי');

/** ערך לשדה datetime-local (YYYY-MM-DDTHH:mm) באזור הזמן הנבחר */
export function toInputValue(ms, tz = 'local') {
  const t = parts(ms, tz);
  return `${t.Y}-${p2(t.M)}-${p2(t.D)}T${p2(t.h)}:${p2(t.m)}`;
}

/** ההפך: ערך datetime-local שנקרא באזור הזמן הנבחר -> ms. NaN אם לא תקין */
export function fromInputValue(str, tz = 'local') {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str ?? '')) return NaN;
  return tz === 'utc' ? Date.parse(`${str}:00Z`) : new Date(`${str}:00`).getTime();
}

const KEY = 'sea-map-unit';
const read = () => {
  try {
    const v = localStorage.getItem(KEY);
    return v in UNITS ? v : 'nm';
  } catch {
    return 'nm';
  }
};

/** בורר יחידות, נשמר ב-localStorage */
export function useUnit() {
  const [unit, set] = useState(read);
  const setUnit = useCallback((u) => {
    set(u);
    try {
      localStorage.setItem(KEY, u);
    } catch {
      /* אין localStorage */
    }
  }, []);
  return [unit, setUnit];
}

/** תווית זמן לעצירה במפה: dd.MM HH:mm, ועם שנה רק אם היא שונה משנת היציאה (באזור הזמן הנבחר) */
export function formatStopTime(ms, departMs, tz = 'local') {
  if (!Number.isFinite(ms)) return '—';
  return parts(ms, tz).Y === parts(departMs, tz).Y ? formatEtaShort(ms, tz) : formatEta(ms, tz);
}
