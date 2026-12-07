// דגלי תכונה של "חקירת שטח" (שלב 11, מדרגה א'). כל דגל מוגדר כאן ומתקבל גם כ-prop ב-AreaPanel, כדי שבדיקות יפעילו אותו.

/** הלשונית "כלים בשטח": כבויה בינתיים (מנוטרלת עם tooltip "בקרוב"). הקוד שלה (TerrainList, TerrainControls) נשאר */
export const NOW_TAB_ENABLED = false;

/** בחירת טווח התאריכים: כבויה בינתיים. הטווח נשאר ברירת המחדל של ההוק (DEFAULT_RANGE_DAYS) */
export const RANGE_EDITABLE = false;

/** דגל הדגמה מהכתובת, לבדיקות דפדפן (כמו ?area=cap): ?areaOn=now,range מפעיל את הלשונית ואת בורר הטווח בלי לשנות את הדגלים */
const demoOn = (name) => typeof location !== 'undefined' && (new URLSearchParams(location.search).get('areaOn') ?? '').split(',').includes(name);
export const nowTabOn = () => NOW_TAB_ENABLED || demoOn('now');
export const rangeEditableOn = () => RANGE_EDITABLE || demoOn('range');