import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import Button from './Button';

/**
 * מגירה מוטמעת אחידה (דף "רשימות", שלב 12ט): פס בתוך זרימת הדף מתחת לכותרת המקטע; הטבלה יורדת ולא מוסתרת.
 * לא חלון: role=group בלי aria-modal ובלי לכידת Tab. אנטומיה: כותרת h4 (+ שורה משנית) ו-X, גוף, שורת פעולות (כפתור ראשי בהתחלה, ופעולה מנקה בקצה).
 * Esc או X סוגרים; הפוקוס חוזר למפעיל אצל הקורא (onClose). פוקוס אוטומטי לשדה הראשון בפתיחה.
 */
export default function InlinePanel({ id, title, subtitle, onClose, actions, className = '', children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current?.querySelector('[data-autofocus], .ip-body input:not([type=hidden]), .ip-body textarea, .ip-body button');
    el?.focus({ preventScroll: true });
    if (el?.matches('[data-select]')) el.select();
  }, []);
  // Esc סוגר גם כשהפוקוס יצא מהמגירה (למשל על אייקון בכותרת); עורכים פנימיים שמטפלים ב-Esc מבטלים את האירוע לפני כן. לא כשיש דיאלוג פתוח
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.ui-dialog')) { e.preventDefault(); closeRef.current(); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  return (
    <div ref={ref} id={id} className={`ip ${className}`.trim()} role="group" aria-labelledby={`${id}-t`}>
      <div className="ip-head">
        <div className="ip-titles">
          <h4 id={`${id}-t`}>{title}</h4>
          {subtitle && <span className="ip-sub" title={typeof subtitle === 'string' ? subtitle : undefined}>{subtitle}</span>}
        </div>
        <Button variant="icon" size="sm" aria-label="סגירה" title="סגירה" onClick={onClose}><X size={16} aria-hidden="true" /></Button>
      </div>
      <div className="ip-body">{children}</div>
      {actions && <div className="ip-actions">{actions}</div>}
    </div>
  );
}
