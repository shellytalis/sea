import { useEffect, useId, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Hexagon, Layers, Mountain, Navigation, Radius, Route, Ruler, ScanSearch, Target, Timer, X } from 'lucide-react';
import Button from '../../ui/Button';
import { Shape } from '../../ui/Badges';
import { Ltr, Mono, Num } from '../../ui/Ltr';
import VesselTag from '../../ui/VesselTag';
import { MAX_VESSELS } from '../../state/vesselColors';
import { PRESETS, combine, fmtDayYear, fmtTime, monthCells, rangeLabel, startOfDay, validateRange } from '../../map/range';

/** הכלים הכלליים: זמינים תמיד. "חקירת שטח" = ניתוח אזור (פוליגון, טווח תאריכים, פעילויות) */
export const GENERAL_TOOLS = [
  { id: 'distance', label: 'מרחק', icon: Ruler },
  { id: 'radius', label: 'רדיוס חופשי', icon: Radius },
  { id: 'area', label: 'שטח', icon: Hexagon },
  { id: 'height', label: 'גובה', icon: Mountain },
  { id: 'terrain', label: 'חקירת שטח', icon: ScanSearch },
  { id: 'time', label: 'חישוב זמנים', icon: Timer },
];

/** שכבות כלי השיט: אפשר להפעיל במקביל */
export const VESSEL_TOOLS = [
  { id: 'prox', label: 'מעגלי קרבה', icon: Target },
  { id: 'route', label: 'מסלול', icon: Route },
  { id: 'arrival', label: 'חישוב הגעה', icon: Navigation },
];

/** סרגל כלים כלליים, אנכי בקצה ה-end של המפה. תוויות גלויות, בלי tooltip. */
export function GeneralToolbar({ active, onPick, canClear, onClear }) {
  return (
    <nav className="mt-bar" aria-label="כלי מפה">
      {GENERAL_TOOLS.map((t) => {
        const Icon = t.icon;
        return (
          <button key={t.id} type="button" className={`mt-tool${active === t.id ? ' active' : ''}`} aria-pressed={active === t.id} onClick={() => onPick(t.id)}>
            <Icon size={20} aria-hidden="true" />
            <span className="mt-tool-label">{t.label}</span>
          </button>
        );
      })}
      {canClear && (
        <button type="button" className="mt-tool mt-clear" onClick={onClear}>
          <X size={20} aria-hidden="true" />
          <span className="mt-tool-label">נקה הכול</span>
        </button>
      )}
    </nav>
  );
}

const LIMIT_TEXT = `אפשר לבחור עד ${MAX_VESSELS} כלים`;

/**
 * בורר הכלים (שלב 6א): כפתור 32px ורשימה עם ניווט מקלדת מלא. שורה ראשונה "כל הכלים" (בלי צבע ומספר; הכלים חלים על כל הסט),
 * אחריה כלי הסט לפי מספרם (בחירה = כלי בודד), ואחריהם כלים להוספה. בסט מלא (10) שורות ההוספה מושבתות עם הסבר טקסטואלי מוכרז.
 */
function VesselPicker({ vessels, others, activeId, colors, mode, fullHits, onSelectAll, onFocus, onAdd, onRemove, onClear }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const btn = useRef(null);
  const box = useRef(null);
  const seenHits = useRef(fullHits);
  const listId = useId();
  const all = mode === 'all';
  const full = vessels.length >= MAX_VESSELS;
  const active = vessels.find((v) => v.id === activeId) ?? vessels[0];
  const options = [{ key: 'all', type: 'all' }, ...vessels.map((v) => ({ key: v.id, type: 'set', v })), ...others.map((v) => ({ key: v.id, type: 'add', v, disabled: full }))];
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);
  // ניסיון להוסיף כלי 11 (מפה, חיפוש, כתובת): הבורר נפתח ומציג את ההסבר, בלי toast
  useEffect(() => { if (fullHits !== seenHits.current) { seenHits.current = fullHits; setOpen(true); } }, [fullHits]);
  const openList = () => { setHi(all ? 0 : Math.max(0, options.findIndex((o) => o.key === activeId))); setOpen(true); };
  const close = () => { setOpen(false); btn.current?.focus(); };
  const choose = (o) => {
    if (!o || o.disabled) return;
    if (o.type === 'all') onSelectAll();
    else if (o.type === 'set') onFocus(o.v.id);
    else onAdd(o.v.id);
    close();
  };
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setHi(0); }
    else if (e.key === 'End') { e.preventDefault(); setHi(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[hi]); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const o = options[hi]; if (o?.type === 'set') { onRemove(o.v.id); setHi((i) => Math.max(0, i - 1)); } }
  };
  if (!active) return null;
  const row = (o, i) => {
    const selected = o.type === 'all' ? all : o.type === 'set' && !all && o.v.id === activeId;
    return (
      <li key={o.key} id={`${listId}-${o.key}`} role="option" aria-selected={selected} aria-disabled={o.disabled || undefined} aria-describedby={o.disabled ? `${listId}-limit` : undefined}
        className={`mt-setrow${i === hi ? ' hi' : ''}${selected ? ' on' : ''}${o.disabled ? ' disabled' : ''}${o.type === 'all' ? ' all' : ''}`} onMouseEnter={() => setHi(i)} onClick={() => choose(o)}>
        {o.type === 'all' ? (
          <>
            <Layers size={20} aria-hidden="true" />
            <span className="mt-setrow-name">כל הכלים</span>
            {selected && <span className="mt-setrow-picked"><Check size={16} aria-hidden="true" />נבחר</span>}
          </>
        ) : (
          <>
            {o.type === 'set' ? <VesselTag index={colors[o.v.id] ?? 0} /> : <span className="mt-swatch empty" aria-hidden="true" />}
            <Shape risk={o.v.risk} />
            <Ltr className="mt-setrow-name">{o.v.name}</Ltr>
            <span className="mt-setrow-imo"><Mono>IMO {o.v.imo}</Mono></span>
            <span className="mt-setrow-check">{selected && <Check size={16} aria-label="נבחר" />}</span>
            {o.type === 'set' && (
              <button type="button" tabIndex={-1} className="mt-setrow-x" aria-label={`הסר ${o.v.name} מהסט`} onClick={(e) => { e.stopPropagation(); onRemove(o.v.id); }}>
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </li>
    );
  };
  return (
    <div className="mt-setdd" ref={box}>
      <button ref={btn} type="button" className="mt-setbtn" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={`בורר כלים, ${vessels.length} כלים בסט. נבחר: ${all ? 'כל הכלים' : `כלי ${(colors[active.id] ?? 0) + 1}, ${active.name}`}`}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openList(); } }}>
        {all ? (
          <><Layers size={16} aria-hidden="true" /><span className="mt-setname">כל הכלים</span></>
        ) : (
          <><VesselTag index={colors[active.id] ?? 0} /><Shape risk={active.risk} /><Ltr className="mt-setname">{active.name}</Ltr></>
        )}
        <span className="mt-setcount"><Num>{vessels.length}</Num></span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="mt-vpop mt-setpop">
          <ul id={listId} className="mt-setlist" role="listbox" aria-label="בחירת כלי" tabIndex={0} aria-activedescendant={options[hi] ? `${listId}-${options[hi].key}` : undefined}
            onKeyDown={key} ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus(); }}>
            {options.slice(0, 1 + vessels.length).map(row)}
            {others.length > 0 && <li role="presentation" className="mt-setgroup">הוספה לסט</li>}
            {options.slice(1 + vessels.length).map((o, i) => row(o, 1 + vessels.length + i))}
          </ul>
          <p id={`${listId}-limit`} className="mt-setlimit" role="status" aria-live="polite">{full ? LIMIT_TEXT : ''}</p>
          <div className="mt-setfoot"><Button variant="text" size="sm" onClick={() => { onClear(); setOpen(false); }}>הסר הכול</Button></div>
        </div>
      )}
    </div>
  );
}
const WEEKDAYS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

/** בורר טווח תאריכים: קיצורים, from/to עם תאריך ושעה, לוח שנה (שבוע מתחיל באחד). "החל" מימין, "ביטול" משמאל */
/**
 * presets/maxDays/title ניתנים להתאמה: סרגל כלי השיט משתמש בברירות המחדל (עד 30 יום), וניתוח אזור ב-7/30/90 ועד 90 יום.
 * className מוסיף מחלקה לעטיפה (ניתוח אזור: מוצג בתוך הפאנל ולא כ-popover צף).
 */
export function RangePopover({ range, onApply, onCancel, presets = PRESETS, maxDays = 30, title = 'טווח תאריכים למסלול', className = '' }) {
  const now = Date.now();
  const [draft, setDraft] = useState({ from: range.from, to: range.to, preset: range.preset ?? null });
  const [field, setField] = useState('from');
  const [view, setView] = useState(() => { const d = new Date(range.from); return { y: d.getFullYear(), m: d.getMonth() }; });
  const box = useRef(null);
  const err = validateRange(draft.from, draft.to, now, maxDays);
  useEffect(() => {
    const down = (e) => { if (!box.current?.contains(e.target)) onCancel(); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', esc, true); };
  }, [onCancel]);
  const today = startOfDay(now);
  const cells = monthCells(view.y, view.m);
  const step = (d) => setView((v) => { const n = new Date(v.y, v.m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  const pickDay = (day) => {
    setDraft((x) => ({ ...x, [field]: combine(day, fmtTime(x[field])), preset: null }));
    if (field === 'from') setField('to');
  };
  const setTime = (f, hhmm) => setDraft((x) => ({ ...x, [f]: combine(startOfDay(x[f]), hhmm), preset: null }));
  const lo = startOfDay(draft.from);
  const hi = startOfDay(draft.to);
  return (
    <div className={`mt-vpop mt-rangepop ${className}`.trim()} ref={box} role="dialog" aria-label={title}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } }}>
      <div className="mt-presets" role="group" aria-label="קיצורים">
        {presets.map((p) => (
          <button key={p.hours} type="button" aria-pressed={draft.preset === p.hours} className={draft.preset === p.hours ? 'active' : ''}
            onClick={() => { setDraft({ from: now - p.hours * 3600e3, to: now, preset: p.hours }); const d = new Date(now - p.hours * 3600e3); setView({ y: d.getFullYear(), m: d.getMonth() }); }}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="mt-fields">
        {[['from', 'מתאריך'], ['to', 'עד תאריך']].map(([f, label]) => (
          <div key={f} className={`mt-rfield${field === f ? ' on' : ''}`}>
            <button type="button" className="mt-rfield-day" aria-pressed={field === f} onClick={() => { setField(f); const d = new Date(draft[f]); setView({ y: d.getFullYear(), m: d.getMonth() }); }}>
              <span className="mt-readout-label">{label}</span>
              <Num>{fmtDayYear(draft[f])}</Num>
            </button>
            <input type="time" className="ui-input sm" aria-label={`שעה, ${label}`} value={fmtTime(draft[f])} onChange={(e) => e.target.value && setTime(f, e.target.value)} />
          </div>
        ))}
      </div>
      <div className="mt-cal">
        <div className="mt-cal-head">
          <Button variant="icon" size="sm" aria-label="החודש הקודם" onClick={() => step(-1)} icon={<ChevronRight size={16} aria-hidden="true" />} />
          <span className="mt-cal-title">{MONTHS[view.m]} <Num>{view.y}</Num></span>
          <Button variant="icon" size="sm" aria-label="החודש הבא" onClick={() => step(1)} icon={<ChevronLeft size={16} aria-hidden="true" />} />
        </div>
        <div className="mt-cal-grid" role="grid" aria-label={`${MONTHS[view.m]} ${view.y}`}>
          {WEEKDAYS.map((d) => <span key={d} className="mt-cal-wd" role="columnheader">{d}</span>)}
          {cells.map((day, i) => (day == null ? <span key={`e${i}`} /> : (
            <button key={day} type="button" role="gridcell" disabled={day > today} aria-label={fmtDayYear(day)} aria-selected={day === lo || day === hi}
              className={`mt-cal-day${day === lo || day === hi ? ' sel' : ''}${day > lo && day < hi ? ' in' : ''}${day === today ? ' today' : ''}`} onClick={() => pickDay(day)}>
              {new Date(day).getDate()}
            </button>
          )))}
        </div>
      </div>
      {err && <p className="mt-field-error" role="alert">{err}</p>}
      <div className="mt-popfoot">
        <Button variant="primary" size="sm" disabled={!!err} onClick={() => onApply(draft.preset ? { preset: draft.preset } : { from: draft.from, to: draft.to })}>החל</Button>
        <Button size="sm" onClick={onCancel}>ביטול</Button>
      </div>
    </div>
  );
}

/**
 * סרגל כלי שיט בשתי שורות: [בורר הכלים, כולל "כל הכלים"] [טווח תאריכים], ומתחתיהן השכבות.
 * מעוגן בתחתית, מימין לסרגל הכללי (בצד ה-start שלו), ו-× בקצה השורה התחתונה מנקה את הסט.
 */
export function VesselBar({ vessels, allVessels, activeId, colors, mode, fullHits, onSelectAll, onFocus, onAdd, onRemove, onClear, range, onRange, toolStates, openTool, onTool }) {
  const [pop, setPop] = useState(null);
  return (
    <section className="mt-vbar" aria-label="סט כלי שיט וכלים">
      <div className="mt-vrow">
        <VesselPicker vessels={vessels} others={allVessels.filter((v) => !vessels.some((s) => s.id === v.id))} activeId={activeId} colors={colors} mode={mode} fullHits={fullHits}
          onSelectAll={onSelectAll} onFocus={onFocus} onAdd={onAdd} onRemove={onRemove} onClear={onClear} />
        <div className="mt-daterange">
          <button type="button" className="mt-datebtn" aria-haspopup="dialog" aria-expanded={pop === 'range'} onClick={() => setPop(pop === 'range' ? null : 'range')}
            aria-label={`טווח תאריכים למסלול: ${rangeLabel(range.from, range.to)}`}>
            <Calendar size={16} aria-hidden="true" />
            <Num>{rangeLabel(range.from, range.to)}</Num>
          </button>
          {pop === 'range' && <RangePopover range={range} onApply={(r) => { onRange(r); setPop(null); }} onCancel={() => setPop(null)} />}
        </div>
      </div>
      <div className="mt-vrow">
        <div className="mt-vtools">
          {VESSEL_TOOLS.map((t) => {
            const Icon = t.icon;
            const st = toolStates[t.id];
            return (
              <button key={t.id} type="button" className={`mt-vtool${openTool === t.id ? ' active' : ''}${st !== 'off' ? ` on ${st}` : ''}`} aria-pressed={st === 'on'}
                aria-label={`${t.label}${st === 'on' ? ', פעיל' : st === 'part' ? ', פעיל בחלק מהכלים' : ''}`} onClick={() => onTool(t.id)}>
                <Icon size={20} aria-hidden="true" />
                <span>{t.label}</span>
                {st !== 'off' && <span className="mt-ondot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <button type="button" className="mt-vclose" aria-label="נקה את הסט" onClick={onClear}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
