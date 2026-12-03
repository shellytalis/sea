import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import { Tooltip } from '../ui/Badges';
import Button from '../ui/Button';
import { MAX_VISIBLE_NAV, breaksBefore, layoutRail } from '../nav/railLayout';

/**
 * תפריט הצד הראשי (שלב 7א). מספר היעדים הגלויים נקבע לפי הגובה האמיתי (ResizeObserver): מה שלא נכנס עובר לפריט "עוד"
 * בתחתית, שפותח תפריט צף עם אייקון ותווית מלאה. בלי גלילה. מצב כיווץ לאייקונים: מחוץ לתכולה.
 */
export default function NavRail({ items, pathname }) {
  const rail = useRef(null);
  const moreBtn = useRef(null);
  const menu = useRef(null);
  const [dims, setDims] = useState(null); // { available, itemH }
  const [open, setOpen] = useState(false);
  const activeId = items.find((n) => n.match(pathname))?.id;

  useLayoutEffect(() => {
    const el = rail.current;
    const measure = () => {
      const probe = el.querySelector('.rail-item');
      const itemH = probe ? probe.getBoundingClientRect().height : 0;
      const available = el.clientHeight;
      setDims((d) => (d && d.available === available && (d.itemH === itemH || !itemH) ? d : { available, itemH: itemH || d?.itemH || 64 }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length]);

  const { visible, overflow, separators, moreActive } = dims
    ? layoutRail({ items, available: dims.available, itemH: dims.itemH, activeId })
    : { visible: items.slice(0, MAX_VISIBLE_NAV), overflow: items.slice(MAX_VISIBLE_NAV), separators: false, moreActive: false };
  const breaks = separators ? new Set(breaksBefore(visible)) : new Set();

  // התפריט הצף נסגר בניווט, בלחיצה בחוץ ובשינוי מספר ה"עוד" (כשאין עוד עודפים)
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => { if (!overflow.length) setOpen(false); }, [overflow.length]);
  useEffect(() => {
    if (!open) return undefined;
    (menu.current?.querySelector('[aria-current=page]') ?? menu.current?.querySelector('[role=menuitem]'))?.focus();
    const down = (e) => { if (!menu.current?.contains(e.target) && !moreBtn.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);

  const close = () => { setOpen(false); moreBtn.current?.focus(); };
  const key = (e) => {
    const list = [...menu.current.querySelectorAll('[role=menuitem]')];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus(); }
    else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); list[e.key === 'Home' ? 0 : list.length - 1]?.focus(); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <nav className="rail" aria-label="ניווט ראשי" ref={rail}>
      {visible.map((n, i) => {
        const on = n.id === activeId;
        const btn = (
          <Button as={Link} to={n.to} variant="rail" active={on} aria-current={on ? 'page' : undefined} aria-label={n.label} className="rail-item"
            icon={<n.icon size={20} aria-hidden="true" />}><span className="rail-label">{n.short ?? n.label}</span></Button>
        );
        return (
          <Fragment key={n.id}>
            {breaks.has(i) && <div className="rail-sep" role="separator" />}
            {n.short ? <Tooltip text={n.label} side>{btn}</Tooltip> : btn}
          </Fragment>
        );
      })}
      {overflow.length > 0 && (
        <div className="rail-more">
          <Button ref={moreBtn} variant="rail" active={moreActive} className="rail-item" aria-haspopup="menu" aria-expanded={open}
            aria-label={moreActive ? 'עוד, כולל הדף הנוכחי' : 'עוד'} onClick={() => setOpen((v) => !v)}
            icon={<MoreHorizontal size={20} aria-hidden="true" />}><span className="rail-label">עוד</span></Button>
          {open && (
            <div className="rail-menu" role="menu" aria-label="יעדים נוספים" ref={menu} onKeyDown={key}>
              {overflow.map((n) => {
                const on = n.id === activeId;
                return (
                  <Link key={n.id} to={n.to} role="menuitem" tabIndex={-1} aria-current={on ? 'page' : undefined} className={`rail-menuitem${on ? ' active' : ''}`} onClick={() => setOpen(false)}>
                    <n.icon size={20} aria-hidden="true" />{n.label}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
