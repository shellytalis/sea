import { useEffect, useRef, useState } from 'react';
import { CircleHelp, Clock, SlidersHorizontal, Wrench } from 'lucide-react';
import IconButton from '../../ui/IconButton';
import ToolColumn from '../../ui/ToolColumn';

/** מצבי המפה (שלב 6ג, משוריין: הבחירה משנה רק את אייקון הכפתור; אין עדיין התנהגות) */
export const MAP_MODES = [
  { id: 'now', label: 'עכשיו', icon: Clock },
  { id: 'slider', label: 'סליידר', icon: SlidersHorizontal },
];

/** "מצב": הכפתור מציג את אייקון המצב הנוכחי; לחיצה פותחת מתחתיו טור (אותה תבנית כמו סרגל כלי המפה) עם שתי אפשרויות, ובחירה סוגרת אותו */
function ModeButton() {
  const [mode, setMode] = useState('now');
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const btn = useRef(null);
  const cur = MAP_MODES.find((m) => m.id === mode);
  useEffect(() => {
    if (!open) return undefined;
    box.current?.querySelector('.mt-modepop [aria-pressed=true]')?.focus();
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);
  const close = () => { setOpen(false); btn.current?.focus(); };
  const choose = (id) => { setMode(id); close(); };
  const key = (e) => {
    const items = [...e.currentTarget.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); }
  };
  // Tab עובר בין הפריטים כרגיל; הפקד נסגר כשהפוקוס יוצא ממנו
  const blur = (e) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget)) setOpen(false); };
  return (
    <div className="mt-mode" ref={box} onBlur={blur}>
      <IconButton buttonRef={btn} icon={cur.icon} label={`מצב: ${cur.label}`} data-cluster="mode" aria-haspopup="true" aria-expanded={open} pressed={open} onClick={() => setOpen((v) => !v)} />
      {open && (
        <ToolColumn className="mt-popmenu mt-modepop" role="group" label="מצב המפה" onKeyDown={key}
          items={MAP_MODES.map((m) => ({ ...m, pressed: mode === m.id, onClick: () => choose(m.id) }))} />
      )}
    </div>
  );
}

/**
 * אשכול הכפתורים העליון, ליד החיפוש (שלב 6ג), בסדר: מצב, כלי מפה, מדריך (המדריך אחרון). כולם IconButton באותו גודל.
 * "כלי מפה" לחוץ כשהסרגל האנכי פתוח. "מדריך" משוריין (עוד בלי פעולה).
 */
export default function MapCluster({ toolsOpen, onToggleTools }) {
  return (
    <div className="mt-cluster" role="group" aria-label="פקדי מפה">
      <span className="mt-sep" aria-hidden="true" />
      <div className="mt-cluster-box">
      <ModeButton />
      <IconButton icon={Wrench} label="כלי מפה" data-cluster="tools" pressed={toolsOpen} onClick={onToggleTools} />
      <IconButton icon={CircleHelp} label="מדריך משתמש של המפה" tooltip="מדריך משתמש של המפה (בקרוב)" data-cluster="guide" />
      </div>
    </div>
  );
}
