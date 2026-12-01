import { useEffect, useRef, useState } from 'react';
import { CircleHelp, Clock, SlidersHorizontal, Wrench } from 'lucide-react';
import IconButton from '../../ui/IconButton';

/** מצבי המפה (שלב 6ג, משוריין: הבחירה משנה רק את אייקון הכפתור; אין עדיין התנהגות) */
export const MAP_MODES = [
  { id: 'now', label: 'עכשיו', icon: Clock },
  { id: 'slider', label: 'סליידר', icon: SlidersHorizontal },
];

/** "מצב": הכפתור מציג את אייקון המצב הנוכחי; לחיצה פותחת פקד segmented צמוד עם שתי אפשרויות, ובחירה סוגרת אותו */
function ModeButton() {
  const [mode, setMode] = useState('now');
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const btn = useRef(null);
  const cur = MAP_MODES.find((m) => m.id === mode);
  useEffect(() => {
    if (!open) return undefined;
    box.current?.querySelector('[role=radio][aria-checked=true]')?.focus();
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);
  const close = () => { setOpen(false); btn.current?.focus(); };
  const choose = (id) => { setMode(id); close(); };
  const key = (e) => {
    const radios = [...e.currentTarget.querySelectorAll('[role=radio]')];
    const i = radios.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); radios[(i + 1) % radios.length]?.focus(); } // שתי אפשרויות: כל חץ עובר לשנייה
    else if (e.key === 'Tab') setOpen(false);
  };
  return (
    <div className="mt-mode" ref={box}>
      <IconButton buttonRef={btn} icon={cur.icon} label={`מצב: ${cur.label}`} data-cluster="mode" aria-haspopup="true" aria-expanded={open} pressed={open} onClick={() => setOpen((v) => !v)} />
      {open && (
        <div className="mt-popmenu mt-seg mt-modepop" role="radiogroup" aria-label="מצב המפה" onKeyDown={key}>
          {MAP_MODES.map((m) => {
            const Icon = m.icon;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} aria-current={mode === m.id || undefined} tabIndex={mode === m.id ? 0 : -1} className={mode === m.id ? 'active' : ''} onClick={() => choose(m.id)}>
                <Icon size={16} aria-hidden="true" />{m.label}
              </button>
            );
          })}
        </div>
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
