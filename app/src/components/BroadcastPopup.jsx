import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Minus, X, Crosshair } from 'lucide-react';
import IconButton from '../ui/IconButton';
import { Ltr, Mono, Num } from '../ui/Ltr';

/**
 * חלון "נתוני שידור" (שלב 8): חלון צף מעל המפה. תצוגה בלבד: השדות, סדרם ומקורם כמו ב-VesselDrawer.
 * מבנה: כותרת (שם LTR, מזעור, סגירה) | שורת "נתוני שידור" עם "התמקד במפה" | רשימה שטוחה עם גלילה פנימית.
 * rows: [תווית, ערך] לפי הסדר; השורה עם link (מסלול) היא קישור: IMO הוא הדרך היחידה לדף הכלי.
 * מזעור: אין היום התנהגות כזו באפליקציה, לכן הכפתור מוצג כמושבת עד שתוגדר (לא ממציאים).
 */
export default function BroadcastPopup({ name, rows, onClose, onFocusMap, className = '' }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <section className={`bp${className ? ` ${className}` : ''}`} role="dialog" aria-label="נתוני שידור">
      <header className="bp-head">
        <h2 className="bp-name"><Ltr>{name}</Ltr></h2>
        <div className="bp-actions">
          <IconButton icon={Minus} label="מזער" disabled disabledReason="מצב מזעור טרם הוגדר" side="bottom" align="end" />
          <IconButton icon={X} label="סגור" side="bottom" align="end" onClick={onClose} />
        </div>
      </header>
      <div className="bp-bar">
        <IconButton icon={Crosshair} label="התמקד במפה" tooltip="התמקד במפה" side="bottom" align="start" onClick={onFocusMap} />
        <h3 className="bp-title">נתוני שידור</h3>
      </div>
      <dl className="bp-list" tabIndex={0} aria-label="שדות נתוני שידור">
        {rows.map(([label, value, link]) => (
          <div className="bp-row" key={label}>
            <dt>{label}</dt>
            <dd>{link ? <Link to={link} className="bp-link"><Mono>{value}</Mono></Link> : value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** השדות של כלי, בסדר שהוצג עד היום ב-VesselDrawer (בלי קיבוץ ובלי תגיות) */
export const vesselBroadcastRows = (v) => [
  ['IMO', v.imo, `/vessels/${v.id}`],
  ['MMSI', <Mono>{v.mmsi}</Mono>],
  ['סימן קריאה', <Mono>{v.callSign}</Mono>],
  ['מיקום', <Num>{`${v.lat.toFixed(3)}, ${v.lon.toFixed(3)}`}</Num>],
  ['מהירות', <Num>{`${v.speed} kn`}</Num>],
  ['כיוון', <Num>{`${v.course}°`}</Num>],
  ['יעד', <Ltr>{v.destination}</Ltr>],
  ['קליטה אחרונה', <Num>{v.lastReceived}</Num>],
];
