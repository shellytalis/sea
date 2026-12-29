import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Hexagon, Layers, Mountain, Radius, Route, Ruler, ScanSearch, Target, Timer, X } from 'lucide-react';
import Button from '../../ui/Button';
import { Ltr, Mono, Num } from '../../ui/Ltr';
import IconButton from '../../ui/IconButton';
import ToolColumn from '../../ui/ToolColumn';
import ToolOverflow from './ToolOverflow';
import { splitTools } from '../../map/toolOverflow';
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
  { id: 'time', label: 'חישוב זמנים', icon: Timer }, // קיצור לכלי הכללי, עם הכלי הפעיל כמוצא (שלב 13)
];

/** סרגל כלים כלליים, אנכי, מעוגן מתחת לכפתור "כלי מפה" שבאשכול העליון. אייקון ותווית גלויה (ToolColumn, משותף עם פקד "מצב"). */
export function GeneralToolbar({ active, onPick, canClear, onClear }) {
  const items = GENERAL_TOOLS.map((t) => ({ ...t, pressed: active === t.id, onClick: () => onPick(t.id) }));
  if (canClear) items.push({ id: 'clear', label: 'נקה הכול', icon: X, className: 'mt-clear', onClick: onClear });
  return <ToolColumn as="nav" label="כלי מפה" items={items} />;
}
const LIMIT_TEXT = `אפשר לבחור עד ${MAX_VESSELS} כלים. הסירי כלי כדי להוסיף`;

/**
 * בורר הכלים (שלבים 6ב ו-6ה): כפתור 32px (ריבוע צבע, שם הכלי הפעיל, חץ) ורשימה עם ניווט מקלדת מלא. שורה ראשונה "ALL VESSELS"
 * (הכלים חלים על כל הסט), ואחריה כלי הסט בלבד: ריבוע צבע, שם ו-×. תוכן הכלים באנגלית ולכן הכפתור והשורות משמאל לימין.
 * IMO לא מוצג: רק בטולטיפ של השורה (ריחוף ומקלדת) וב-aria-label. אין דרך להוסיף כלי מהבורר (מוסיפים במפה, בחיפוש או בכתובת).
 * הכלי הפעיל מסומן ברקע, בפס בקצה ההתחלה וב-aria-current, לא בצבע בלבד.
 */
function VesselPicker({ vessels, activeId, colors, mode, onSelectAll, onFocus, onRemove, onClear }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [tipOn, setTipOn] = useState(false); // טולטיפ IMO: בריחוף על שורה או בניווט מקלדת
  const btn = useRef(null);
  const box = useRef(null);
  const tip = useRef(null);
  const listId = useId();
  const all = mode === 'all';
  const active = vessels.find((v) => v.id === activeId) ?? vessels[0];
  const options = [{ key: 'all' }, ...vessels.map((v) => ({ key: v.id, v }))];
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', down);
    return () => document.removeEventListener('mousedown', down);
  }, [open]);
  const openList = () => { setHi(all ? 0 : Math.max(0, options.findIndex((o) => o.key === activeId))); setTipOn(false); setOpen(true); };
  const tipVessel = open && tipOn ? options[hi]?.v : null;
  // הטולטיפ יושב מחוץ לאזור הגלילה (כדי שלא ייחתך), מימין לרשימה ובגובה השורה
  useLayoutEffect(() => {
    if (!open || !options[hi]) return;
    const row = document.getElementById(`${listId}-${options[hi].key}`);
    row?.scrollIntoView({ block: 'nearest' });
    if (row && tip.current) tip.current.style.top = `${row.offsetTop - row.parentElement.scrollTop + row.offsetHeight / 2}px`;
  }, [open, hi, tipOn, options.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { setOpen(false); btn.current?.focus(); };
  const choose = (o) => {
    if (!o) return;
    if (o.v) onFocus(o.v.id); else onSelectAll();
    close();
  };
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setTipOn(true); setHi((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setTipOn(true); setHi((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setTipOn(true); setHi(0); }
    else if (e.key === 'End') { e.preventDefault(); setTipOn(true); setHi(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[hi]); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const o = options[hi]; if (o?.v) { onRemove(o.v.id); setHi((i) => Math.max(0, i - 1)); } }
  };
  if (!active) return null;
  return (
    <div className="mt-setdd" ref={box}>
      <button ref={btn} type="button" dir="ltr" className="mt-setbtn" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-label={`בורר כלים. נבחר: ${all ? 'ALL VESSELS' : active.name}`}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openList(); } }}>
        {all ? (
          <><Layers size={16} aria-hidden="true" /><span className="mt-setname">ALL VESSELS</span></>
        ) : (
          <><VesselTag index={colors[active.id] ?? 0} /><Ltr className="mt-setname">{active.name}</Ltr></>
        )}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="mt-vpop mt-setpop">
          <ul id={listId} className="mt-setlist" role="listbox" aria-label="כלים בסט" tabIndex={0} aria-activedescendant={options[hi] ? `${listId}-${options[hi].key}` : undefined}
            onKeyDown={key} onMouseLeave={() => setTipOn(false)} onScroll={() => setTipOn(false)} ref={(el) => { if (el && !el.contains(document.activeElement)) el.focus(); }}>
            {options.map((o, i) => {
              const selected = o.v ? !all && o.v.id === activeId : all;
              return (
                <li key={o.key} id={`${listId}-${o.key}`} dir="ltr" role="option" aria-selected={selected} aria-current={selected || undefined}
                  aria-label={o.v ? `${o.v.name}, IMO ${o.v.imo}` : 'ALL VESSELS'}
                  className={`mt-setrow${i === hi ? ' hi' : ''}${selected ? ' on' : ''}${o.v ? '' : ' all'}`} onMouseEnter={() => { setHi(i); setTipOn(true); }} onClick={() => choose(o)}>
                  {o.v ? (
                    <>
                      <VesselTag index={colors[o.v.id] ?? 0} />
                      <Ltr className="mt-setrow-name">{o.v.name}</Ltr>
                      <button type="button" tabIndex={-1} className="mt-setrow-x" aria-label={`הסר ${o.v.name} מהסט`} onClick={(e) => { e.stopPropagation(); onRemove(o.v.id); }}>
                        <X size={16} aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <>
                      <Layers size={20} aria-hidden="true" />
                      <span className="mt-setrow-name">ALL VESSELS</span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {tipVessel && <span ref={tip} role="tooltip" className="mt-settip" dir="ltr">IMO {tipVessel.imo}</span>}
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
export function RangePopover({ range, onApply, onCancel, presets = PRESETS, maxDays = 30, title = 'טווח תאריכים למסלול', className = '', applyLabel = 'החל', onClear = null, clearDisabled = false, footnote = null, embedded = false, blockReason = null }) {
  const now = Date.now();
  const [draft, setDraft] = useState({ from: range.from, to: range.to, preset: range.preset ?? null });
  const [field, setField] = useState('from');
  const [calOpen, setCalOpen] = useState(false); // embedded (דף הרשימות): לוח השנה נפתח רק במיקוד בשדה תאריך
  const [view, setView] = useState(() => { const d = new Date(range.from); return { y: d.getFullYear(), m: d.getMonth() }; });
  const box = useRef(null);
  const err = validateRange(draft.from, draft.to, now, maxDays);
  useEffect(() => {
    if (embedded) return undefined; // במעטפת ActionPopover: Esc, לחיצה מחוץ וסגירה שייכים למעטפת
    const down = (e) => { if (!box.current?.contains(e.target)) onCancel(); };
    const esc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', esc, true); };
  }, [onCancel, embedded]);
  const today = startOfDay(now);
  const cells = monthCells(view.y, view.m);
  const step = (d) => setView((v) => { const n = new Date(v.y, v.m + d, 1); return { y: n.getFullYear(), m: n.getMonth() }; });
  const pickDay = (day) => {
    setDraft((x) => ({ ...x, [field]: combine(day, fmtTime(x[field])), preset: null }));
    if (field === 'from') setField('to');
    setCalOpen(false);
  };
  const setTime = (f, hhmm) => setDraft((x) => ({ ...x, [f]: combine(startOfDay(x[f]), hhmm), preset: null }));
  const lo = startOfDay(draft.from);
  const hi = startOfDay(draft.to);
  // embedded (דף הרשימות): קביעות 24 שעות / 7 / 30 ימים + "מותאם", שדות בשורה אחת, שורת עזר ושגיאה
  const EMB = [{ hours: 24, label: '24 שעות' }, { hours: 168, label: '7 ימים' }, { hours: 720, label: '30 ימים' }];
  const custom = !EMB.some((p) => p.hours === draft.preset);
  const dur = draft.to - draft.from;
  const helper = !Number.isFinite(dur) || dur <= 0 ? '' : dur < 864e5 ? `${Math.max(1, Math.round(dur / 36e5))} שעות` : `${Math.round(dur / 864e5)} ימים`;
  const focusField = (f) => box.current?.querySelector(`[data-rfield="${f}"]`)?.focus();
  const apply = () => {
    if (embedded && err) { focusField(draft.from >= draft.to || draft.to > now ? 'to' : 'from'); return; }
    onApply(draft.preset ? { preset: draft.preset } : { from: draft.from, to: draft.to });
  };
  const openDay = (f) => { setField(f); setCalOpen(true); const d = new Date(draft[f]); setView({ y: d.getFullYear(), m: d.getMonth() }); };
  if (embedded) {
    return (
      <div className={`mt-rangebody ${className}`.trim()} ref={box}>
        <div className="mt-presets" role="group" aria-label="קיצורים">
          {EMB.map((p) => (
            <button key={p.hours} type="button" aria-pressed={draft.preset === p.hours} className={draft.preset === p.hours ? 'active' : ''}
              onClick={() => { setDraft({ from: now - p.hours * 3600e3, to: now, preset: p.hours }); const d = new Date(now - p.hours * 3600e3); setView({ y: d.getFullYear(), m: d.getMonth() }); setCalOpen(false); }}>
              {p.label}
            </button>
          ))}
          <button type="button" aria-pressed={custom} className={custom ? 'active' : ''} onClick={() => { setDraft((x) => ({ ...x, preset: null })); focusField('from'); }}>מותאם</button>
        </div>
        <div className="mt-rgrid">
          {[['from', 'מ-'], ['to', 'עד']].map(([f, label]) => (
            <Fragment key={f}>
              <span className="mt-rlabel">{label}</span>
              <button type="button" data-rfield={f} className={`ui-input mt-datefield${field === f && calOpen ? ' on' : ''}`} aria-label={`תאריך, ${label}`} aria-expanded={calOpen && field === f}
                onFocus={() => { if (!(calOpen && field === f)) openDay(f); }} onClick={() => openDay(f)}>
                <Num>{fmtDayYear(draft[f])}</Num>
                <Calendar size={16} aria-hidden="true" />
              </button>
              <input type="time" className="ui-input" aria-label={`שעה, ${label}`} value={fmtTime(draft[f])} onChange={(e) => e.target.value && setTime(f, e.target.value)} />
            </Fragment>
          ))}
        </div>
        {calOpen && (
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
        )}
        {err ? <p className="mt-field-error mt-rhelp" role="alert">{err}</p> : <p className="mt-rhelp mt-rhelp-ok">{helper ? `${helper} · עד ${maxDays} ימים בבחירה` : ''}</p>}
        <div className="mt-popfoot">
          <Button variant="primary" size="sm" onClick={apply}>{applyLabel}</Button>
          {onClear && <Button variant="text" size="sm" className="mt-clear" disabled={clearDisabled} onClick={onClear}>נקה</Button>}
        </div>
        {footnote}
      </div>
    );
  }
  return (
    <div className={embedded ? `mt-rangebody ${className}`.trim() : `mt-vpop mt-rangepop ${className}`.trim()} ref={box} role={embedded ? undefined : 'dialog'} aria-label={embedded ? undefined : title}
      onKeyDown={embedded ? undefined : (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } }}>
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
            <button type="button" className="mt-rfield-day" aria-pressed={field === f} onClick={() => { setField(f); setCalOpen(true); const d = new Date(draft[f]); setView({ y: d.getFullYear(), m: d.getMonth() }); }}>
              <span className="mt-readout-label">{label}</span>
              <Num>{fmtDayYear(draft[f])}</Num>
            </button>
            <input type="time" className="ui-input sm" aria-label={`שעה, ${label}`} value={fmtTime(draft[f])} onChange={(e) => e.target.value && setTime(f, e.target.value)} />
          </div>
        ))}
      </div>
      {(!embedded || calOpen) && <div className="mt-cal">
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
      </div>}
      {err && <p className="mt-field-error" role="alert">{err}</p>}
      {/* blockReason: סיבה חיצונית שבגללה אי אפשר להחיל (למשל דף "רשימות": אין רשימה נבחרת או שהיא ריקה) */}
      {!err && blockReason && <p className="mt-field-note" role="status">{blockReason}</p>}
      <div className="mt-popfoot">
        <Button variant="primary" size="sm" disabled={!!err || !!blockReason} onClick={() => onApply(draft.preset ? { preset: draft.preset } : { from: draft.from, to: draft.to })}>{applyLabel}</Button>
        {!embedded && <Button size="sm" onClick={onCancel}>ביטול</Button>}
        {onClear && <Button variant="text" size="sm" className="mt-clear" disabled={clearDisabled} onClick={onClear}>נקה</Button>}
      </div>
      {footnote}
    </div>
  );
}

/**
 * סרגל כלי שיט בשתי שורות: [בורר הכלים, כולל "כל הכלים"] [טווח תאריכים], ומתחתיהן השכבות.
 * מעוגן בתחתית, מימין לסרגל הכללי (בצד ה-start שלו), ו-× בקצה השורה התחתונה מנקה את הסט.
 */
export function VesselBar({ vessels, activeId, colors, mode, limitHit, onSelectAll, onFocus, onRemove, onClear, range, onRange, toolStates, openTool, onTool, canTime = true }) {
  const [pop, setPop] = useState(null);
  const activeVi = vessels.some((v) => v.id === activeId) ? colors[activeId] ?? 0 : null;
  const { visible, overflow } = splitTools(VESSEL_TOOLS);
  const pressedOf = (s) => (s === 'on' ? true : s === 'part' ? 'mixed' : false);
  return (
    // הפס העליון בצבע הכלי הפעיל (vi-N); "כל הכלים" או בלי כלי פעיל: ניטרלי (--map-panel-accent-neutral)
    <section className={`mt-vbar${mode === 'single' && activeVi != null ? ` vi-${activeVi}` : ''}`} aria-label="סט כלי שיט וכלים">
      <div className="mt-vrow">
        <VesselPicker vessels={vessels} activeId={activeId} colors={colors} mode={mode}
          onSelectAll={onSelectAll} onFocus={onFocus} onRemove={onRemove} onClear={onClear} />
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
          {visible.map((t) => (
            <IconButton key={t.id} icon={t.icon} label={t.label} className={`mt-vtool${openTool === t.id ? ' active' : ''}`} pressed={pressedOf(toolStates[t.id])}
              tooltip={toolStates[t.id] === 'part' ? `${t.label} (פעיל בחלק מהכלים)` : t.label} onClick={() => onTool(t.id)}
              disabled={t.id === 'time' && !canTime} disabledReason="בחר כלי פעיל כדי לחשב זמנים" />
          ))}
          <ToolOverflow items={overflow.map((t) => ({ ...t, pressed: pressedOf(toolStates[t.id]) }))} onPick={onTool} />
        </div>
        <span className="mt-sep mt-vclose-sep" aria-hidden="true" />
        <IconButton icon={X} label="נקה את הסט" className="mt-vclose" onClick={onClear} />
      </div>
      {/* מגבלת 10: הודעת טקסט קבועה בתוך אזור הכלים (לא toast ולא על המפה), מוכרזת */}
      <p className="mt-vlimit" role="status" aria-live="polite">{limitHit ? LIMIT_TEXT : ''}</p>
    </section>
  );
}
