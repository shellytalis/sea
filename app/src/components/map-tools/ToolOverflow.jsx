import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import IconButton from '../../ui/IconButton';

/** תפריט "⋯" לכלים שמעבר ל-5 (שלב 6ג). לא מוצג כשאין עודפים. items: [{ id, label, icon, pressed }] */
export default function ToolOverflow({ items, onPick, side = 'bottom' }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const btn = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    box.current?.querySelector('[role^=menuitem]')?.focus();
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);
  if (!items.length) return null;
  const close = () => { setOpen(false); btn.current?.focus(); };
  const key = (e) => {
    const list = [...box.current.querySelectorAll('[role^=menuitem]')];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); list[e.key === 'Home' ? 0 : list.length - 1]?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
  };
  return (
    <div className="mt-more" ref={box}>
      <IconButton buttonRef={btn} icon={MoreHorizontal} label="כלים נוספים" side={side} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} />
      {open && (
        <div className="mt-popmenu mt-moremenu" role="menu" aria-label="כלים נוספים" onKeyDown={key}>
          {items.map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} type="button" role="menuitemcheckbox" aria-checked={t.pressed ?? false} tabIndex={-1} className="mt-menuitem" onClick={() => { onPick(t.id); close(); }}>
                <Icon size={16} aria-hidden="true" />{t.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
