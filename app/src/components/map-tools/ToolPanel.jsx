import { useEffect, useId, useState } from 'react';
import { Check, ChevronDown, Copy, Eye, EyeOff, Search, Trash2, X } from 'lucide-react';
import Combobox from '../../ui/Combobox';
import { searchPorts } from '../../data/ports';
import Panel from '../../ui/Panel';
import Button from '../../ui/Button';
import ConfirmDialog from '../../ui/ConfirmDialog';
import { Ltr, Mono, Num } from '../../ui/Ltr';
import VesselTag from '../../ui/VesselTag';
import { COMPARE_KNOTS, KIND_LABEL, inRange, metrics } from '../../map/scene';
import { LISTS } from '../../data/vessels';
import { UNITS, formatArea, formatBearing, formatDistance, formatDuration, formatEta, fromInputValue, fromUnit, toInputValue, toUnit, travelHours, zoneLabel } from '../../map/units';
import { fmtFull, rangeLabel, spanLabel } from '../../map/range';

const NAMES = { distance: 'מרחק', radius: 'רדיוס חופשי', area: 'שטח', time: 'חישוב זמנים', height: 'גובה ופרופיל', terrain: 'חקירת שטח', prox: 'מעגלי קרבה', route: 'מסלול' };
const HEB = /[א-ת]/;

/** מדד: תווית 12 משנית; ערך 16/600 ואחריו יחידה 12 משנית, הכול בתוך bdi ltr ("716.92 NM"). משך בעברית נשאר RTL. */
function Readout({ label, value, unit, wide }) {
  return (
    <div className={`mt-readout${wide ? ' wide' : ''}`}>
      <span className="mt-readout-label">{label}</span>
      <span className="mt-readout-value">
        {HEB.test(value)
          ? <bdi className="num mt-num">{value}</bdi>
          : <bdi dir="ltr" className="mt-val"><span className="num mt-num">{value}</span>{unit && <span className="mt-readout-unit">{unit}</span>}</bdi>}
      </span>
    </div>
  );
}

/** בקרת יחידות אחת בכותרת הפאנל: select 32px */
function UnitDropdown({ unit, onChange }) {
  return (
    <span className="mt-unit">
      <select className="ui-input sm" aria-label="יחידת מידה" value={unit} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(UNITS).map(([id, u]) => <option key={id} value={id}>{u.label}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  );
}

export function HeaderActions({ unit, setUnit, onClose }) {
  return (
    <>
      <UnitDropdown unit={unit} onChange={setUnit} />
      <Button variant="icon" size="sm" aria-label="סגירת הכלי" onClick={onClose} icon={<X size={16} aria-hidden="true" />} />
    </>
  );
}

/** שדה מספר ביחידה הנוכחית. מחזיר מטרים דרך onValue. */
function NumberField({ meters, unit, onValue, label, disabled, invalid }) {
  const shown = meters > 0 ? String(+toUnit(meters, unit).toFixed(UNITS[unit].decimals + 1)) : '';
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  return (
    <input className="ui-input sm mt-field" type="text" inputMode="decimal" dir="ltr" aria-label={label} value={text} disabled={disabled}
      aria-invalid={invalid || undefined}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (Number.isFinite(n) && n > 0) onValue(fromUnit(n, unit));
      }} />
  );
}

function CopyButton({ lines }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return undefined; const t = setTimeout(() => setDone(false), 1500); return () => clearTimeout(t); }, [done]);
  return (
    <Button size="sm" disabled={!lines.length} icon={done ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      onClick={async () => { try { await navigator.clipboard.writeText(lines.join('\n')); setDone(true); } catch { /* אין הרשאת לוח */ } }}>
      {done ? 'הועתק' : 'העתק'}
    </Button>
  );
}

/** שורת פעולות דביקה בתחתית הפאנל: "העתק", פעולות נוספות, ו"נקה" כקישור טקסטואלי בקצה */
export function Actions({ copy, onClear, clearDisabled, children }) {
  return (
    <div className="mt-actions">
      <CopyButton lines={copy.filter(Boolean)} />
      {children}
      <Button variant="text" size="sm" className="mt-clear-link" disabled={clearDisabled} onClick={onClear}>נקה</Button>
    </div>
  );
}

const fd = (m, unit) => formatDistance(m, unit);
export const coord = (c) => `${Math.abs(c[1]).toFixed(4)}°${c[1] >= 0 ? 'N' : 'S'} ${Math.abs(c[0]).toFixed(4)}°${c[0] >= 0 ? 'E' : 'W'}`;
const DemoTag = () => <span className="ui-chip tag">נתוני דמה</span>;

function SavedList({ items, selId, unit, max, onSelect, onToggle, onDelete }) {
  const [ask, setAsk] = useState(null); // המדידה שממתינה לאישור מחיקה (id + שם)
  const label = (it) => {
    const n = items.filter((x) => x.kind === it.kind).indexOf(it) + 1;
    const mm = metrics(it);
    let val = '';
    if (it.kind === 'distance' || it.kind === 'height') val = Object.values(fd(mm.total, unit)).join(' ');
    if (it.kind === 'radius') val = Object.values(fd(it.radius, unit)).join(' ');
    if (it.kind === 'time') val = formatDuration(mm.hours);
    if (it.kind === 'area' || it.kind === 'terrain') { const a = formatArea(mm.area, unit); val = `${a.value} ${a.unit}`; }
    return { text: `${KIND_LABEL[it.kind]} ${n}`, val };
  };
  return (
    <div className="mt-saved">
      <h3>מדידות שמורות <Num>{items.length}/{max}</Num></h3>
      {items.length === 0 ? <p className="mt-empty">מדידה שהושלמה נשמרת כאן.</p> : (
        <ul>
          {items.map((it) => {
            const l = label(it);
            return (
              <li key={it.id} className={it.id === selId ? 'selected' : ''}>
                <button type="button" className="mt-saved-main" onClick={() => onSelect(it.id)} aria-pressed={it.id === selId}>
                  <span className="mt-saved-name">{l.text}</span>
                  {HEB.test(l.val) ? <bdi className="num mt-saved-val">{l.val}</bdi> : <Num className="mt-saved-val">{l.val}</Num>}
                </button>
                <Button variant="icon" size="sm" aria-label={it.visible ? `הסתר ${l.text}` : `הצג ${l.text}`} onClick={() => onToggle(it.id)}
                  icon={it.visible ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />} />
                <Button variant="icon" size="sm" aria-label={`מחק ${l.text}`} onClick={() => setAsk({ id: it.id, name: l.text })} icon={<Trash2 size={16} aria-hidden="true" />} />
              </li>
            );
          })}
        </ul>
      )}
      {ask && <ConfirmDialog noun="מדידה" name={ask.name} lines={['המדידה תוסר מהמפה.']} onClose={() => setAsk(null)} onConfirm={() => { onDelete(ask.id); setAsk(null); }} />}
    </div>
  );
}

const circleAreaOf = (r) => Math.PI * r * r;

/** פאנל יחיד (320px) לכלים הכלליים. "חקירת שטח" יש לה פאנל משלה: AreaPanel */
export function GeneralPanel({ tool, time, onSpeed, onHover, live, m, unit, setUnit, items, selId, max, onSelect, onToggle, onDelete, onClose, onClearCurrent, onRadius }) {
  const rows = [];
  const copy = [];
  if (m) {
    if (tool === 'distance') {
      const t = fd(m.total, unit);
      rows.push(['מרחק כולל', t.value, t.unit], ['קטעים', String(m.segments)], ['כיוון (קטע אחרון)', m.bearing == null ? '—' : formatBearing(m.bearing)]);
      copy.push(`מרחק כולל: ${t.value} ${t.unit}`, `קטעים: ${m.segments}`, m.bearing == null ? '' : `כיוון: ${formatBearing(m.bearing)}`);
    } else if (tool === 'time') {
      const t = fd(m.total, unit);
      const z = zoneLabel(time.tz);
      const eta = formatEta(time.departMs + m.hours * 36e5, time.tz);
      rows.push(['מרחק כולל', t.value, t.unit], ['משך', formatDuration(m.hours)]);
      copy.push(...(time.originName ? [`מוצא: ${time.originName}`] : []), ...(time.destName ? [`יעד: ${time.destName}`] : []),
        `מרחק כולל: ${t.value} ${t.unit}`, `מהירות: ${m.knots} קשר`, `משך: ${formatDuration(m.hours)}`,
        `יציאה: ${formatEta(time.departMs, time.tz)} ${z}`, `שעת הגעה: ${eta} ${z} (הערכה בקו ישר)`);
    } else if (tool === 'height') {
      const conv = (v) => String(unit === 'ft' ? Math.round(v / 0.3048) : Math.round(v));
      const hu = unit === 'ft' ? 'ft' : 'm';
      const t = fd(m.total, unit);
      if (m.points < 2) {
        rows.push(['גובה/עומק בנקודה', conv(m.stats.max.h), hu]);
        copy.push(`גובה/עומק בנקודה: ${conv(m.stats.max.h)} ${hu}`);
      } else {
        rows.push(['מרחק קו', t.value, t.unit], ['נקודה גבוהה', conv(m.stats.max.h), hu], ['נקודה נמוכה', conv(m.stats.min.h), hu], ['עלייה מצטברת', conv(m.stats.ascent), hu]);
        copy.push(`מרחק קו: ${t.value} ${t.unit}`, `נקודה גבוהה: ${conv(m.stats.max.h)} ${hu}`, `נקודה נמוכה: ${conv(m.stats.min.h)} ${hu}`, `עלייה מצטברת: ${conv(m.stats.ascent)} ${hu}`);
      }
    } else if (tool === 'area') {
      const a = formatArea(m.area, unit);
      const p = fd(m.perimeter, unit);
      rows.push(['שטח', a.value, a.unit], ['היקף', p.value, p.unit], ['נקודות', String(m.points)]);
      copy.push(`שטח: ${a.value} ${a.unit}`, `היקף: ${p.value} ${p.unit}`);
    } else {
      const c = fd(m.circumference, unit);
      const a = formatArea(circleAreaOf(m.radius), unit);
      rows.push(['היקף', c.value, c.unit], ['שטח', a.value, a.unit]);
      copy.push(`מרכז: ${coord(m.center)}`, `רדיוס: ${fd(m.radius, unit).value} ${fd(m.radius, unit).unit}`, `היקף: ${c.value} ${c.unit}`, `שטח: ${a.value} ${a.unit}`);
    }
  }
  const circleTool = tool === 'radius';
  return (
    <Panel id="mt-panel" title={NAMES[tool]} className="mt-panel" actions={<HeaderActions unit={unit} setUnit={setUnit} onClose={onClose} />}
      footer={<Actions copy={copy} clearDisabled={!live} onClear={onClearCurrent} />}>
      {tool === 'time' && <TimeSetup time={time} />}
      {tool === 'time' && (
        <label className="mt-knots">
          <span className="mt-readout-label">מהירות (קשר)</span>
          <KnotField value={m?.knots ?? time.knots} label="מהירות בקשרים" onValue={onSpeed} />
          {time.fallback && <span className="mt-note">* מהירות הכלי מתחת ל-1 קשר, ולכן חושב ב-10 קשר.</span>}
        </label>
      )}
      {circleTool && (
        <>
          <label className="mt-radius">
            <span className="mt-readout-label">רדיוס ({UNITS[unit].short})</span>
            <NumberField meters={m?.radius ?? 0} unit={unit} label="רדיוס" disabled={!m || !m.center} onValue={onRadius} />
          </label>
          <div className="mt-readout">
            <span className="mt-readout-label">מרכז</span>
            <span className="mt-readout-coord">{m?.center ? <Mono>{coord(m.center)}</Mono> : '—'}</span>
          </div>
        </>
      )}
      {m ? (
        <div className="mt-readouts">{rows.map(([l, v, u]) => <Readout key={l} label={l} value={v} unit={u} wide={l.startsWith('שעת')} />)}</div>
      ) : (
        <p className="mt-empty">{circleTool ? 'לחץ על המפה כדי לבחור מרכז.' : tool === 'height' ? 'לחץ על המפה: נקודה לקריאת גובה, שתי נקודות ויותר לפרופיל.' : tool === 'time' ? 'בחר מוצא ויעד, או לחץ על המפה: מוצא, נקודות ביניים ויעד.' : 'לחץ על המפה כדי להתחיל במדידה.'}</p>
      )}
      {tool === 'time' && m && m.points >= 2 && <EtaRow eta={formatEta(time.departMs + m.hours * 36e5, time.tz)} tz={time.tz} />}
      {tool === 'time' && m && m.points >= 2 && <CompareTable total={m.total} departMs={time.departMs} tz={time.tz} />}
      {tool === 'height' && m && m.points >= 2 && <ProfileChart samples={m.samples} stats={m.stats} unit={unit} onHover={onHover} />}
      <SavedList items={items} selId={selId} unit={unit} max={max} onSelect={onSelect} onToggle={onToggle} onDelete={onDelete} />
    </Panel>
  );
}

const Swatch = ({ vi }) => <VesselTag index={vi ?? 0} />;

/** פאנל מעגלי קרבה: רדיוסים משותפים לסט (ring1 < ring2 < ring3), וטבלת "כלים בטווח" מקובצת לפי כלי (אקורדיון) */
export function ProximityPanel({ meta, targets, colors, all, radii, anyOn, unit, setUnit, onRadii, onToggle, onClear, onClose, onPickVessel }) {
  const [openV, setOpenV] = useState(null);
  const [openR, setOpenR] = useState(null);
  const [bad, setBad] = useState(null);
  useEffect(() => setBad(null), [unit, radii.length]);
  const short = UNITS[unit].short;
  const fmtR = (m) => `${fd(m, unit).value} ${short}`;
  const L = (m) => <Ltr>{fmtR(m)}</Ltr>;
  const rule = (i) => (i === 0 ? <>קטן מ-{L(radii[1])}</> : i === radii.length - 1 ? <>גדול מ-{L(radii[i - 1])}</> : <>בין {L(radii[i - 1])} ל-{L(radii[i + 1])}</>);
  const change = (i, m) => {
    const ok = (i === 0 || m > radii[i - 1]) && (i === radii.length - 1 || m < radii[i + 1]);
    if (!ok) { setBad(i); return; }
    setBad(null);
    onRadii(radii.map((x, j) => (j === i ? m : x)));
  };
  const copy = targets.flatMap((v) => [v.name, ...radii.map((r, i) => `  מעגל ${i + 1}: ${fmtR(r)} · ${inRange(v, r, all).length} כלים בטווח`)]);
  const open = openV ?? targets[0]?.id;
  return (
    <Panel id="mt-panel" title={NAMES.prox} meta={meta} className="mt-panel" actions={<HeaderActions unit={unit} setUnit={setUnit} onClose={onClose} />}
      footer={(
        <Actions copy={copy} onClear={onClear}>
          <Button variant="icon" size="sm" aria-pressed={!anyOn} aria-label={anyOn ? 'כבה את שכבת מעגלי הקרבה' : 'הפעל את שכבת מעגלי הקרבה'} onClick={onToggle}
            icon={anyOn ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />} />
        </Actions>
      )}>
      <ul className="mt-circles">
        {radii.map((r, i) => (
          <li key={i}>
            <div className="mt-circle-head">
              <span className="mt-circle-name">מעגל {i + 1}</span>
              <NumberField meters={r} unit={unit} label={`רדיוס מעגל ${i + 1}`} invalid={bad === i} onValue={(m) => change(i, m)} />
              <span className="mt-readout-unit">{short}</span>
            </div>
            {bad === i && <p className="mt-field-error" role="alert">הרדיוס חייב להיות {rule(i)}</p>}
          </li>
        ))}
      </ul>
      {!anyOn && <p className="mt-empty">השכבה כבויה. לחץ על העין כדי להפעיל.</p>}
      <div className="mt-acc">
        <h3>כלים בטווח, לפי כלי</h3>
        {targets.map((v) => {
          const isOpen = open === v.id;
          const outer = inRange(v, radii[radii.length - 1], all).length;
          return (
            <div key={v.id} className="mt-acc-item">
              <button type="button" dir="ltr" className="mt-acc-head" aria-expanded={isOpen} onClick={() => setOpenV(isOpen ? '' : v.id)}>
                <Swatch vi={colors[v.id]} />
                <Ltr className="cell-name">{v.name}</Ltr>
                <Num className="mt-num mt-acc-count">{outer}</Num>
                <ChevronDown size={16} aria-hidden="true" className={isOpen ? 'flip' : ''} />
              </button>
              {isOpen && (
                <ul className="mt-acc-body">
                  {radii.map((r, i) => {
                    const found = inRange(v, r, all);
                    const k = `${v.id}:${i}`;
                    return (
                      <li key={k}>
                        <button type="button" className="mt-range" aria-expanded={openR === k} disabled={found.length === 0} onClick={() => setOpenR(openR === k ? null : k)}>
                          <span className="mt-readout-label">מעגל {i + 1} · <Ltr>{fmtR(r)}</Ltr></span>
                          <Num className="mt-num">{found.length}</Num>
                          <ChevronDown size={16} aria-hidden="true" className={openR === k ? 'flip' : ''} />
                        </button>
                        {openR === k && (
                          <ul className="mt-range-list">
                            {found.map(({ v: o, d }) => (
                              <li key={o.id}>
                                <button type="button" onClick={() => onPickVessel(o.id)}>
                                  <Ltr className="cell-name">{o.name}</Ltr>
                                  <Num className="mt-saved-val">{fd(d, unit).value} {fd(d, unit).unit}</Num>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/** שעת הגעה עם תג אמינות: "הערכה בקו ישר" וטולטיפ (ריחוף ומקלדת) שמסביר מה לא נכלל בחישוב */
function EtaRow({ eta, tz }) {
  const tipId = useId();
  return (
    <div className="mt-readout wide">
      <span className="mt-readout-label">שעת הגעה</span>
      <span className="mt-readout-value mt-eta">
        <Num>{eta}</Num>
        <span className="mt-readout-unit">{zoneLabel(tz)}</span>
        <span className="mt-esttag ui-chip tag" tabIndex={0} aria-describedby={tipId}>
          הערכה בקו ישר
          <span id={tipId} role="tooltip" className="mt-esttip">בלי יבשה, נתיבי שיט או מזג אוויר</span>
        </span>
      </span>
    </div>
  );
}

/** חיפוש (Combobox) של כלי או נמל: הבחירה מחזירה את הפריט */
function PickBox({ label, placeholder, items, onPick, empty }) {
  const [q, setQ] = useState('');
  const groups = [{ id: 'g', label: undefined, icon: null, items: q.trim() ? items(q) : [] }];
  const choose = (it) => { setQ(''); onPick(it.raw); };
  return (
    <div className="search mt-port-search">
      <Search size={16} aria-hidden="true" />
      <Combobox value={q} onChange={setQ} ariaLabel={label} placeholder={placeholder} inputClassName="" emptyText={empty} groups={groups}
        onSelect={choose} onEnter={() => { const f = groups[0].items[0]; if (f) choose(f); }} />
    </div>
  );
}
const portItems = (q) => searchPorts(q).map((p) => ({ key: p.id, text: p.name, raw: p, render: () => <span className="search-hit"><Ltr className="cell-name">{p.name}</Ltr><span className="sub grow">{p.country}</span></span> }));

const Seg = ({ label, value, options, onChange, className = '' }) => (
  <div className={`mt-seg ${className}`.trim()} role="group" aria-label={label}>
    {options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} className={value === v ? 'active' : ''} onClick={() => onChange(v)}>{text}</button>)}
  </div>
);

/**
 * חלק הקלט של חישוב זמנים (שלב 13): מוצא (כלי / נמל / נקודה במפה), יעד (נמל או לחיצה במפה), שעת יציאה ואזור זמן.
 * time: { originKind, setOriginKind, vessels, onPickVessel, onPickOriginPort, onPickDestPort, originName, destName, departMode, departMs, setDepart, tz, setTz }
 */
function TimeSetup({ time }) {
  const vesselItems = (q) => {
    const s = q.trim().toLowerCase();
    return time.vessels.filter((v) => v.name.toLowerCase().includes(s) || v.imo.includes(s) || v.mmsi.includes(s)).slice(0, 8)
      .map((v) => ({ key: v.id, text: v.name, raw: v, render: () => <span className="search-hit"><Ltr className="cell-name">{v.name}</Ltr><Mono className="sub grow">{v.imo}</Mono></span> }));
  };
  const [draftText, setDraftText] = useState(null);
  const inputVal = draftText ?? toInputValue(time.departMs, time.tz);
  return (
    <>
      <div className="mt-readout">
        <span className="mt-readout-label">מוצא</span>
        <Seg label="סוג מוצא" className="tm-seg3" value={time.originKind} onChange={time.setOriginKind} options={[['vessel', 'כלי'], ['port', 'נמל'], ['point', 'נקודה במפה']]} />
        {time.originKind === 'vessel' && <PickBox label="חיפוש כלי למוצא" placeholder="חפש כלי (שם, IMO, MMSI)" items={vesselItems} onPick={time.onPickVessel} empty="לא נמצאו כלים" />}
        {time.originKind === 'port' && <PickBox label="חיפוש נמל מוצא" placeholder="חפש נמל" items={portItems} onPick={time.onPickOriginPort} empty="לא נמצאו נמלים" />}
        {time.originKind === 'point' && <span className="mt-note">לחץ על המפה לבחירת מוצא.</span>}
        {time.originName && <span className="mt-readout-coord">{time.originName}</span>}
      </div>
      <div className="mt-readout">
        <span className="mt-readout-label">יעד</span>
        <PickBox label="חיפוש נמל יעד" placeholder={time.destName || 'חפש נמל, או לחץ על המפה'} items={portItems} onPick={time.onPickDestPort} empty="לא נמצאו נמלים" />
        {time.destName && <span className="mt-readout-coord">{time.destName}</span>}
        {time.notice && <span className="mt-note" role="alert">{time.notice}</span>}
      </div>
      <div className="mt-readout">
        <span className="mt-readout-label">יציאה</span>
        <Seg label="שעת יציאה" className="tm-seg2" value={time.departMode} onChange={(v) => time.setDepart(v, time.departMs)} options={[['now', 'עכשיו'], ['custom', 'תאריך ושעה']]} />
        {time.departMode === 'custom' && (
          <input type="datetime-local" className="ui-input sm mt-field" dir="ltr" aria-label={`תאריך ושעת יציאה (${zoneLabel(time.tz)})`} value={inputVal}
            onChange={(e) => { setDraftText(e.target.value); const ms = fromInputValue(e.target.value, time.tz); if (Number.isFinite(ms)) time.setDepart('custom', ms); }}
            onBlur={() => setDraftText(null)} />
        )}
        <Seg label="אזור זמן" className="tm-seg2" value={time.tz} onChange={(v) => { setDraftText(null); time.setTz(v); }} options={[['local', 'מקומי'], ['utc', 'UTC']]} />
      </div>
    </>
  );
}

/** שדה מהירות בקשרים (מספר חיובי); allowEmpty: ריק = ביטול הערך */
function KnotField({ value, onValue, label, placeholder, allowEmpty }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input className="ui-input sm mt-field" type="text" inputMode="decimal" dir="ltr" aria-label={label} value={text} placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value);
        if (allowEmpty && e.target.value.trim() === '') { onValue(null); return; }
        const n = Number(e.target.value);
        if (Number.isFinite(n) && n > 0 && n <= 60) onValue(n);
      }} />
  );
}

/** השוואת מהירויות 8/10/12/14 קשר: משך ושעת הגעה, לפי שעת היציאה ואזור הזמן שנבחרו */
function CompareTable({ total, departMs, tz }) {
  return (
    <div className="mt-compare">
      <h3>השוואה למהירויות אחרות</h3>
      <table>
        <thead><tr><th scope="col">מהירות</th><th scope="col">משך</th><th scope="col">הגעה ({zoneLabel(tz)})</th></tr></thead>
        <tbody>
          {COMPARE_KNOTS.map((k) => {
            const h = travelHours(total, k);
            return (
              <tr key={k}>
                <th scope="row"><bdi dir="ltr"><span className="num">{k}</span> <span className="mt-readout-unit">קשר</span></bdi></th>
                <td>{formatDuration(h)}</td>
                <td><Num>{formatEta(departMs + h * 36e5, tz)}</Num></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** פאנל מסלול כלי: סיכום הטווח (הבחירה עצמה בכפתור הטווח בסרגל), סימוני זמן, מדדים. נתוני דמה */
export function RoutePanel({ meta, targets, colors, info, marks, anyOn, statsList, unit, setUnit, onMarks, onToggle, onClear, onClose }) {
  const multi = targets.length > 1;
  const rows = targets.map((v, i) => ({ v, d: fd(statsList[i].distance, unit), k: statsList[i].avgKnots }));
  const copy = [`מסלול, ${rangeLabel(info.from, info.to)} (${spanLabel(info.hours)})`, ...rows.map((r) => `${r.v.name}: ${r.d.value} ${r.d.unit}, ממוצע ${r.k.toFixed(1)} קשר`)];
  const one = targets[0];
  return (
    <Panel id="mt-panel" title={NAMES.route} meta={meta} className="mt-panel" actions={<HeaderActions unit={unit} setUnit={setUnit} onClose={onClose} />}
      footer={(
        <Actions copy={copy} onClear={onClear}>
          <Button variant="icon" size="sm" aria-pressed={!anyOn} aria-label={anyOn ? 'כבה את שכבת המסלול' : 'הפעל את שכבת המסלול'} onClick={onToggle}
            icon={anyOn ? <Eye size={16} aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />} />
        </Actions>
      )}>
      <div className="mt-readout">
        <div className="mt-label-row"><span className="mt-readout-label">טווח</span><DemoTag /></div>
        <span className="mt-range-sum"><Num>{fmtFull(info.from)}</Num> – <Num>{fmtFull(info.to)}</Num> · {spanLabel(info.hours)}</span>
      </div>
      <label className="ui-check mt-check">
        <input type="checkbox" checked={marks} onChange={(e) => onMarks(e.target.checked)} />
        <span>סימוני זמן</span>
      </label>
      {!anyOn && <p className="mt-empty">השכבה כבויה. לחץ על העין כדי להפעיל.</p>}
      {multi ? (
        <div className="mt-compare">
          <table>
            <thead><tr><th scope="col">כלי</th><th scope="col">מרחק ({UNITS[unit].short})</th><th scope="col">ממוצע (קשר)</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.v.id}>
                  <th scope="row"><span className="mt-rowname" dir="ltr"><Swatch vi={colors[r.v.id]} /><Ltr>{r.v.name}</Ltr></span></th>
                  <td><Num>{r.d.value}</Num></td>
                  <td><Num>{r.k.toFixed(1)}</Num></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : one && (
        <div className="mt-readouts">
          <Readout label="מרחק שנעבר" value={rows[0].d.value} unit={rows[0].d.unit} />
          <Readout label="מהירות ממוצעת" value={rows[0].k.toFixed(1)} unit="קשר" />
          <Readout label="כיוון נוכחי" value={formatBearing(one.course ?? 0)} />
          <Readout label="מהירות נוכחית" value={String(one.speed ?? 0)} unit="קשר" />
        </div>
      )}
      <p className="mt-note">המסלול מחושב לאחור מהמיקום, המהירות והכיוון האחרונים. החצים מראים את כיוון התנועה, והתוויות את הזמן עד סוף הטווח.</p>
    </Panel>
  );
}

/** פרופיל גובה/עומק לאורך הקו (SVG): ציר Y עם min/max ושורת אפס. ריחוף מסמן את הנקודה על המפה. נתוני דמה */
function ProfileChart({ samples, stats, unit, onHover }) {
  const [idx, setIdx] = useState(null);
  const W = 288;
  const H = 104;
  const L = 44;
  const PAD = 10;
  const conv = (v) => (unit === 'ft' ? Math.round(v / 0.3048) : Math.round(v));
  const hu = unit === 'ft' ? 'ft' : 'm';
  const lo = stats.min.h;
  const hi = stats.max.h;
  const span = hi - lo || 1;
  const total = stats.length || 1;
  const x = (d) => L + (d / total) * (W - L - 4);
  const y = (h) => PAD + (1 - (h - lo) / span) * (H - 2 * PAD);
  const line = samples.map((s, i) => `${i ? 'L' : 'M'}${x(s.d).toFixed(1)} ${y(s.h).toFixed(1)}`).join(' ');
  const hasZero = lo < 0 && hi > 0;
  const base = hasZero ? y(0) : H - PAD;
  const area = `${line} L${x(samples[samples.length - 1].d).toFixed(1)} ${base.toFixed(1)} L${L} ${base.toFixed(1)} Z`;
  const cur = idx == null ? null : samples[idx];
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(samples.length - 1, Math.round(((px - L) / (W - L - 4)) * (samples.length - 1))));
    setIdx(i);
    onHover?.(samples[i].ll);
  };
  const leave = () => { setIdx(null); onHover?.(null); };
  const zeroLabel = `0 ${unit === 'ft' ? 'ft' : 'מ׳'}`;
  const showZeroLabel = hasZero && Math.abs(y(0) - y(hi)) > 14 && Math.abs(y(0) - y(lo)) > 14;
  return (
    <div className="mt-chart">
      <div className="mt-label-row"><h3>פרופיל לאורך הקו</h3><DemoTag /></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`פרופיל גובה, מ-${conv(lo)} עד ${conv(hi)} ${hu}`} onMouseMove={move} onMouseLeave={leave}>
        <line x1={L} x2={L} y1={PAD} y2={H - PAD} className="mt-chart-axisline" />
        {hasZero && <line x1={L} x2={W} y1={y(0)} y2={y(0)} className="mt-chart-zero" />}
        <path d={area} className="mt-chart-fill" />
        <path d={line} className="mt-chart-line" />
        <text x={L - 6} y={y(hi) + 4} textAnchor="end" className="mt-chart-axis">{conv(hi)}</text>
        <text x={L - 6} y={y(lo) + 4} textAnchor="end" className="mt-chart-axis">{conv(lo)}</text>
        {showZeroLabel && <text x={L - 6} y={y(0) + 4} textAnchor="end" className="mt-chart-axis zero">{zeroLabel}</text>}
        {cur && <><line x1={x(cur.d)} x2={x(cur.d)} y1="0" y2={H} className="mt-chart-cursor" /><circle cx={x(cur.d)} cy={y(cur.h)} r="3" className="mt-chart-dot" /></>}
      </svg>
      <div className="mt-chart-read">
        {cur ? <><Num>{`${fd(cur.d, unit).value} ${fd(cur.d, unit).unit} · ${conv(cur.h)} ${hu}`}</Num>{cur.h < 0 ? ' (עומק)' : ''}</> : <span className="mt-note">העבר עכבר על הגרף. גובה חיובי, עומק שלילי.</span>}
      </div>
    </div>
  );
}

/** רשימת הכלים בשטח כעת (לשונית "כלים בשטח כעת"): שיוך לפי point-in-polygon, max-height וגלילה פנימית */
export function TerrainList({ hits, onPickVessel }) {
  return (
    <div className="mt-terrain">
      <h3>כלים בשטח כעת <Num>{hits.length}</Num></h3>
      {hits.length === 0 ? <p className="mt-empty">אין כלי שיט בשטח כרגע. הזז את קודקודי הפוליגון או שרטט אזור אחר.</p> : (
        <ul className="mt-range-list mt-terrain-list">
          {hits.map(({ v }) => (
            <li key={v.id}>
              <button type="button" onClick={() => onPickVessel(v.id)}>
                <span className="mt-hit"><Ltr className="cell-name">{v.name}</Ltr><span className="mt-note">{v.type}</span></span>
                <span className="mt-saved-val">{v.flag}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** פעולות חקירת שטח, דביקות בתחתית הפאנל: הוספה לרשימת מעקב וייצוא CSV */
export function TerrainControls({ hits, watch, onAddToList }) {
  const [list, setList] = useState(LISTS[0]);
  const [note, setNote] = useState('');
  useEffect(() => setNote(''), [hits.length]);
  const add = () => {
    const ids = hits.map((h) => h.v.id);
    const have = new Set([...(watch[list] ?? []), ...hits.filter((h) => h.v.lists?.includes(list)).map((h) => h.v.id)]);
    const fresh = ids.filter((id) => !have.has(id));
    onAddToList(list, fresh);
    setNote(`נוספו ${fresh.length} כלים לרשימה "${list}"${ids.length - fresh.length ? `, ${ids.length - fresh.length} כבר ברשימה` : ''}.`);
  };
  const exportCsv = () => {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['שם', 'IMO', 'MMSI', 'סוג', 'דגל', 'קו רוחב', 'קו אורך'];
    const rows = hits.map(({ v }) => [v.name, v.imo, v.mmsi, v.type, v.flag, v.lat, v.lon]);
    const csv = '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'terrain-inspection.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="mt-terrain-actions">
      <div className="mt-list-row">
        <select className="ui-input sm" value={list} onChange={(e) => setList(e.target.value)} aria-label="רשימת מעקב">
          {LISTS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <Button size="sm" disabled={!hits.length} onClick={add}>הוסף לרשימה</Button>
        <Button size="sm" disabled={!hits.length} onClick={exportCsv}>ייצוא CSV</Button>
      </div>
      {note && <p className="mt-note" role="status">{note}</p>}
    </div>
  );
}
