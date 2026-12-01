// צבעי הכלים בסט (שלב 6א): עד 10 כלים, לכל אחד צבע (אינדקס 0..9, הטוקנים --map-vessel-1..10) ומספר 1..10 בתג ובמקרא.
// כלי חדש מקבל את הצבע הפנוי הנמוך ביותר; הסרה משחררת אותו; צבע של כלי בסט לא משתנה. פונקציות טהורות.
export const MAX_VESSELS = 10;

/** @param {Set<number>} usedSet אינדקסים תפוסים. @returns {number|null} האינדקס הפנוי הנמוך ביותר, או null אם הכול תפוס */
export function allocateColor(usedSet) {
  for (let i = 0; i < MAX_VESSELS; i++) if (!usedSet.has(i)) return i;
  return null;
}

/** @param {{ids: string[], colors: Record<string, number>}} s @returns מצב חדש עם הכלי, או s עצמו אם כבר בסט או הסט מלא */
export function addVessel(s, id) {
  if (s.ids.includes(id) || s.ids.length >= MAX_VESSELS) return s;
  const ci = allocateColor(new Set(s.ids.map((i) => s.colors[i])));
  return { ...s, ids: [...s.ids, id], colors: { ...s.colors, [id]: ci } };
}

/** מסיר כלי ומשחרר את הצבע שלו */
export function removeVessel(s, id) {
  if (!s.ids.includes(id)) return s;
  const { [id]: _freed, ...colors } = s.colors;
  return { ...s, ids: s.ids.filter((i) => i !== id), colors };
}

/** סדר התצוגה (מקרא, רשימות): לפי מספר הכלי */
export const byColor = (colors) => (a, b) => (colors[a] ?? 0) - (colors[b] ?? 0);
