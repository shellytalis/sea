/**
 * חישוב תפריט הצד הראשי (שלב 7א): כמה יעדים גלויים ומה עובר ל"עוד". פונקציות טהורות, בלי DOM.
 * items: [{ id, group }] לפי הסדר. הגבהים בפיקסלים (נמדדים מה-DOM ב-NavRail).
 */
export const MAX_VISIBLE_NAV = 8;

/**
 * @template {{ id: string, group?: string }} T
 * @param {{ items: T[], available: number, itemH: number, moreH?: number, sepH?: number, max?: number, activeId?: string }} p
 * @returns {{ visible: T[], overflow: T[], separators: boolean, moreActive: boolean }}
 *  separators: קו מפריד בין קבוצות, רק כשכל היעדים (ולכן כל הקבוצות) גלויים. moreActive: הפריט הפעיל נמצא ב"עוד".
 */
export function layoutRail({ items, available, itemH, moreH = itemH, sepH = 1, max = MAX_VISIBLE_NAV, activeId }) {
  const gaps = Math.max(0, new Set(items.map((i) => i.group)).size - 1);
  if (items.length <= max && items.length * itemH + gaps * sepH <= available) {
    return { visible: items, overflow: [], separators: gaps > 0, moreActive: false };
  }
  // לא הכול נכנס: "עוד" תופס שורה, ובלי קווים מפרידים (הקבוצות לא גלויות במלואן)
  const fit = Math.max(0, Math.min(max, Math.floor((available - moreH) / itemH)));
  if (fit >= items.length) return { visible: items, overflow: [], separators: false, moreActive: false };
  const visible = items.slice(0, fit);
  const overflow = items.slice(fit);
  return { visible, overflow, separators: false, moreActive: overflow.some((i) => i.id === activeId) };
}

/** האינדקסים שלפניהם יש קו מפריד (תחילת קבוצה חדשה) */
export function breaksBefore(items) {
  return items.flatMap((it, i) => (i > 0 && it.group !== items[i - 1].group ? [i] : []));
}
