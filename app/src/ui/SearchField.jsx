import { useEffect, useState } from 'react';

/**
 * שדה חיפוש עם ערך מקומי: העדכון (onChange) מתעכב 250ms, כדי שהקלדה מהירה לא תאבד תווים (כמו בדף מודלי ה-AI).
 * שינוי של value מבחוץ (למשל ניקוי החיפוש) מחליף את הטקסט המקומי.
 */
export default function SearchField({ value, onChange, label, placeholder, className = '' }) {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setText(value); } // שינוי מבחוץ (ניקוי, ניווט) גובר על מה שהוקלד
  useEffect(() => {
    if (text === value) return undefined;
    const t = setTimeout(() => onChange(text), 250);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input type="search" className={`ui-input ${className}`.trim()} aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />;
}
