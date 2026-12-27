import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarRange, ChevronDown, Pencil, Plus, X } from 'lucide-react';
import MapView from '../components/MapView';
import { RangePopover } from '../components/map-tools/Toolbars';
import { EXTRA_VESSELS, VESSELS, getVessel } from '../data/vessels';
import { buildListsParams, parseListsParams, planTracks, rangeHours } from '../lists/url';
import { NAME_MAX, validateListName } from '../lists/model';
import { addToolLayers, setToolData } from '../map/layers';
import { DEFAULT_RANGE, fmtFull, rangeLabel, resolveRange } from '../map/range';
import { demoTrack } from '../map/route';
import { buildScene } from '../map/scene';
import { useUnit } from '../map/units';
import useMarkers from '../map/useMarkers';
import { useLists } from '../state/lists';
import Button from '../ui/Button';
import Chip from '../ui/Chip';
import Combobox from '../ui/Combobox';
import Dialog from '../ui/Dialog';
import { Field, TextField } from '../ui/Fields';
import IconButton from '../ui/IconButton';
import { Ltr, Mono, Num } from '../ui/Ltr';
import Panel from '../ui/Panel';
import SpecNote from '../ui/SpecNote';
import { EmptyState } from '../ui/States';
import TableCore, { sortRows } from '../ui/Table';
import VesselTag from '../ui/VesselTag';
import { mapRisk } from '../ui/severity';

/*
 * דף "רשימות" (שלב 12): פאנל בצד ה-start (בורר רשימה, הוספת כלי, פעולות, טבלה) והמפה בצד ה-end.
 * המצב ב-URL: ?list=<שם> ו-&from=&to= (רק אחרי "הצג"). הרשימות עצמן ב-state/lists.jsx (בסשן בלבד).
 * המסלולים הם מסלול דמה (demoTrack) ל-10 הכלים הראשונים, באותו מראה של מסלול הכלי במפה (buildScene).
 */

const ALL_VESSELS = [...VESSELS, ...EXTRA_VESSELS];
const MAX_RESULTS = 8;
const NO_DATA = 'אין נתון';
const NO_IDS = [];
const SORT_COLS = [
  { id: 'name', sort: (r) => r.vessel.name },
  { id: 'imo', sort: (r) => r.vessel.imo },
  { id: 'flag', sort: (r) => r.vessel.flag },
  { id: 'type', sort: (r) => r.vessel.type },
  { id: 'last', sort: (r) => r.vessel.lastReceived ?? '' },
];

/** דיאלוג שם רשימה: יצירה ושינוי שם. השגיאה מוצגת מתחת לשדה, ו-Enter שומר */
function NameDialog({ title, initial = '', names, except, confirmLabel, onConfirm, onClose }) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const error = validateListName(value, names, except);
  const errId = useId();
  const submit = () => {
    setTouched(true);
    if (!error) onConfirm(value);
  };
  return (
    <Dialog title={title} onClose={onClose} footer={<>
      <Button variant="primary" onClick={submit}>{confirmLabel}</Button>
      <Button onClick={onClose}>ביטול</Button>
    </>}>
      <TextField label="שם הרשימה" value={value} autoComplete="off" aria-invalid={touched && !!error} aria-describedby={touched && error ? errId : undefined}
        onChange={(e) => { setValue(e.target.value); setTouched(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
        hint={<>עד <Num>{NAME_MAX}</Num> תווים, שם ייחודי</>} />
      {touched && error && <p id={errId} className="mt-field-error" role="alert">{error}</p>}
    </Dialog>
  );
}

export default function ListsPage() {
  const store = useLists();
  const { lists } = store;
  const [params, setParams] = useSearchParams();
  const [map, setMap] = useState(null);
  const [unit] = useUnit();
  const names = useMemo(() => lists.map((l) => l.name), [lists]);
  const paramKey = params.toString();
  // מצב מה-URL: רשימה (חייבת להתקיים) וטווח מוצג (רק אם תקין)
  const { list: selected, range: shown } = useMemo(() => parseListsParams(paramKey, names), [paramKey, names]);

  const [draftRange, setDraftRange] = useState(() => shown ?? DEFAULT_RANGE); // הטווח שנבחר לאחרונה: נשאר בין רשימות ומוצע בפתיחה הבאה
  const [pop, setPop] = useState(false);
  const [dialog, setDialog] = useState(null); // 'new' | 'rename' | 'delete'
  const [sort, setSort] = useState(null);
  const [selId, setSelId] = useState(null);
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState(null); // כלי שנבחר מתוצאות החיפוש
  const [removedMsg, setRemovedMsg] = useState('');
  const rangeBtn = useRef(null);
  const searchId = useId();

  const current = lists.find((l) => l.name === selected) ?? null;
  const ids = current?.ids ?? NO_IDS;
  const vessels = useMemo(() => ids.map((id) => getVessel(id)).filter(Boolean), [ids]);
  const rows = useMemo(() => vessels.map((vessel) => ({ vessel })), [vessels]);
  const sorted = useMemo(() => sortRows(rows, SORT_COLS, sort), [rows, sort]);

  const setUrl = useCallback((next, replace = false) => setParams(buildListsParams(next), { replace }), [setParams]);
  const selectList = (name) => { setSelId(null); setPick(null); setQuery(''); setUrl({ list: name || null, range: null }); }; // החלפת רשימה מנקה מסלולים

  // ===== הוספת כלי =====
  const q = query.trim().toLowerCase();
  const results = useMemo(() => (q ? ALL_VESSELS.filter((v) => v.name.toLowerCase().includes(q) || v.imo.includes(q) || v.mmsi.includes(q)).slice(0, MAX_RESULTS) : []), [q]);
  const groups = useMemo(() => [{
    id: 'vessels',
    items: results.map((v) => {
      const has = ids.includes(v.id);
      return {
        key: v.id, text: v.name, disabled: has, vessel: v,
        render: () => <><Ltr className="grow">{v.name}</Ltr><Mono className="sec">{v.imo}</Mono>{has && <span className="ui-hint">כבר ברשימה</span>}</>,
      };
    }),
  }], [results, ids]);
  const addPicked = () => {
    if (!current || !pick) return;
    if (store.addVessel(current.name, pick.id).ok) { setQuery(''); setPick(null); }
  };

  // ===== פעולות על הרשימה =====
  const create = (name) => {
    const r = store.create(name);
    if (r.ok) { setDialog(null); selectList(r.name); }
  };
  const rename = (name) => {
    const r = store.rename(current.name, name);
    if (r.ok) { setDialog(null); setUrl({ list: r.name, range: shown }, true); }
  };
  const del = () => {
    store.remove(current.name);
    setDialog(null);
    setSelId(null);
    setUrl({ list: null, range: null });
  };
  const removeVessel = (v) => {
    store.removeVessel(current.name, v.id);
    if (selId === v.id) setSelId(null);
    setRemovedMsg('הכלי הוסר מהרשימה');
  };
  useEffect(() => {
    if (!removedMsg) return undefined;
    const t = setTimeout(() => setRemovedMsg(''), 3000);
    return () => clearTimeout(t);
  }, [removedMsg]);

  // ===== טווח ו"הצג" =====
  const closePop = useCallback(() => { setPop(false); rangeBtn.current?.focus(); }, []);
  const applyRange = (r) => {
    const abs = resolveRange(r); // קיצור נשמר כגבולות מוחלטים ברגע ההצגה
    const range = { from: abs.from, to: abs.to };
    setDraftRange(range);
    setPop(false);
    setUrl({ list: current.name, range }, true);
    rangeBtn.current?.focus();
  };
  const clearTracks = () => setUrl({ list: current.name, range: null }, true);
  const blockReason = !current ? 'בחר רשימה כדי להציג את המסלולים שלה' : vessels.length === 0 ? 'הרשימה ריקה. הוסף כלים כדי להציג מסלולים' : null;

  // ===== מפה =====
  const mapVessels = useMemo(() => vessels.map((v) => ({ ...v, risk: mapRisk(v.risk) })), [vessels]);
  const plan = useMemo(() => planTracks(vessels), [vessels]);
  const hours = shown ? rangeHours(shown) : 0;
  const scene = useMemo(() => buildScene({
    items: [], draft: null, cursor: null, edit: null, unit,
    vessels: shown ? plan.tracked.map(({ vessel, vi }) => ({ vessel, vi, active: true, route: { track: demoTrack(vessel, hours), hours, marks: true } })) : [],
  }), [plan, shown, hours, unit]);

  // שכבות הקווים: נוספות בכל style.load (החלפת ערכת נושא), מתחת לסמלי הכלים
  const featuresRef = useRef(scene.features);
  useEffect(() => { featuresRef.current = scene.features; });
  useEffect(() => {
    if (!map) return undefined;
    const add = () => { addToolLayers(map); setToolData(map, featuresRef.current); };
    map.on('style.load', add);
    try { if (map.getStyle()?.layers?.length) add(); } catch { /* הסגנון עוד לא נטען */ }
    return () => { map.off('style.load', add); };
  }, [map]);
  useEffect(() => { if (map) setToolData(map, scene.features); }, [map, scene.features]);
  // כלי פיתוח ובדיקות דפדפן: מופע המפה זמין בחלון (רק ב-dev, כמו ב-MapTools)
  useEffect(() => { if (import.meta.env.DEV && map) window.__seaMap = map; }, [map]);
  useMarkers(map, [
    ...scene.chips.map((c) => ({ key: `c-${c.key}`, lngLat: c.lngLat, text: c.text, anchor: c.anchor, offset: c.offset, className: `map-chip ${c.color}${c.vi != null ? ` vi-${c.vi}` : ''}${c.strong ? ' strong' : ''}` })),
    ...scene.arrows.map((a) => ({ key: `a-${a.key}`, lngLat: a.lngLat, rotation: a.rotation, className: `map-arrow vi-${a.vi}` })),
    ...(shown ? plan.tracked : []).map(({ vessel, vi }) => ({ key: `set-${vessel.id}`, lngLat: [vessel.lon, vessel.lat], className: `map-ring set vi-${vi}` })),
  ]);

  // בהחלפת רשימה (ובכניסה עם ?list=) המפה מתכווננת לכלי הרשימה
  const fitFor = useRef('');
  useEffect(() => {
    if (!map) return;
    const key = selected ?? '';
    if (fitFor.current === key) return;
    fitFor.current = key;
    if (!vessels.length) return;
    const lats = vessels.map((v) => v.lat), lons = vessels.map((v) => v.lon);
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 80, maxZoom: 6, duration: 600 });
  }, [map, selected, vessels]);

  const focusVessel = (v) => {
    setSelId(v.id);
    map?.easeTo({ center: [v.lon, v.lat], zoom: Math.max(map.getZoom(), 6), duration: 600 });
  };
  const onMapSelect = (id) => { if (ids.includes(id)) setSelId(id); };
  useEffect(() => { if (selId) document.querySelector('.lists-table tr.selected')?.scrollIntoView({ block: 'nearest' }); }, [selId]);

  // ===== טבלה =====
  // ריבוע הצבע: רק כשמסלולים מוצגים, ורק לכלי שמציירים לו מסלול (הצבע לפי המיקום ברשימה, לא לפי המיון)
  const colorById = useMemo(() => new Map(shown ? plan.tracked.map((t) => [t.vessel.id, t.vi]) : []), [shown, plan]);
  const colorOf = (r) => colorById.get(r.vessel.id) ?? null;
  const columns = [
    { id: 'name', label: 'שם הכלי', weight: 24, sort: true, render: (r) => (
      <span className="lists-name">
        {colorOf(r) != null && <VesselTag index={colorOf(r)} />}
        <Link to={`/vessels/${r.vessel.id}`} className="cell-link" onClick={(e) => e.stopPropagation()}><Ltr>{r.vessel.name}</Ltr></Link>
      </span>
    ) },
    { id: 'imo', label: 'IMO', weight: 14, sort: true, render: (r) => <Mono>{r.vessel.imo}</Mono> },
    { id: 'flag', label: 'דגל', weight: 14, sort: true, render: (r) => r.vessel.flag },
    { id: 'type', label: 'סוג כלי', weight: 18, sort: true, render: (r) => <Ltr>{r.vessel.type}</Ltr> },
    { id: 'last', label: 'עדכון אחרון', weight: 18, sort: true, render: (r) => (r.vessel.lastReceived ? <Num className="sec">{r.vessel.lastReceived}</Num> : <span className="sec">{NO_DATA}</span>) },
    { id: 'remove', label: 'הסר', srLabel: 'הסר מהרשימה', weight: 8, render: (r) => (
      <Button variant="icon" size="sm" aria-label={`הסר את ${r.vessel.name} מהרשימה`} onClick={(e) => { e.stopPropagation(); removeVessel(r.vessel); }}><X size={16} aria-hidden="true" /></Button>
    ) },
  ];
  const toggleSort = (id) => setSort((s) => (s?.id === id ? (s.dir === 'asc' ? { id, dir: 'desc' } : null) : { id, dir: 'asc' }));

  const noList = lists.length === 0;
  const changeDisabledReason = 'בחר רשימה תחילה';
  return (
    <div className="workspace lists">
      <Panel className="lists-panel" title="רשימות" flush>
        {noList ? (
          <>
            <EmptyState title="אין רשימות עדיין"><span>צור רשימה כדי לעקוב אחרי כלים ולראות את המסלולים שלהם.</span></EmptyState>
            <div className="lists-empty-act"><Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setDialog('new')}>רשימה חדשה</Button></div>
          </>
        ) : (
          <>
            <div className="lists-top">
              <Field label="רשימה" id={`${searchId}-sel`}>
                <div className="ui-select">
                  <select id={`${searchId}-sel`} className="ui-input" value={selected ?? ''} onChange={(e) => selectList(e.target.value)}>
                    <option value="">בחר רשימה</option>
                    {lists.map((l) => <option key={l.name} value={l.name}>{l.name} · {l.ids.length} כלים</option>)}
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </div>
              </Field>
              <div className="ui-field">
                <label htmlFor={searchId}>הוספת כלי לרשימה</label>
                <div className="lists-add">
                  <Combobox id={searchId} value={query} disabled={!current} placeholder={current ? 'שם כלי, IMO או MMSI' : 'בחר רשימה כדי להוסיף כלים'} groups={groups} emptyText="לא נמצאו כלים"
                    onChange={(v) => { setQuery(v); setPick(null); }}
                    onSelect={(it) => { setQuery(it.vessel.name); setPick(it.vessel); }} onEnter={addPicked} />
                  <Button variant="primary" disabled={!current || !pick} onClick={addPicked}>הוסף</Button>
                </div>
              </div>
              <div className="lists-actions" role="toolbar" aria-label="פעולות על הרשימה">
                <IconButton icon={Plus} label="רשימה חדשה" onClick={() => setDialog('new')} />
                <IconButton icon={Pencil} label="שינוי שם" disabled={!current} disabledReason={changeDisabledReason} onClick={() => setDialog('rename')} />
                <IconButton icon={X} label="מחיקת רשימה" disabled={!current} disabledReason={changeDisabledReason} onClick={() => setDialog('delete')} />
                <span className="lists-sep" aria-hidden="true" />
                <div className="lists-range">
                  <IconButton icon={CalendarRange} label="טווח תאריכים להצגת מסלולים" buttonRef={rangeBtn} pressed={!!shown} aria-haspopup="dialog" aria-expanded={pop}
                    onClick={() => setPop((p) => !p)} />
                  {pop && (
                    <RangePopover range={{ ...resolveRange(draftRange), preset: draftRange.preset ?? null }} onApply={applyRange} onCancel={closePop} applyLabel="הצג"
                      title="טווח תאריכים להצגת מסלולים" blockReason={blockReason} className="lists-rangepop" />
                  )}
                </div>
                {shown && (
                  <span className="lists-rangechip">
                    <Num title={`${fmtFull(shown.from)} – ${fmtFull(shown.to)}`}>{rangeLabel(shown.from, shown.to)}</Num>
                    <Chip tag>נתוני דמה</Chip>
                    <IconButton icon={X} label="נקה מסלולים" side="bottom" align="end" onClick={clearTracks} />
                  </span>
                )}
              </div>
              {shown && plan.over > 0 && <p className="lists-note">מוצגים מסלולים ל-<Num>10</Num> הכלים הראשונים ברשימה<SpecNote>הצעה</SpecNote></p>}
              {shown && plan.noData.length > 0 && <p className="lists-note"><Num>{plan.noData.length}</Num> כלים בלי מסלול<SpecNote>הצעה</SpecNote></p>}
            </div>
            <div className="lists-count">
              <span aria-live="polite">{current ? <><Num>{vessels.length}</Num> כלים</> : ''}</span>
              <span className="lists-removed" role="status">{removedMsg}</span>
            </div>
            <div className="lists-table-scroll">
              {!current ? (
                <EmptyState title="בחר רשימה או צור חדשה"><span>אחרי הבחירה יוצגו כאן הכלים של הרשימה, ועל המפה מיקומיהם.</span></EmptyState>
              ) : vessels.length === 0 ? (
                <EmptyState title="הרשימה ריקה"><span>הוסף כלים בחיפוש שמעל.</span></EmptyState>
              ) : (
                <TableCore caption={`כלים ברשימה ${current.name}`} columns={columns} rows={sorted} rowKey={(r) => r.vessel.id} stickyHead={false} className="lists-table"
                  sort={sort} onSort={toggleSort} onRowClick={(r) => focusVessel(r.vessel)} selectedKey={selId} />
              )}
            </div>
          </>
        )}
      </Panel>
      <div className="map-col">
        <MapView vessels={mapVessels} selectedId={selId ?? undefined} onMapReady={setMap} onSelect={onMapSelect} />
      </div>
      {dialog === 'new' && <NameDialog title="רשימה חדשה" names={names} confirmLabel="צור" onConfirm={create} onClose={() => setDialog(null)} />}
      {dialog === 'rename' && current && <NameDialog title="שינוי שם הרשימה" initial={current.name} names={names} except={current.name} confirmLabel="שמור" onConfirm={rename} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && current && (
        <Dialog title="מחיקת רשימה" onClose={() => setDialog(null)} footer={<>
          <Button variant="primary" onClick={del}>מחק</Button>
          <Button onClick={() => setDialog(null)}>ביטול</Button>
        </>}>
          <p>למחוק את הרשימה "{current.name}"? הכלים עצמם לא יימחקו.</p>
        </Dialog>
      )}
    </div>
  );
}
