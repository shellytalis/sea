// ייצוא רשימה (שלב 12ה): תוכן CSV והרשימה להעתקה. טהור, בלי דפדפן (נבדק ב-lists.test.js).
import { textCell } from '../area/csv.js';

export const LIST_CSV_COLUMNS = ['שם', 'IMO', 'MMSI', 'דגל', 'סוג כלי', 'הערה'];
const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** CSV של כל כלי הרשימה (לא רק המסונן). notes: { [vesselId]: הערה }. UTF-8 עם BOM כדי שאקסל יפתח עברית; MMSI כטקסט כדי לשמור אפסים מובילים */
export function buildListCsv(vessels, notes = {}) {
  const rows = vessels.map((v) => [q(v.name), q(v.imo), textCell(v.mmsi), q(v.flag), q(v.type), q(notes[v.id] ?? '')]);
  return '\uFEFF' + [LIST_CSV_COLUMNS.map(q), ...rows].map((r) => r.join(',')).join('\r\n');
}

/** מספרי IMO להעתקה: אחד בכל שורה */
export function imoLines(vessels) {
  return vessels.map((v) => v.imo).filter(Boolean).join('\n');
}

/** שם קובץ בטוח לפי שם הרשימה */
export function csvFileName(name) {
  const safe = String(name ?? '').replace(/[\\/:*?"<>|]/g, '').trim() || 'רשימה';
  return `${safe}.csv`;
}
