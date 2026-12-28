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
import ActionPopover from '../ui/ActionPopover';
import Button from '../ui/Button';
import Chip from '../ui/Chip';
import Dialog from '../ui/Dialog';
import IconButton from '../ui/IconButton';
import { Ltr, Mono, Num } from '../ui/Ltr';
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

/** מצב חלון הפעולה הפתוח ברמה (אחד בלבד), והמפעיל שאליו חוזר הפוקוס */
function useAction() {
  const [act, setAct] = useState(null);
  const openerRef = useRef(null);
  const open = (a, e) => {
    if (act && act.kind === a.kind && act.id === a.id) { close(); return; }
    openerRef.current = e?.currentTarget ?? null;
    setAct(a);
  };
  function close() {
    setAct(null);
    const el = openerRef.current;
    if (el?.isConnected) el.focus();
  }
  const done = () => setAct(null); // הפעולה ניווטה או שהמפעיל נעלם: בלי החזרת פוקוס
  const is = (kind, id) => !!act && act.kind === kind && act.id === id;
  return { act, open, close, done, is, openerRef };
}

/** חלון שם (יצירה או שינוי שם של תיקייה/רשימה): שגיאת ולידציה מתחת לשדה, והחלון לא נסגר */
function NamePop({ title, label, initial = '', validate, primary, onSubmit, anchorEl, openerRef, onClose }) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const error = validate(value);
  const errId = useId();
  const submit = () => {
    setTouched(true);
    if (!error) onSubmit(value);
  };
  return (
    <ActionPopover anchorEl={anchorEl} openerRef={openerRef} title={title} onClose={onClose}
      actions={<><Button variant="primary" size="sm" onClick={submit}>{primary}</Button><Button size="sm" onClick={onClose}>ביטול</Button></>}>
      <TextField label={label} value={value} autoComplete="off" data-autofocus data-select={initial ? '' : undefined} aria-invalid={touched && !!error} aria-describedby={touched && error ? errId : undefined}
        onChange={(e) => { setValue(e.target.value); setTouched(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
        hint={<>עד <Num>{NAME_MAX}</Num> תווים, שם ייחודי</>} />
      {touched && error && <p id={errId} className="mt-field-error" role="alert">{error}</p>}
    </ActionPopover>
  );
}

/** חלון הוספת כלים (רמה 3): "הוסף" מוסיף מיד והחלון נשאר פתוח; כלי שנוסף כאן אפשר להסיר, כלי שכבר היה ברשימה לא */
function AddVesselsPop({ list, store, anchorEl, openerRef, onClose, onRemoved }) {
  const [query, setQuery] = useState('');
  const [added, setAdded] = useState([]);
  const [msg, setMsg] = useState('');
  const qq = lower(query.trim());
  const results = useMemo(() => (qq.length >= 2 ? ALL_VESSELS.filter((v) => lower(v.name).includes(qq) || v.imo.includes(qq) || v.mmsi.includes(qq)).slice(0, MAX_RESULTS) : []), [qq]);
  const toggle = (v) => {
    if (!list.ids.includes(v.id)) {
      if (store.addVessel(list.id, v.id).ok) { setAdded((a) => [...a, v.id]); setMsg(`${v.name} נוסף לרשימה`); }
    } else if (added.includes(v.id)) {
      store.removeVessel(list.id, v.id);
      setAdded((a) => a.filter((x) => x !== v.id));
      setMsg(`${v.name} הוסר מהרשימה`);
      onRemoved(v.id);
    }
  };
  return (
    <ActionPopover anchorEl={anchorEl} openerRef={openerRef} title="הוספת כלים" subtitle={list.name} onClose={onClose} className="ap-add"
      actions={<Button variant="primary" size="sm" onClick={onClose}>סיום</Button>}>
      <input type="search" className="ui-input" data-autofocus autoComplete="off" aria-label="חיפוש כלי להוספה" placeholder="שם כלי, IMO או MMSI" value={query} onChange={(e) => setQuery(e.target.value)} />
      {qq.length === 1 && <p className="ap-hint">הקלד לפחות 2 תווים</p>}
      {qq.length >= 2 && results.length === 0 && <p className="ap-hint">לא נמצאו כלים</p>}
      {results.length > 0 && (
        <ul className="ap-results" aria-label="תוצאות">
          {results.map((v) => {
            const has = list.ids.includes(v.id);
            const just = added.includes(v.id);
            return (
              <li key={v.id} className="ap-vessel" data-vessel={v.id}>
                <span className="ap-vessel-main">
                  <strong><Ltr>{v.name}</Ltr></strong>
                  <span className="ap-vessel-sub"><Mono>{v.imo}</Mono> · {v.flag} · <Ltr>{v.type}</Ltr></span>
                </span>
                {has && !just ? <span className="ap-already">כבר ברשימה</span> : just ? (
                  <Button variant="text" size="sm" className="ap-added" aria-label={`הסר את ${v.name} מהרשימה`} title="הסר מהרשימה" icon={<Check size={16} aria-hidden="true" />} onClick={() => toggle(v)}>נוסף</Button>
                ) : (
                  <Button variant="text" size="sm" aria-label={`הוסף את ${v.name}`} onClick={() => toggle(v)}>הוסף</Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <span className="sr-only" role="status">{msg}</span>
    </ActionPopover>
  );
}

/** שורה בתיקייה/רשימה: כפתור שורה מלא, ופעולות (שינוי שם, מחיקה) שמופיעות בריחוף ובפוקוס */
function Row({ icon: Icon, name, meta, dataKey, onOpen, onRename, onDelete, kind, sub, renaming }) {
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
        <div className={`lists-row-actions${renaming ? ' open' : ''}`}>
          {onRename && <Button variant="icon" size="sm" aria-label={`שינוי שם ${kind} ${name}`} title="שינוי שם" aria-haspopup="dialog" aria-expanded={!!renaming} onClick={onRename}><Pencil size={16} aria-hidden="true" /></Button>}
          {onDelete && <Button variant="icon" size="sm" aria-label={`מחיקת ${kind} ${name}`} title="מחיקה" onClick={onDelete}><Trash2 size={16} aria-hidden="true" /></Button>}
        </div>
      )}
    </li>
  );
}

const countText = (n, one, many) => <><Num>{n}</Num> {n === 1 ? one : many}</>;
const folderSub = (s) => <>{countText(s.lists, 'רשימה', 'רשימות')} · {countText(s.vessels, 'כלי', 'כלים')}</>;

/** שלד משותף לשלוש הרמות: נתיב (2-3) / חיפוש / כותרת מקטע (שם, ספירה, פעולות) / תוכן שגולל לבדו */
function Skeleton({ crumbs, search, title, count, action, toolbar, removed, extra, popover, children }) {
  const id = useId();
  const [headEl, setHeadEl] = useState(null);
  return (
    <>
      {crumbs}
      <div className="lists-searchrow">{search}</div>
      <div className="lists-sechead" ref={setHeadEl}>
        <h3 id={`${id}-h`} className="lists-sectitle" tabIndex={-1}>{title} (<Num className="sec">{count}</Num>)</h3>
        {removed}
        {action && <div className="lists-sechead-act">{action}</div>}
        {toolbar && <RovingBar label="פעולות הרשימה">{toolbar}</RovingBar>}
      </div>
      {extra}
      <div className="lists-scroll" role="region" aria-labelledby={`${id}-h`}>{children}</div>
      {popover?.(headEl)}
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
function AddButton({ label, expanded, onClick }) {
  return <Button size="sm" icon={<Plus size={16} aria-hidden="true" />} aria-haspopup="dialog" aria-expanded={expanded} onClick={onClick}>{label}</Button>;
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
function Level1({ store, q, clearQ, patch, openFolder, openList, openVessel, ask, notify, crumbs }) {
  const { state, folders } = store;
  const A = useAction();
  const found = useMemo(() => searchAll(state, q, ALL_VESSELS, MAX_RESULTS), [state, q]);
  const sorted = sortedFolders(state);
  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key="l1" value={q} onChange={(v) => patch({ q: v })} label="חיפוש תיקייה, רשימה או כלי" placeholder="חיפוש תיקייה, רשימה או כלי" className="ai-search" />}
      title={found ? 'תוצאות' : 'תיקיות'} count={found ? resultCount(found) : folders.length}
      action={found ? null : <AddButton label="תיקייה חדשה" expanded={A.is('folder-new')} onClick={(e) => A.open({ kind: 'folder-new' }, e)} />}
      popover={(headEl) => (A.is('folder-new') ? (
        <NamePop title="תיקייה חדשה" label="שם התיקייה" validate={(v) => validateFolderName(v, folders)} primary="יצירה" anchorEl={headEl} openerRef={A.openerRef} onClose={A.close}
          onSubmit={(v) => { const r = store.createFolder(v); if (r.ok) { notify('התיקייה נוצרה'); A.close(); } }} />
      ) : A.act?.kind === 'folder-rename' ? (() => { const f = folders.find((x) => x.id === A.act.id); return f && (
        <NamePop title="שינוי שם התיקייה" label="שם התיקייה" initial={f.name} validate={(v) => validateFolderName(v, folders, f.id)} primary="שמירה" anchorEl={A.act.rowEl} openerRef={A.openerRef} onClose={A.close}
          onSubmit={(v) => { if (store.renameFolder(f.id, v).ok) { notify('שם התיקייה שונה'); A.close(); } }} />
      ); })() : null)}>
      {found ? <Results found={found} state={state} clearQ={clearQ} openFolder={openFolder} openList={openList} openVessel={openVessel} /> : folders.length === 0 ? (
        <EmptyState title="אין תיקיות"><span>צור תיקייה חדשה כדי לארגן בה רשימות של כלים.</span></EmptyState>
      ) : (
        <ul className="ai-list lists-ul" aria-label="תיקיות">
          {sorted.map((f) => <Row key={f.id} icon={Folder} kind="תיקייה" name={f.name} dataKey={f.id} sub={folderSub(folderStats(state, f.id))} onOpen={() => openFolder(f.id)} renaming={A.is('folder-rename', f.id)}
            onRename={(e) => A.open({ kind: 'folder-rename', id: f.id, rowEl: e.currentTarget.closest('.lists-li') }, e)} onDelete={() => ask({ type: 'folder-delete', id: f.id })} />)}
        </ul>
      )}
    </Skeleton>
  );
}

/** רמה 2: רשימות בתיקייה. החיפוש כללי (כמו ברמה 1) */
function Level2({ store, folder, q, clearQ, patch, openFolder, openList, openVessel, ask, notify, crumbs }) {
  const { state, lists } = store;
  const A = useAction();
  const all = listsOf(state, folder.id).slice().sort((a, b) => a.name.localeCompare(b.name, 'he'));
  const found = useMemo(() => searchAll(state, q, ALL_VESSELS, MAX_RESULTS), [state, q]);
  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key={`l2-${folder.id}`} value={q} onChange={(v) => patch({ q: v })} label="חיפוש תיקייה, רשימה או כלי" placeholder="חיפוש תיקייה, רשימה או כלי" className="ai-search" />}
      title={found ? 'תוצאות' : 'רשימות'} count={found ? resultCount(found) : all.length}
      action={found ? null : <AddButton label="רשימה חדשה" expanded={A.is('list-new')} onClick={(e) => A.open({ kind: 'list-new' }, e)} />}
      popover={(headEl) => (A.is('list-new') ? (
        <NamePop title="רשימה חדשה" label="שם הרשימה" validate={(v) => validateListName(v, lists, folder.id)} primary="יצירה" anchorEl={headEl} openerRef={A.openerRef} onClose={A.close}
          onSubmit={(v) => { const r = store.createList(folder.id, v); if (r.ok) { notify('הרשימה נוצרה'); A.close(); } }} />
      ) : A.act?.kind === 'list-rename' ? (() => { const l = lists.find((x) => x.id === A.act.id); return l && (
        <NamePop title="שינוי שם הרשימה" label="שם הרשימה" initial={l.name} validate={(v) => validateListName(v, lists, l.folderId, l.id)} primary="שמירה" anchorEl={A.act.rowEl} openerRef={A.openerRef} onClose={A.close}
          onSubmit={(v) => { if (store.renameList(l.id, v).ok) { notify('שם הרשימה שונה'); A.close(); } }} />
      ); })() : null)}>
      {found ? <Results found={found} state={state} clearQ={clearQ} openFolder={openFolder} openList={openList} openVessel={openVessel} /> : all.length === 0 ? (
        <EmptyState title="אין רשימות בתיקייה"><span>צור רשימה חדשה כדי להוסיף אליה כלים.</span></EmptyState>
      ) : (
        <ul className="ai-list lists-ul" aria-label={`רשימות בתיקייה ${folder.name}`}>
          {all.map((l) => <Row key={l.id} icon={ListIcon} kind="רשימה" name={l.name} dataKey={l.id} meta={countText(l.ids.length, 'כלי', 'כלים')} onOpen={() => openList(l.id)} renaming={A.is('list-rename', l.id)}
            onRename={(e) => A.open({ kind: 'list-rename', id: l.id, rowEl: e.currentTarget.closest('.lists-li') }, e)} onDelete={() => ask({ type: 'list-delete', id: l.id })} />)}
        </ul>
      )}
    </Skeleton>
  );
}

/** רמה 3: טבלת הכלים של הרשימה, בעמודות שנכנסות בפאנל בלי גלילה אופקית */
function Level3({ store, list, vessels, q, sort, selId, shown, plan, draftRange, setDraftRange, patch, focusVessel, onRemoved, removedMsg, crumbs, onFit, onMain, onExport, onCopy, notify }) {
  const A = useAction();

  const s = lower(q.trim());
  const rows = useMemo(() => vessels.filter((v) => !s || lower(v.name).includes(s) || v.imo.includes(s) || v.mmsi.includes(s)).map((vessel) => ({ vessel })), [vessels, s]);
  const sorted = useMemo(() => sortRows(rows, SORT_COLS, sort), [rows, sort]);

  // ===== טווח ו"הצג" =====
  const applyRange = (r) => {
    const abs = resolveRange(r); // קיצור נשמר כגבולות מוחלטים ברגע ההצגה
    const range = { from: abs.from, to: abs.to };
    setDraftRange(range);
    patch({ range });
    A.close();
  };
  const clearRoutes = () => { patch({ range: null }); notify('המסלולים נוקו'); A.close(); };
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
        <IconButton icon={Plus} size="sm" className="accent" label="הוספת כלים לרשימה" aria-haspopup="dialog" aria-expanded={A.is('add')} onClick={(e) => A.open({ kind: 'add' }, e)} />
        <IconButton icon={Download} size="sm" label="ייצוא CSV" {...off} onClick={onExport} />
        <IconButton icon={Copy} size="sm" label="העתקת מספרי IMO" {...off} onClick={onCopy} />
        <span className="lists-sep" aria-hidden="true" />
        <IconButton icon={CalendarRange} size="sm" label={shown && !empty ? `טווח תאריכים: ${rangeLabel(shown.from, shown.to)}. מסלולים מוצגים` : 'טווח תאריכים להצגת מסלולים'} pressed={!!shown && !empty} aria-haspopup="dialog" aria-expanded={A.is('range')}
          {...off} onClick={(e) => A.open({ kind: 'range' }, e)} />
        <IconButton icon={Focus} size="sm" label="התמקדות בכל הכלים" {...off} onClick={onFit} />
        <IconButton icon={MapPinned} size="sm" label="פתיחה במפה הראשית" {...off} onClick={onMain} />
      </>}
      extra={shown && (
        <div className="lists-rangerow">
          <span className="lists-rangechip">
            <Num title={`${fmtFull(shown.from)} – ${fmtFull(shown.to)}`}>{rangeLabel(shown.from, shown.to)}</Num>
            <Button variant="text" size="sm" icon={<X size={16} aria-hidden="true" />} onClick={clearRoutes}>נקה מסלולים</Button>
            <Chip tag>נתוני דמה</Chip>
          </span>
          {plan.over > 0 && <p className="lists-note">מוצגים מסלולים ל-<Num>10</Num> הכלים הראשונים ברשימה<SpecNote>הצעה</SpecNote></p>}
          {plan.noData.length > 0 && <p className="lists-note"><Num>{plan.noData.length}</Num> כלים בלי מסלול<SpecNote>הצעה</SpecNote></p>}
        </div>
      )}
      popover={(headEl) => (A.is('add') ? (
        <AddVesselsPop list={list} store={store} anchorEl={headEl} openerRef={A.openerRef} onClose={A.close} onRemoved={onRemoved} />
      ) : A.is('range') && !empty ? (
        <ActionPopover title="טווח תאריכים" anchorEl={headEl} openerRef={A.openerRef} onClose={A.close}>
          <RangePopover embedded range={{ ...resolveRange(draftRange), preset: draftRange.preset ?? null }} onApply={applyRange} onCancel={A.close} applyLabel="הצג" cancelLabel={shown ? 'סגור' : 'ביטול'} onClear={shown ? clearRoutes : undefined} blockReason={null} />
        </ActionPopover>
      ) : null)}>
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
    if (type === 'folder-delete') {
      const f = folders.find((x) => x.id === id);
      const n = f ? listsOf(state, id).length : 0;
      return f && <Dialog title="מחיקת תיקייה" onClose={close} footer={<><Button variant="primary" onClick={() => doDeleteFolder(id)}>מחק</Button><Button onClick={close}>ביטול</Button></>}>
        <p>למחוק את התיקייה "{f.name}" ואת {n} {n === 1 ? 'הרשימה' : 'הרשימות'} שבה? הכלים עצמם לא יימחקו.</p>
      </Dialog>;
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
          {level === 1 && <Level1 {...common} notify={setNotice} ask={(d) => (d.type === 'folder-delete' ? askDeleteFolder(d) : ask(d))} />}
          {level === 2 && folder && <Level2 {...common} notify={setNotice} folder={folder} ask={(d) => (d.type === 'folder-delete' ? askDeleteFolder(d) : ask(d))} />}
          {level === 3 && list && <Level3 key={list.id} {...common} notify={setNotice} list={list} vessels={vessels} sort={sort} selId={selId} shown={shown} plan={plan}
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
