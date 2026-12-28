import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarRange, Check, ChevronLeft, Copy, Download, Focus, Folder, List as ListIcon, MapPinned, Pencil, Plus, Ship, Trash2, X } from 'lucide-react';
import MapView from '../components/MapView';
import { RangePopover } from '../components/map-tools/Toolbars';
import { EXTRA_VESSELS, VESSELS, getVessel } from '../data/vessels';
import {
  NAME_MAX, folderOf, folderStats, listsOf, searchAll, sortedFolders, validateFolderName, validateListName, vesselIdsOf,
} from '../lists/model';
import { buildListCsv, csvFileName, imoLines } from '../lists/export';
import { buildListsParams, parseListsParams, planTracks, rangeHours } from '../lists/url';
import { addToolLayers, setToolData } from '../map/layers';
import { DEFAULT_RANGE, fmtFull, rangeLabel, resolveRange } from '../map/range';
import { demoTrack } from '../map/route';
import { buildScene } from '../map/scene';
import { useUnit } from '../map/units';
import useMarkers from '../map/useMarkers';
import { downloadCsv } from '../area/csv';
import { useLists } from '../state/lists';
import { MAX_SET, useVesselSet } from '../state/vesselSet';
import Button from '../ui/Button';
import Chip from '../ui/Chip';
import Dialog from '../ui/Dialog';
import IconButton from '../ui/IconButton';
import { Ltr, Mono, Num } from '../ui/Ltr';
import Popover from '../ui/Popover';
import SearchField from '../ui/SearchField';
import SpecNote from '../ui/SpecNote';
import { EmptyState } from '../ui/States';
import TableCore, { sortRows } from '../ui/Table';
import { TextField } from '../ui/Fields';
import VesselTag from '../ui/VesselTag';
import { mapRisk } from '../ui/severity';

/*
 * דף "רשימות" (שלבים 12 ו-12ב): היררכיה בפאנל בצד ה-start (תיקיות > רשימות > טבלת כלים) והמפה בצד ה-end.
 * המצב ב-URL (lists/url.js): ?folder=&list=&q=&sort=&sel= ו-&from=&to= (רק אחרי "הצג", ברמה 3). הנתונים ב-state/lists.jsx (בסשן בלבד).
 * המפה לפי רמה (הצעה): כל הכלים / כלי התיקייה / כלי הרשימה; מסלולים רק ברמה 3. תיקיות שטוחות (הצעה).
 */

const ALL_VESSELS = [...VESSELS, ...EXTRA_VESSELS];
const MAX_RESULTS = 8;
const SORT_COLS = [
  { id: 'name', sort: (r) => r.vessel.name },
  { id: 'imo', sort: (r) => r.vessel.imo },
  { id: 'flag', sort: (r) => r.vessel.flag },
  { id: 'type', sort: (r) => r.vessel.type },
  { id: 'last', sort: (r) => r.vessel.lastReceived ?? '' },
];
const lower = (s) => s.toLowerCase();
// בקשת פוקוס אחרי מעבר רמה (מחוץ ל-React: נצרכת פעם אחת באפקט)
const focusReq = { key: null };
const idsKeyOf = (state, level, folderId, list) => (level === 3 ? list.ids : level === 2 ? vesselIdsOf(state, folderId) : vesselIdsOf(state)).join();
const resolveVessels = (idsKey) => (idsKey ? idsKey.split(',') : []).map((id) => getVessel(id)).filter(Boolean);

/** דיאלוג שם (תיקייה או רשימה): השגיאה מוצגת מתחת לשדה, ו-Enter שומר */
function NameDialog({ title, label, initial = '', validate, confirmLabel, onConfirm, onClose }) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const error = validate(value);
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
      <TextField label={label} value={value} autoComplete="off" aria-invalid={touched && !!error} aria-describedby={touched && error ? errId : undefined}
        onChange={(e) => { setValue(e.target.value); setTouched(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
        hint={<>עד <Num>{NAME_MAX}</Num> תווים, שם ייחודי</>} />
      {touched && error && <p id={errId} className="mt-field-error" role="alert">{error}</p>}
    </Dialog>
  );
}

/** שורה בתיקייה/רשימה: כפתור שורה מלא, ופעולות (שינוי שם, מחיקה) שמופיעות בריחוף ובפוקוס */
function Row({ icon: Icon, name, meta, dataKey, onOpen, onRename, onDelete, kind, sub }) {
  return (
    <li className="lists-li">
      <button type="button" className="lists-row" data-key={dataKey} aria-label={`${kind} ${name}`} onClick={onOpen}>
        <Icon size={16} aria-hidden="true" className="lists-row-icon" />
        <span className="lists-row-text">
          <span className="lists-row-name" title={name}>{name}</span>
          {sub && <span className="lists-row-sub" title={typeof sub === 'string' ? sub : undefined}>{sub}</span>}
        </span>
        {meta && <span className="lists-row-meta">{meta}</span>}
        <ChevronLeft size={16} aria-hidden="true" className="lists-row-go" />
      </button>
      {(onRename || onDelete) && (
        <div className="lists-row-actions">
          {onRename && <Button variant="icon" size="sm" aria-label={`שינוי שם ${kind} ${name}`} title="שינוי שם" onClick={onRename}><Pencil size={16} aria-hidden="true" /></Button>}
          {onDelete && <Button variant="icon" size="sm" aria-label={`מחיקת ${kind} ${name}`} title="מחיקה" onClick={onDelete}><Trash2 size={16} aria-hidden="true" /></Button>}
        </div>
      )}
    </li>
  );
}

const countText = (n, one, many) => <><Num>{n}</Num> {n === 1 ? one : many}</>;
const folderSub = (s) => <>{countText(s.lists, 'רשימה', 'רשימות')} · {countText(s.vessels, 'כלי', 'כלים')}</>;

/** שלד משותף לשלוש הרמות: נתיב (2-3) / חיפוש / כותרת מקטע (שם, ספירה, פעולות) / תוכן שגולל לבדו */
function Skeleton({ crumbs, search, title, count, action, toolbar, removed, extra, children }) {
  const id = useId();
  return (
    <>
      {crumbs}
      <div className="lists-searchrow">{search}</div>
      <div className="lists-sechead">
        <h3 id={`${id}-h`} className="lists-sectitle" tabIndex={-1}>{title} (<Num className="sec">{count}</Num>)</h3>
        {removed}
        {action && <div className="lists-sechead-act">{action}</div>}
        {toolbar && <RovingBar label="פעולות הרשימה">{toolbar}</RovingBar>}
      </div>
      {extra}
      <div className="lists-scroll" role="region" aria-labelledby={`${id}-h`}>{children}</div>
    </>
  );
}

/** קבוצת אייקונים (toolbar) עם roving tabindex: חיצים (ב-RTL שמאלה מתקדם) ו-Home/End, ו-Tab יוצא מהשורה */
function RovingBar({ label, children }) {
  const ref = useRef(null);
  const cur = useRef(0);
  const items = () => [...ref.current.querySelectorAll('button.ib')];
  useEffect(() => {
    const all = items();
    if (cur.current >= all.length) cur.current = 0;
    all.forEach((b, i) => b.setAttribute('tabindex', i === cur.current ? '0' : '-1'));
  });
  const onFocus = (e) => { const i = items().indexOf(e.target); if (i >= 0) { cur.current = i; items().forEach((b, j) => b.setAttribute('tabindex', j === i ? '0' : '-1')); } };
  const onKey = (e) => {
    const all = items();
    const i = all.indexOf(document.activeElement);
    if (i < 0) return;
    const next = e.key === 'ArrowLeft' ? i + 1 : e.key === 'ArrowRight' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    all[(next + all.length) % all.length].focus();
  };
  return <div ref={ref} className="lists-actions" role="toolbar" aria-label={label} onFocus={onFocus} onKeyDown={onKey}>{children}</div>;
}

/** כפתור מתויג בכותרת המקטע (רמות 1 ו-2) */
function AddButton({ label, onClick }) {
  return <Button size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={onClick}>{label}</Button>;
}

/** תוצאות חיפוש כלליות (רמות 1 ו-2): מקובצות לתיקיות / רשימות / כלים, כל אחת עם ספירה */
function Results({ found, state, clearQ, openFolder, openList, openVessel }) {
  if (found.empty) {
    return <EmptyState title="לא נמצאו תיקיות, רשימות או כלים"><span>נסה מילה אחרת, או <Button variant="text" size="sm" onClick={clearQ}>הסר את החיפוש</Button>.</span></EmptyState>;
  }
  const group = (key, title, n, items) => n > 0 && (
    <section aria-label={title}><h3 className="lists-group">{title} · <Num>{n}</Num></h3>
      <ul className="ai-list lists-ul" aria-label={`${title} שנמצאו`}>{items}</ul>
    </section>
  );
  return (
    <>
      {group('f', 'תיקיות', found.folders.length, found.folders.map((f) => <Row key={f.id} icon={Folder} kind="תיקייה" name={f.name} dataKey={f.id} sub={folderSub(folderStats(state, f.id))} onOpen={() => openFolder(f.id)} />))}
      {group('l', 'רשימות', found.lists.length, found.lists.map(({ list, folder }) => <Row key={list.id} icon={ListIcon} kind="רשימה" name={list.name} sub={`תיקייה: ${folder.name}`} dataKey={list.id} meta={countText(list.ids.length, 'כלי', 'כלים')} onOpen={() => openList(list.id)} />))}
      {group('v', 'כלים', found.vessels.length, found.vessels.map(({ vessel, lists }) => <Row key={vessel.id} icon={Ship} kind="כלי" name={vessel.name} sub={`ברשימות: ${lists.map((x) => x.list.name).join(', ')}`} dataKey={vessel.id} onOpen={() => openVessel(vessel.id, lists[0].list.id)} />))}
    </>
  );
}
const resultCount = (f) => f.folders.length + f.lists.length + f.vessels.length;

/** רמה 1: תיקיות. עם חיפוש (2 תווים ומעלה): תוצאות מקובצות */
function Level1({ store, q, clearQ, patch, openFolder, openList, openVessel, ask, crumbs }) {
  const { state, folders } = store;
  const found = useMemo(() => searchAll(state, q, ALL_VESSELS, MAX_RESULTS), [state, q]);
  const sorted = sortedFolders(state);
  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key="l1" value={q} onChange={(v) => patch({ q: v })} label="חיפוש תיקייה, רשימה או כלי" placeholder="חיפוש תיקייה, רשימה או כלי" className="ai-search" />}
      title={found ? 'תוצאות' : 'תיקיות'} count={found ? resultCount(found) : folders.length}
      action={found ? null : <AddButton label="תיקייה חדשה" onClick={() => ask({ type: 'folder-new' })} />}>
      {found ? <Results found={found} state={state} clearQ={clearQ} openFolder={openFolder} openList={openList} openVessel={openVessel} /> : folders.length === 0 ? (
        <EmptyState title="אין תיקיות"><span>צור תיקייה חדשה כדי לארגן בה רשימות של כלים.</span></EmptyState>
      ) : (
        <ul className="ai-list lists-ul" aria-label="תיקיות">
          {sorted.map((f) => <Row key={f.id} icon={Folder} kind="תיקייה" name={f.name} dataKey={f.id} sub={folderSub(folderStats(state, f.id))} onOpen={() => openFolder(f.id)}
            onRename={() => ask({ type: 'folder-rename', id: f.id })} onDelete={() => ask({ type: 'folder-delete', id: f.id })} />)}
        </ul>
      )}
    </Skeleton>
  );
}

/** רמה 2: רשימות בתיקייה. החיפוש כללי (כמו ברמה 1) */
function Level2({ store, folder, q, clearQ, patch, openFolder, openList, openVessel, ask, crumbs }) {
  const { state } = store;
  const all = listsOf(state, folder.id).slice().sort((a, b) => a.name.localeCompare(b.name, 'he'));
  const found = useMemo(() => searchAll(state, q, ALL_VESSELS, MAX_RESULTS), [state, q]);
  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key={`l2-${folder.id}`} value={q} onChange={(v) => patch({ q: v })} label="חיפוש תיקייה, רשימה או כלי" placeholder="חיפוש תיקייה, רשימה או כלי" className="ai-search" />}
      title={found ? 'תוצאות' : 'רשימות'} count={found ? resultCount(found) : all.length}
      action={found ? null : <AddButton label="רשימה חדשה" onClick={() => ask({ type: 'list-new' })} />}>
      {found ? <Results found={found} state={state} clearQ={clearQ} openFolder={openFolder} openList={openList} openVessel={openVessel} /> : all.length === 0 ? (
        <EmptyState title="אין רשימות בתיקייה"><span>צור רשימה חדשה כדי להוסיף אליה כלים.</span></EmptyState>
      ) : (
        <ul className="ai-list lists-ul" aria-label={`רשימות בתיקייה ${folder.name}`}>
          {all.map((l) => <Row key={l.id} icon={ListIcon} kind="רשימה" name={l.name} dataKey={l.id} meta={countText(l.ids.length, 'כלי', 'כלים')} onOpen={() => openList(l.id)}
            onRename={() => ask({ type: 'list-rename', id: l.id })} onDelete={() => ask({ type: 'list-delete', id: l.id })} />)}
        </ul>
      )}
    </Skeleton>
  );
}

/** חלון הוספת כלי (רמה 3): לחיצה על תוצאה מוסיפה מיד והחלון נשאר פתוח */
function AddVesselPop({ list, store }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [added, setAdded] = useState([]);
  const [msg, setMsg] = useState('');
  const btn = useRef(null);
  const listId = useId();
  const qq = lower(query.trim());
  const results = useMemo(() => (qq.length >= 2 ? ALL_VESSELS.filter((v) => lower(v.name).includes(qq) || v.imo.includes(qq) || v.mmsi.includes(qq)).slice(0, MAX_RESULTS) : []), [qq]);
  const close = useCallback(() => { setOpen(false); setQuery(''); setAdded([]); setMsg(''); btn.current?.focus(); }, []);
  const add = (v) => {
    if (list.ids.includes(v.id)) return;
    if (store.addVessel(list.id, v.id).ok) { setAdded((a) => [...a, v.id]); setMsg(`${v.name} נוסף לרשימה`); }
  };
  const onKey = (e) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % results.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i - 1 + results.length) % results.length); }
    else if (e.key === 'Enter') { e.preventDefault(); add(results[Math.min(active, results.length - 1)]); }
  };
  const anchor = <IconButton icon={Plus} size="sm" className="accent" buttonRef={btn} label="הוספת כלי" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))} />;
  return (
    <Popover open={open} onClose={close} anchor={anchor} className="lists-addpop" panelProps={{ role: 'dialog', 'aria-label': 'הוספת כלי לרשימה' }}>
      <div className="lists-addhead"><strong title={list.name}>הוספת כלי לרשימה <span className="lists-addhead-name">{list.name}</span></strong><Button variant="icon" size="sm" aria-label="סגירה" title="סגירה" onClick={close}><X size={16} aria-hidden="true" /></Button></div>
      <input type="search" className="ui-input" autoFocus autoComplete="off" aria-label="חיפוש כלי להוספה" placeholder="שם כלי, IMO או MMSI" value={query}
        role="combobox" aria-expanded="true" aria-controls={listId} aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onKey} />
      {qq.length < 2 ? (qq.length === 1 ? <p className="lists-addhint">הקלד לפחות 2 תווים</p> : null) : results.length === 0 ? <p className="lists-addhint">לא נמצאו כלים</p> : (
        <ul className="lists-addlist" id={listId} role="listbox" aria-label="תוצאות">
          {results.map((v, i) => {
            const has = list.ids.includes(v.id);
            const just = added.includes(v.id);
            return (
              <li key={v.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} aria-disabled={has || undefined} data-vessel={v.id}
                className={`lists-addopt${i === active ? ' active' : ''}${has ? ' disabled' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => add(v)}>
                <span className="lists-addname"><strong><Ltr>{v.name}</Ltr></strong><Mono className="sec">{v.imo}</Mono></span>
                <span className="sec lists-addflag">{v.flag}</span>
                {has && <span className="lists-addstate">{just ? <><Check size={16} aria-hidden="true" /> נוסף לרשימה</> : 'כבר ברשימה'}</span>}
              </li>
            );
          })}
        </ul>
      )}
      <span className="sr-only" role="status">{msg}</span>
    </Popover>
  );
}

/** רמה 3: טבלת הכלים של הרשימה, בעמודות שנכנסות בפאנל בלי גלילה אופקית */
function Level3({ store, list, vessels, q, sort, selId, shown, plan, draftRange, setDraftRange, patch, focusVessel, onRemoved, removedMsg, crumbs, onFit, onMain, onExport, onCopy }) {
  const [pop, setPop] = useState(false);
  const rangeBtn = useRef(null);

  const s = lower(q.trim());
  const rows = useMemo(() => vessels.filter((v) => !s || lower(v.name).includes(s) || v.imo.includes(s) || v.mmsi.includes(s)).map((vessel) => ({ vessel })), [vessels, s]);
  const sorted = useMemo(() => sortRows(rows, SORT_COLS, sort), [rows, sort]);

  // ===== טווח ו"הצג" =====
  const closePop = useCallback(() => { setPop(false); rangeBtn.current?.focus(); }, []);
  const applyRange = (r) => {
    const abs = resolveRange(r); // קיצור נשמר כגבולות מוחלטים ברגע ההצגה
    const range = { from: abs.from, to: abs.to };
    setDraftRange(range);
    setPop(false);
    patch({ range });
    rangeBtn.current?.focus();
  };
  const empty = vessels.length === 0;
  const off = empty ? { disabled: true, disabledReason: 'הרשימה ריקה' } : {};

  // ריבוע הצבע: רק כשמסלולים מוצגים, ורק לכלי שמציירים לו מסלול (הצבע לפי המיקום ברשימה, לא לפי המיון)
  const colorById = useMemo(() => new Map(shown ? plan.tracked.map((t) => [t.vessel.id, t.vi]) : []), [shown, plan]);
  const columns = [
    { id: 'name', label: 'שם הכלי', weight: 42, sort: true, render: (r) => (
      <span className="lists-name">
        {colorById.has(r.vessel.id) && <VesselTag index={colorById.get(r.vessel.id)} />}
        <span className="lists-name-text">
          <Link to={`/vessels/${r.vessel.id}`} className="cell-link" title={r.vessel.name} onClick={(e) => e.stopPropagation()}><Ltr>{r.vessel.name}</Ltr></Link>
          <Mono className="lists-imo">{r.vessel.imo}</Mono>
        </span>
      </span>
    ) },
    { id: 'flag', label: 'דגל', weight: 22, sort: true, render: (r) => <span className="lists-cut" title={r.vessel.flag}>{r.vessel.flag}</span> },
    { id: 'type', label: 'סוג כלי', weight: 30, sort: true, render: (r) => <Ltr className="lists-cut lists-cut-ltr" title={r.vessel.type}>{r.vessel.type}</Ltr> },
    { id: 'remove', label: 'הסרה', srLabel: 'הסרה מהרשימה', weight: 6, render: (r) => (
      <Button variant="icon" size="sm" className="lists-rm" aria-label={`הסר את ${r.vessel.name} מהרשימה`} title="הסר מהרשימה" onClick={(e) => { e.stopPropagation(); store.removeVessel(list.id, r.vessel.id); onRemoved(r.vessel.id); }}><X size={16} aria-hidden="true" /></Button>
    ) },
  ];
  const toggleSort = (id) => patch({ sort: sort?.id === id ? (sort.dir === 'asc' ? { id, dir: 'desc' } : null) : { id, dir: 'asc' } });

  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key={`l3-${list.id}`} value={q} onChange={(v) => patch({ q: v })} label="סינון הטבלה" placeholder="סינון הטבלה (שם, IMO, MMSI)" className="ai-search" />}
      title="כלים" count={s ? `${rows.length}/${vessels.length}` : vessels.length}
      removed={<span className="lists-removed" role="status">{removedMsg}</span>}
      toolbar={<>
        <AddVesselPop list={list} store={store} />
        <IconButton icon={Download} size="sm" label="ייצוא CSV" {...off} onClick={onExport} />
        <IconButton icon={Copy} size="sm" label="העתקת מספרי IMO" {...off} onClick={onCopy} />
        <span className="lists-sep" aria-hidden="true" />
        <div className="lists-range">
          <IconButton icon={CalendarRange} size="sm" label="טווח תאריכים להצגת מסלולים" buttonRef={rangeBtn} pressed={!!shown && !empty} aria-haspopup="dialog" aria-expanded={pop}
            {...off} onClick={() => setPop((p) => !p)} />
          {pop && !empty && (
            <RangePopover range={{ ...resolveRange(draftRange), preset: draftRange.preset ?? null }} onApply={applyRange} onCancel={closePop} applyLabel="הצג"
              title="טווח תאריכים להצגת מסלולים" blockReason={null} className="lists-rangepop" />
          )}
        </div>
        <IconButton icon={Focus} size="sm" label="התמקדות בכל הכלים" {...off} onClick={onFit} />
        <IconButton icon={MapPinned} size="sm" label="פתיחה במפה הראשית" {...off} onClick={onMain} />
      </>}
      extra={shown && (
        <div className="lists-rangerow">
          <span className="lists-rangechip">
            <Num title={`${fmtFull(shown.from)} – ${fmtFull(shown.to)}`}>{rangeLabel(shown.from, shown.to)}</Num>
            <Chip tag>נתוני דמה</Chip>
            <IconButton icon={X} label="נקה מסלולים" side="bottom" align="end" onClick={() => patch({ range: null })} />
          </span>
          {plan.over > 0 && <p className="lists-note">מוצגים מסלולים ל-<Num>10</Num> הכלים הראשונים ברשימה<SpecNote>הצעה</SpecNote></p>}
          {plan.noData.length > 0 && <p className="lists-note"><Num>{plan.noData.length}</Num> כלים בלי מסלול<SpecNote>הצעה</SpecNote></p>}
        </div>
      )}>
      {vessels.length === 0 ? (
        <EmptyState title="הרשימה ריקה"><span>הוסף כלים בלחיצה על +.</span></EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState title="לא נמצאו כלים"><span>הסר את הסינון כדי לראות את כל הכלים ברשימה.</span></EmptyState>
      ) : (
        <TableCore caption={`כלים ברשימה ${list.name}`} columns={columns} rows={sorted} rowKey={(r) => r.vessel.id} stickyHead={false} className="lists-table"
          sort={sort} onSort={toggleSort} onRowClick={(r) => focusVessel(r.vessel)} selectedKey={selId} />
      )}
    </Skeleton>
  );
}

export default function ListsPage() {
  const store = useLists();
  const { state, folders, lists } = store;
  const [params, setParams] = useSearchParams();
  const [map, setMap] = useState(null);
  const [unit] = useUnit();
  const vs = useVesselSet();
  const navigate = useNavigate();
  const paramKey = params.toString();
  // מצב מה-URL: רמה, תיקייה, רשימה (מזהה לא קיים: חוזרים בשקט לרמה התקפה), חיפוש, מיון, כלי מודגש וטווח מוצג
  const view = useMemo(() => parseListsParams(paramKey, state), [paramKey, state]);
  const { level, folderId, listId, q, sort, selId, range: shown } = view;
  const folder = folders.find((f) => f.id === folderId) ?? null;
  const list = lists.find((l) => l.id === listId) ?? null;

  const [draftRange, setDraftRange] = useState(() => shown ?? DEFAULT_RANGE); // הטווח האחרון: נשאר בין רשימות ומוצע בפתיחה הבאה
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(''); // הכרזת status לפעולות שמשנות נתונים
  const [removedMsg, setRemovedMsg] = useState('');
  const kbd = useRef(false); // האם הקלט האחרון היה מקלדת
  const clearQ = () => patch({ q: '' });

  /** ניווט: רשומת היסטוריה חדשה (אחורה בדפדפן עולה רמה); replace לשינוי חיפוש, מיון והדגשה */
  const nav = useCallback((next, replace = false) => setParams(buildListsParams(next, state), { replace }), [setParams, state]);
  const here = { folderId, listId, q, sort, selId, range: shown };
  const patch = (changes) => nav({ ...here, ...changes }, true);
  const go = (next, focusKey) => { focusReq.key = focusKey; nav(next); };
  const goRoot = (focusKey = 'title') => go({}, focusKey);
  const openFolder = (id) => go({ folderId: id }, 'title');
  const openList = (id) => go({ folderId: folderOf(state, id)?.id, listId: id }, 'title');
  const openVessel = (vid, lid) => go({ folderId: folderOf(state, lid)?.id, listId: lid, selId: vid }, 'title');
  // מעבר רמה: הפוקוס לכותרת הרמה החדשה, ובחזרה לשורה שממנה יצאו
  useEffect(() => {
    const k = focusReq.key;
    if (!k) return;
    focusReq.key = null;
    const el = k === 'title' ? (document.querySelector('.lists-panel .lists-crumb.current') ?? document.querySelector('.lists-panel .lists-sectitle')) : document.querySelector(`[data-key="${k}"]`);
    if (!el) return;
    if (!kbd.current) { el.setAttribute('data-noring', ''); el.addEventListener('blur', () => el.removeAttribute('data-noring'), { once: true }); } // פוקוס תוכנתי אחרי לחיצת עכבר: בלי טבעת
    el.focus();
  }, [level, folderId, listId]);
  useEffect(() => {
    if (!removedMsg) return undefined;
    const t = setTimeout(() => setRemovedMsg(''), 3000);
    return () => clearTimeout(t);
  }, [removedMsg]);

  // ===== פעולות שמשנות נתונים (דיאלוגים) =====
  const ask = (d) => setDialog(d);
  const close = () => setDialog(null);
  const doDeleteFolder = (id) => {
    store.deleteFolder(id);
    close();
    setNotice('התיקייה נמחקה');
    if (folderId === id) goRoot();
  };
  const askDeleteFolder = (d) => {
    const n = listsOf(state, d.id).length;
    if (n === 0) doDeleteFolder(d.id); // תיקייה ריקה: בלי אישור נוסף
    else setDialog(d);
  };
  const dlg = (() => {
    if (!dialog) return null;
    const { type, id } = dialog;
    if (type === 'folder-new') {
      return <NameDialog title="תיקייה חדשה" label="שם התיקייה" validate={(v) => validateFolderName(v, folders)} confirmLabel="צור"
        onConfirm={(v) => { if (store.createFolder(v).ok) { close(); setNotice('התיקייה נוצרה'); } }} onClose={close} />;
    }
    if (type === 'folder-rename') {
      const f = folders.find((x) => x.id === id);
      return f && <NameDialog title="שינוי שם התיקייה" label="שם התיקייה" initial={f.name} validate={(v) => validateFolderName(v, folders, id)} confirmLabel="שמור"
        onConfirm={(v) => { if (store.renameFolder(id, v).ok) { close(); setNotice('שם התיקייה שונה'); } }} onClose={close} />;
    }
    if (type === 'folder-delete') {
      const f = folders.find((x) => x.id === id);
      const n = f ? listsOf(state, id).length : 0;
      return f && <Dialog title="מחיקת תיקייה" onClose={close} footer={<><Button variant="primary" onClick={() => doDeleteFolder(id)}>מחק</Button><Button onClick={close}>ביטול</Button></>}>
        <p>למחוק את התיקייה "{f.name}" ואת {n} {n === 1 ? 'הרשימה' : 'הרשימות'} שבה? הכלים עצמם לא יימחקו.</p>
      </Dialog>;
    }
    if (type === 'list-new') {
      if (!folder) return null;
      return <NameDialog title="רשימה חדשה" label="שם הרשימה" validate={(v) => validateListName(v, lists, folder.id)} confirmLabel="צור"
        onConfirm={(v) => {
          const r = store.createList(folder.id, v);
          if (!r.ok) return;
          close();
          setNotice('הרשימה נוצרה');
          if (level === 3) go({ folderId: folder.id, listId: r.id }, 'title'); // מרשימה פתוחה: נכנסים לחדשה
        }} onClose={close} />;
    }
    if (type === 'list-rename') {
      const l = lists.find((x) => x.id === id);
      return l && <NameDialog title="שינוי שם הרשימה" label="שם הרשימה" initial={l.name} validate={(v) => validateListName(v, lists, l.folderId, id)} confirmLabel="שמור"
        onConfirm={(v) => { if (store.renameList(id, v).ok) { close(); setNotice('שם הרשימה שונה'); } }} onClose={close} />;
    }
    if (type === 'to-main') {
      return <Dialog title="פתיחה במפה הראשית" onClose={close} footer={<><Button variant="primary" onClick={sendToMain}>המשך</Button><Button onClick={close}>ביטול</Button></>}>
        <p>הסט הנוכחי יוחלף בכלי הרשימה (עד {MAX_SET} הראשונים). להמשיך?</p>
      </Dialog>;
    }
    if (type === 'list-delete') {
      const l = lists.find((x) => x.id === id);
      return l && <Dialog title="מחיקת רשימה" onClose={close} footer={<>
        <Button variant="primary" onClick={() => { store.deleteList(id); close(); setNotice('הרשימה נמחקה'); if (listId === id) go({ folderId: l.folderId }, 'title'); }}>מחק</Button>
        <Button onClick={close}>ביטול</Button>
      </>}><p>למחוק את הרשימה "{l.name}"? הכלים עצמם לא יימחקו.</p></Dialog>;
    }
    return null;
  })();

  // ===== המפה לפי רמה: כל הכלים / כלי התיקייה / כלי הרשימה =====
  const idsKey = idsKeyOf(state, level, folderId, list);
  const vessels = useMemo(() => resolveVessels(idsKey), [idsKey]);
  const mapVessels = useMemo(() => vessels.map((v) => ({ ...v, risk: mapRisk(v.risk) })), [vessels]);
  const plan = useMemo(() => planTracks(level === 3 ? vessels : []), [vessels, level]);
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

  // בכל מעבר רמה (או החלפת תיקייה/רשימה) המפה מתכווננת לכלים המוצגים
  const fitFor = useRef('');
  useEffect(() => {
    if (!map) return;
    const key = `${level}:${folderId}:${listId}`;
    if (fitFor.current === key) return;
    fitFor.current = key;
    if (!vessels.length) return;
    const lats = vessels.map((v) => v.lat), lons = vessels.map((v) => v.lon);
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 80, maxZoom: 6, duration: 600 });
  }, [map, level, folderId, listId, vessels]);

  const fitAll = () => {
    if (!map || !vessels.length) return;
    const lats = vessels.map((v) => v.lat), lons = vessels.map((v) => v.lon);
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 80, maxZoom: 6, duration: 600 });
  };
  const exportCsv = () => { downloadCsv(buildListCsv(vessels), csvFileName(list.name)); setNotice(`יוצאו ${vessels.length} כלים ל-CSV`); };
  const copyImos = async () => {
    const text = imoLines(vessels);
    let done = false;
    try { await navigator.clipboard.writeText(text); done = true; } catch { /* הלוח חסום: חלופה בשדה מוסתר */ }
    if (!done) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.className = 'sr-only';
      document.body.appendChild(ta); ta.select();
      try { done = document.execCommand('copy'); } catch { /* */ }
      ta.remove();
    }
    setNotice(done ? `הועתקו ${vessels.length} מספרי IMO` : 'ההעתקה נחסמה בדפדפן');
  };
  function sendToMain() {
    vs.state.ids.forEach((id) => vs.remove(id));
    vessels.slice(0, MAX_SET).forEach((v) => vs.add(v.id));
    close();
    navigate('/');
  }
  const askMain = () => (vs.state.ids.length ? ask({ type: 'to-main' }) : sendToMain());
  const focusVessel = (v) => {
    patch({ selId: v.id });
    map?.easeTo({ center: [v.lon, v.lat], zoom: Math.max(map.getZoom(), 6), duration: 600 });
  };
  const onMapSelect = (id) => { if (level === 3 && list.ids.includes(id)) patch({ selId: id }); };
  useEffect(() => { if (selId) document.querySelector('.lists-table tr.selected')?.scrollIntoView({ block: 'nearest' }); }, [selId]);

  // ===== נתיב (רמות 2 ו-3): מתחיל ב"כל התיקיות", הפריט האחרון הוא הנוכחי =====
  const crumb = (label, onClick, current) => (current
    ? <span className="lists-crumb current" aria-current="page" tabIndex={-1} title={label}>{label}</span>
    : <button type="button" className="lists-crumb" onClick={onClick} title={label}>{label}</button>);
  const sep = <ChevronLeft size={16} aria-hidden="true" className="lists-crumb-sep" />;
  const crumbs = level === 1 ? null : (
    <nav className="lists-crumbs" aria-label="נתיב">
      {crumb('כל התיקיות', () => goRoot(), false)}
      {folder && <>{sep}{crumb(folder.name, () => go({ folderId: folder.id }, 'title'), level === 2)}</>}
      {list && <>{sep}{crumb(list.name, null, true)}</>}
    </nav>
  );
  const common = { store, q, clearQ, patch, openFolder, openList, openVessel, crumbs };

  return (
    <div className="workspace lists" onKeyDownCapture={() => { kbd.current = true; }} onPointerDownCapture={() => { kbd.current = false; }}>
      <section className="panel lists-panel" aria-label="רשימות">
        <div className="panel-body flush">
          {level === 1 && <Level1 {...common} ask={(d) => (d.type === 'folder-delete' ? askDeleteFolder(d) : ask(d))} />}
          {level === 2 && folder && <Level2 {...common} folder={folder} ask={(d) => (d.type === 'folder-delete' ? askDeleteFolder(d) : ask(d))} />}
          {level === 3 && list && <Level3 key={list.id} {...common} list={list} vessels={vessels} sort={sort} selId={selId} shown={shown} plan={plan}
            draftRange={draftRange} setDraftRange={setDraftRange} onFit={fitAll} onMain={askMain} onExport={exportCsv} onCopy={copyImos} focusVessel={focusVessel}
            onRemoved={(vid) => { setRemovedMsg('הכלי הוסר מהרשימה'); if (selId === vid) patch({ selId: null }); }} removedMsg={removedMsg} />}
        </div>
      </section>
      <div className="map-col">
        <MapView vessels={mapVessels} selectedId={selId ?? undefined} onMapReady={setMap} onSelect={onMapSelect} />
      </div>
      <div className="sr-only" role="status">{notice}</div>
      {dlg}
    </div>
  );
}
