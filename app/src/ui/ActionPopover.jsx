import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import Button from './Button';

/**
 * חלון צף אחיד לפעולות שמתחילות מכותרת מקטע (דף "רשימות", שלב 12ח): יצירה, שינוי שם, הוספת כלים, טווח תאריכים.
 * מעוגן מתחת ל-anchorEl (כותרת המקטע או שורה), ברוחב המכיל פחות --space-2 מכל צד, בלי scrim. הורה ממוקם (position: relative) הוא מכיל החלון.
 * אנטומיה: כותרת h4 + X, גוף, שורת פעולות (actions). לא מודאלי: dialog בלי aria-modal; Tab נשאר בתוכו עד הסגירה.
 * סגירה: Esc, X או לחיצה מחוץ לחלון (חוץ מהמפעיל עצמו, שסוגר בלחיצה חוזרת). הפוקוס חוזר למפעיל אצל הקורא (onClose).
 * ה-fade מוגדר ב-CSS (120ms, מכבד prefers-reduced-motion).
 */
export default function ActionPopover({ anchorEl, openerRef, title, subtitle, onClose, actions, className = '', children }) {
  const ref = useRef(null);
  const id = useId();
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  const [pos, setPos] = useState({ top: 0, max: 0 });

  // מיקום: מתחת לעוגן, גובה מקסימלי = מה שנשאר במכיל
  useLayoutEffect(() => {
    const place = () => {
      const host = ref.current?.offsetParent;
      if (!host || !anchorEl) return;
      const h = host.getBoundingClientRect();
      const a = anchorEl.getBoundingClientRect();
      const top = a.bottom - h.top;
      setPos({ top, max: Math.max(h.height - top - 8, 160) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchorEl]);

  // פוקוס אוטומטי לשדה הראשון
  useEffect(() => {
    const first = ref.current?.querySelector('[data-autofocus], input:not([type=hidden]), textarea, select, .ap-body button, .ap-actions button');
    first?.focus();
    if (first?.matches('input[data-select]')) first.select();
  }, []);

  useEffect(() => {
    const down = (e) => {
      if (ref.current?.contains(e.target) || openerRef?.current?.contains(e.target)) return;
      closeRef.current();
    };
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !ref.current?.contains(document.activeElement)) return;
      const f = [...ref.current.querySelectorAll('button:not([disabled]), input, select, textarea, [tabindex="0"]')].filter((x) => x.offsetParent !== null && x.tabIndex >= 0);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      const next = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
      e.preventDefault();
      f[next].focus();
    };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key, true);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true); };
  }, [openerRef]);

  return (
    <div ref={ref} className={`ap ${className}`.trim()} role="dialog" aria-labelledby={`${id}-t`} style={{ top: pos.top, maxHeight: pos.max }}>
      <div className="ap-head">
        <div className="ap-titles">
          <h4 id={`${id}-t`}>{title}</h4>
          {subtitle && <span className="ap-sub" title={typeof subtitle === 'string' ? subtitle : undefined}>{subtitle}</span>}
        </div>
        <Button variant="icon" size="sm" aria-label="סגירה" title="סגירה" onClick={() => closeRef.current()}><X size={16} aria-hidden="true" /></Button>
      </div>
      <div className="ap-body">{children}</div>
      {actions && <div className="ap-actions">{actions}</div>}
    </div>
  );
}
