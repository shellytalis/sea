import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Calendar, Download, RotateCcw, X } from 'lucide-react';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import { Tooltip } from '../../ui/Badges';
import { EmptyState, ErrorState, TableSkeleton } from '../../ui/States';
import { Ltr, Num } from '../../ui/Ltr';
import { ACTIVITIES, activityById } from '../../area/activities';
import { buildAreaCsv, downloadCsv } from '../../area/csv';
import { nowTabOn, rangeEditableOn } from '../../area/flags';
import { eventDuration, orderVessels, summarizeResult } from '../../area/query';
import { MAX_RANGE_DAYS } from '../../area/thresholds';
import { fmtDay, fmtDayYear, fmtTime, spanLabel } from '../../map/range';
import { formatArea, formatDuration } from '../../map/units';
import { pointsOf } from '../../area/terrainRows';
import { terrainHint, terrainKeyHint } from '../../area/hints';
import { ManualList, ModeSwitch } from './AreaInput';
import ActivityDot from './ActivityDot';
import AreaChart from './AreaChart';
import { RangePopover } from './Toolbars';
import { TerrainControls, TerrainList, coord } from './ToolPanel';

/** קיצורי הטווח של ניתוח אזור (7 / 30 / 90 יום), באותו רכיב בורר כמו בסרגל כלי השיט */
const AREA_PRESETS = [{ hours: 168, label: '7 י׳' }, { hours: 720, label: '30 י׳' }, { hours: 2160, label: '90 י׳' }];
const TABS = [{ id: 'range', label: 'פעילות בשטח' }, { id: 'now', label: 'כלים בשטח' }];
const COLS = [
  { id: 'start', label: 'התחלה' },
  { id: 'vessel', label: 'כלי' },
  { id: 'location', label: 'מיקום' },
  { id: 'duration', label: 'משך' },
  { id: 'source', label: 'מקור' },
];
const TIP_DELAY = 250;

/** משך לתצוגה בטבלה: ממשיך (עם משך עד עכשיו), רגעי (שינוי זהות) או משך רגיל */
export function durationText(e, now) {
  if (e.activity === 'identity') return '—';
  const text = formatDuration(eventDuration(e, now) / 3600e3);
  return e.end == null ? `ממשיך, ${text}` : text;
}

const sortValue = { start: (e) => e.start, vessel: (e) => e.vessel.name, location: (e) => e.lat * 1000 + e.lon, duration: (e, now) => eventDuration(e, now), source: (e) => e.source };

function Legend({ analysis: a }) {
  const loading = a.status === 'loading';
  const move = (e) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, Home: 'first', End: 'last' };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const i = ACTIVITIES.findIndex((x) => x.id === a.activity);
    const next = keys[e.key] === 'first' ? 0 : keys[e.key] === 'last' ? ACTIVITIES.length - 1 : (i + keys[e.key] + ACTIVITIES.length) % ACTIVITIES.length;
    a.pickActivity(ACTIVITIES[next].id);
    e.currentTarget.querySelectorAll('[role=radio]')[next]?.focus();
  };
  return (
    <div className="area-legend" role="radiogroup" aria-label="פעילויות בשטח" aria-busy={loading || undefined} onKeyDown={move}>
      {ACTIVITIES.map((act) => {
        const c = a.result?.counts[act.id];
        const on = a.activity === act.id;
        return (
          <button key={act.id} type="button" role="radio" aria-checked={on} tabIndex={(a.activity ?? ACTIVITIES[0].id) === act.id ? 0 : -1} className={`area-act${on ? ' on' : ''}`} onClick={() => a.pickActivity(act.id)}>
            <ActivityDot id={act.id} />
            <span className="area-act-name">{act.label}</span>
            {loading || c == null ? <span className="area-act-skel" aria-hidden="true" />
              : c === 'not-covered' ? <span className="area-act-count unchecked">לא נבדק</span>
                : <Num className="area-act-count">{c}</Num>}
          </button>
        );
      })}
    </div>
  );
}

/** שורת סיכום מתחת לרשימה: סך הפעילויות וכלי שיט (כל כלי נספר פעם אחת) בשטח ובטווח (פעילות "לא נבדק" לא נכללת). קבועה לכל הטווח ולא תלויה בבחירה */
function Totals({ analysis: a }) {
  const s = useMemo(() => (a.result ? summarizeResult(a.result) : null), [a.result]);
  if (a.status === 'loading' || !s) return <p className="area-totals" aria-hidden="true"><span className="area-act-skel" /></p>;
  return (
    <p className="area-totals">
      סה״כ <Num>{s.activities.toLocaleString('en')}</Num> {s.activities === 1 ? 'פעילות' : 'פעילויות'} · <Num>{s.vessels.toLocaleString('en')}</Num> כלי שיט
    </p>
  );
}

function EventsTable({ analysis: a, now, onSelect }) {
  const [sort, setSort] = useState({ key: 'start', dir: 'desc' });
  const rows = useMemo(() => {
    const get = sortValue[sort.key];
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...a.shown.shown].sort((x, y) => {
      const vx = get(x, now);
      const vy = get(y, now);
      return sign * (typeof vx === 'string' ? vx.localeCompare(vy) : vx - vy) || (x.id < y.id ? -1 : 1);
    });
  }, [a.shown, sort, now]);
  useEffect(() => { if (a.selId) document.querySelector(`[data-eid="${a.selId}"]`)?.scrollIntoView({ block: 'nearest' }); }, [a.selId]);
  const toggle = (id) => setSort((s) => (s.key === id ? { key: id, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: id, dir: id === 'start' || id === 'duration' ? 'desc' : 'asc' }));
  return (
    <div className="area-results">
      {a.shown.limited && (
        <p className="mt-note area-limit" role="status">
          מוצגים האירועים החדשים ביותר. כדי לראות את השאר, צמצם את השטח או את הטווח. ייצוא CSV כולל את כולם.
        </p>
      )}
      <table className="area-table" aria-label={`אירועי ${activityById(a.activity)?.label ?? ''}`}>
        <thead>
          <tr>
            {COLS.map((c) => (
              <th key={c.id} scope="col" aria-sort={sort.key === c.id ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" onClick={() => toggle(c.id)}>
                  {c.label}
                  {sort.key === c.id && (sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} data-eid={e.id} tabIndex={0} aria-selected={a.selId === e.id} className={`area-row${a.selId === e.id ? ' sel' : ''}`}
              onClick={() => onSelect(e.id)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(e.id); } }}>
              <td><Num>{fmtDay(e.start)} {fmtTime(e.start)}</Num></td>
              <td>{orderVessels(e).map((v, i) => <span key={v.id}>{i > 0 && ' ↔ '}<Ltr className="cell-name">{v.name}</Ltr></span>)}</td>
              <td className="area-loc"><Ltr>{coord([e.lon, e.lat])}</Ltr></td>
              <td>{durationText(e, now)}</td>
              <td>{e.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * פאנל "חקירת שטח" (ניתוח אזור, שלב 11 מדרגה א'). אחרי סגירת פוליגון: עטיפה אחת `.area-layout` עם שלושה כרטיסים,
 * חלון ראשי (כותרת, לשוניות, טווח, גרף), כרטיס רשימת פעילויות וכרטיס טבלה. הכול פר פעילות נבחרת, חוץ מהסיכום.
 * כל המצב (טווח, פעילות נבחרת, לשונית, סוג גרף) חי ב-useAreaAnalysis. nowTabEnabled / rangeEditable: דגלים מ-area/flags.js, גם כ-props לבדיקות.
 */
export default function AreaPanel({ analysis: a, polygon, committed, notice, unit, onClose, onClear, ts, dispatch, inputMode, setInputMode, onShow, hits, watch, onAddToList, onPickVessel, onSelectEvent, nowTabEnabled = nowTabOn(), rangeEditable = rangeEditableOn() }) {
  const [pop, setPop] = useState(false);
  const [now] = useState(() => Date.now());
  const tabs = useRef(null);
  const layout = committed && a.tab === 'range';

  const count = a.result?.counts[a.activity];
  const canExport = a.status === 'ready' && typeof count === 'number' && count > 0;
  const act = activityById(a.activity);
  const blocked = a.status === 'error' || a.status === 'too-large'; // רק בחלון הראשי, במקום הגרף: בלי כרטיסי רשימה וטבלה

  const enabledTabs = TABS.filter((t) => t.id !== 'now' || nowTabEnabled);
  const tabKey = (e) => {
    const i = enabledTabs.findIndex((t) => t.id === a.tab);
    const next = e.key === 'ArrowLeft' ? i + 1 : e.key === 'ArrowRight' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? enabledTabs.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = enabledTabs[(next + enabledTabs.length) % enabledTabs.length];
    a.setTab(t.id);
    tabs.current?.querySelector(`#area-tab-${t.id}`)?.focus();
  };

  // שלב 5ה: בזמן שרטוט (פוליגון לא סגור) הפאנל כולל כותרת, בורר אופן קלט, ובדקירה שורת הנחיה אחת בתוך החלון (לפי מספר הנקודות)
  // ורמז מקלדת נפרד מנקודה אחת; בהזנה ידנית בלי ההנחיה (הרשימה ו"הצגה על המפה"). אחרי סגירה אין בורר, ואין עריכת נקודות: "בחר שטח מחדש".
  const pointCount = pointsOf(ts).length;
  let body;
  if (!committed) {
    body = (
      <>
        <ModeSwitch mode={inputMode} onChange={setInputMode} />
        {inputMode === 'click' ? (
          <div className="area-hint" aria-live="polite">
            <p className="area-hint-text">{terrainHint(pointCount)}</p>
            <p className="area-hint-key">{terrainKeyHint(pointCount)}</p>
          </div>
        ) : <ManualList ts={ts} dispatch={dispatch} onShow={onShow} />}
        {notice && <p className="mt-field-error" role="alert">{notice}</p>}
      </>
    );
  } else {
    const rangeBtn = (
      <button type="button" className="mt-datebtn" disabled={!rangeEditable} aria-haspopup={rangeEditable ? 'dialog' : undefined} aria-expanded={rangeEditable ? pop : undefined}
        onMouseDown={(e) => e.stopPropagation()} onClick={() => setPop((v) => !v)}
        aria-label={`טווח תאריכים לניתוח: ${fmtDayYear(a.range.from)} עד ${fmtDayYear(a.range.to)}`}>
        <Calendar size={16} aria-hidden="true" />
        <Num>{fmtDayYear(a.range.from)} – {fmtDayYear(a.range.to)}</Num>
        <span className="mt-note">{spanLabel((a.range.to - a.range.from) / 3600e3)}</span>
      </button>
    );
    body = (
      <>
        <div className="ui-tablist area-tabs" role="tablist" aria-label="תצוגות חקירת שטח" ref={tabs} onKeyDown={tabKey}>
          {TABS.map((t) => {
            const off = t.id === 'now' && !nowTabEnabled;
            const btn = (
              <button key={t.id} id={`area-tab-${t.id}`} role="tab" type="button" aria-selected={a.tab === t.id} aria-controls="area-tabpanel" disabled={off} aria-disabled={off || undefined}
                tabIndex={a.tab === t.id ? 0 : -1} onClick={() => a.setTab(t.id)}>{t.label}</button>
            );
            return off ? <Tooltip key={t.id} text="בקרוב" delay={TIP_DELAY}>{btn}</Tooltip> : btn;
          })}
        </div>
        <div id="area-tabpanel" role="tabpanel" aria-labelledby={`area-tab-${a.tab}`} className="area-tabpanel">
          {a.tab === 'now' ? <TerrainList hits={hits} onPickVessel={onPickVessel} /> : (
            <>
              <div className="area-range">
                {rangeEditable ? rangeBtn : <Tooltip text="בחירת טווח תהיה זמינה בהמשך" delay={TIP_DELAY}>{rangeBtn}</Tooltip>}
                {rangeEditable && pop && (
                  <RangePopover className="area-rangepop" range={{ from: a.range.from, to: a.range.to, preset: null }} presets={AREA_PRESETS} maxDays={MAX_RANGE_DAYS} title="טווח תאריכים לניתוח אזור"
                    onApply={(r) => { a.applyRange(r); setPop(false); }} onCancel={() => setPop(false)} />
                )}
              </div>
              {notice && <p className="mt-field-error" role="alert">{notice}</p>}
              {a.status === 'error' ? (
                <ErrorState title="לא הצלחנו לטעון את הפעילויות" onRetry={a.retry}>הפוליגון נשמר. אפשר לנסות שוב.</ErrorState>
              ) : a.status === 'too-large' ? (
                <EmptyState title="השטח גדול מדי לניתוח">
                  <span>השטח המרבי לניתוח הוא <Num>{formatArea(a.maxAreaKm2 * 1e6, unit).value} {formatArea(a.maxAreaKm2 * 1e6, unit).unit}</Num>. הקטן את הפוליגון: גרור קודקודים פנימה.</span>
                </EmptyState>
              ) : <AreaChart analysis={a} now={now} />}
            </>
          )}
        </div>
      </>
    );
  }

  // "נקה" עבר לכותרת כ"בחר שטח מחדש" (מוצג רק אחרי סגירת פוליגון), ו"ייצוא CSV" עבר לכותרת כרטיס הטבלה. נשאר רק פוטר "כלים בשטח" (מנוטרלת בדגל)
  const footer = committed && a.tab === 'now' ? <TerrainControls hits={hits} watch={watch} onAddToList={onAddToList} /> : null;
  const actions = (
    <>
      {committed && (
        <>
          <span className="area-reset"><Tooltip text="מנקה את השטח שנבחר וחוזר לסימון שטח" delay={TIP_DELAY}>
            <Button variant="text" size="sm" icon={<RotateCcw size={16} aria-hidden="true" />} onClick={onClear}>בחר שטח מחדש</Button>
          </Tooltip></span>
          <span className="area-head-sep" aria-hidden="true" />
        </>
      )}
      <Button variant="icon" size="sm" aria-label="סגירת הכלי" onClick={onClose} icon={<X size={16} aria-hidden="true" />} />
    </>
  );
  const main = (
    <Panel id="mt-panel" title="חקירת שטח" className={`mt-panel area-panel${layout ? ' wide' : ''}`} actions={actions} footer={footer}>
      {body}
    </Panel>
  );
  if (!layout) return main;

  return (
    <div className={`area-layout${blocked ? ' solo' : ''}`}>
      {main}
      {!blocked && (
        <>
          <Panel id="area-list" title="פעילויות" flush className="area-box area-list-box">
            <Legend analysis={a} />
            <Totals analysis={a} />
          </Panel>
          <Panel id="area-table" title={<>טבלת פעילות{act && <span className="area-table-act"><span aria-hidden="true">·</span><ActivityDot id={act.id} /><span className="area-table-act-name">{act.label}</span></span>}</>} flush className="area-box area-table-box"
            actions={(
              <Button size="sm" icon={<Download size={16} aria-hidden="true" />} disabled={!canExport} aria-label={act ? `ייצוא CSV: ${act.label}` : undefined}
                onClick={() => downloadCsv(buildAreaCsv({ polygon, range: a.range, activity: a.activity, events: a.list }), 'area-activities.csv')}>ייצוא CSV</Button>
            )}>
            <div role="status" aria-live="polite" className="area-status">
              {a.status === 'loading' ? (
                <div className="area-loading"><TableSkeleton rows={5} cols={5} /></div>
              ) : a.status === 'ready' && count === 'not-covered' ? (
                <EmptyState title="לא נבדק">
                  <span>{a.result.coverage[a.activity]?.source ?? 'המקור'} לא מכסה את השטח או את הטווח שנבחרו, ולכן אין תוצאה. זה לא אומר שאין אירועים.</span>
                </EmptyState>
              ) : a.status === 'ready' && count === 0 ? (
                <EmptyState title="אין אירועים בשטח ובטווח">
                  <span>{activityById(a.activity)?.label}: לא נמצאו אירועים. נסה להרחיב את הטווח או את השטח.</span>
                </EmptyState>
              ) : a.status === 'ready' ? (
                <EventsTable analysis={a} now={now} onSelect={onSelectEvent} />
              ) : null}
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
