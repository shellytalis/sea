/**
 * כפתור "חיפוש מתקדם" בכותרת (שלב 7ב): מתחת לרוחב הזה התווית לא נכנסת בלי להצר את השעון ואת שורת האייקונים,
 * והכפתור מתכווץ לאייקון בלבד (tooltip ו-aria-label). נקודת המעבר היא הקבוע היחיד; נמדד שב-1366 התווית מוצגת.
 */
export const ADVANCED_SEARCH_COMPACT_BELOW = 1200;
export const ADVANCED_SEARCH_LABEL = 'חיפוש מתקדם';

/** @param {boolean} compact @returns {{ showText: boolean, ariaLabel?: string, tooltip?: string }} */
export function advancedSearchView(compact) {
  // עם תווית גלויה השם הנגיש הוא הטקסט עצמו (בלי aria-label) ובלי tooltip; באייקון בלבד שניהם נחוצים
  return compact ? { showText: false, ariaLabel: ADVANCED_SEARCH_LABEL, tooltip: ADVANCED_SEARCH_LABEL } : { showText: true };
}
