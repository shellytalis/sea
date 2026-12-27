import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarRange, ChevronLeft, ChevronRight, Folder, List as ListIcon, Pencil, Plus, X } from 'lucide-react';
import MapView from '../components/MapView';
import { RangePopover } from '../components/map-tools/Toolbars';
import { EXTRA_VESSELS, VESSELS, getVessel } from '../data/vessels';
import {
  NAME_MAX, folderOf, folderStats, listsOf, searchAll, sortedFolders, validateFolderName, validateListName, vesselIdsOf,
} from '../lists/model';
import { buildListsParams, parseListsParams, planTracks, rangeHours } from '../lists/url';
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
import IconButton from '../ui/IconButton';
import { Ltr, Mono, Num } from '../ui/Ltr';
import Panel from '../ui/Panel';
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
const NO_DATA = 'אין נתון';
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
          {sub && <span className="lists-row-sub" title={sub}>{sub}</span>}
        </span>
        <span className="lists-row-meta">{meta}</span>
        <ChevronLeft size={16} aria-hidden="true" className="lists-row-go" />
      </button>
      {(onRename || onDelete) && (
        <div className="lists-row-actions">
          {onRename && <Button variant="icon" size="sm" aria-label={`שינוי שם ${kind} ${name}`} onClick={onRename}><Pencil size={16} aria-hidden="true" /></Button>}
          {onDelete && <Button variant="icon" size="sm" aria-label={`מחיקת ${kind} ${name}`} onClick={onDelete}><X size={16} aria-hidden="true" /></Button>}
        </div>
      )}
    </li>
  );
}

const countText = (n, one, many) => <><Num>{n}</Num> {n === 1 ? one : many}</>;
const folderMeta = (s) => <>{countText(s.lists, 'רשימה', 'רשימות')} · {countText(s.vessels, 'כלי', 'כלים')}</>;

/** רמה 1: חיפוש ותיקיות. עם חיפוש (2 תווים ומעלה): תוצאות מקובצות תיקיות / רשימות / כלים */
function Level1({ store, q, clearQ, patch, openFolder, openList, openVessel, ask }) {
  const { state, folders } = store;
  const found = useMemo(() => searchAll(state, q, ALL_VESSELS, MAX_RESULTS), [state, q]);
  const sorted = sortedFolders(state);
  const listMeta = (l) => countText(l.ids.length, 'כלי', 'כלים');
  return (
    <>
      <div className="lists-search">
        <SearchField key="l1" value={q} onChange={(v) => patch({ q: v })} label="חיפוש תיקייה, רשימה או כלי" placeholder="חיפוש תיקייה, רשימה או כלי (שם, IMO, MMSI)" className="ai-search" />
      </div>
      <div className="lists-scroll">
        {found ? (
          found.empty ? (
            <EmptyState title="לא נמצאו תיקיות, רשימות או כלים"><span>נסה מילה אחרת, או <Button variant="text" size="sm" onClick={clearQ}>הסר את החיפוש</Button>.</span></EmptyState>
          ) : (
            <>
              {found.folders.length > 0 && (
                <section aria-label="תיקיות"><h3 className="lists-group">תיקיות</h3>
                  <ul className="ai-list lists-ul" aria-label="תיקיות שנמצאו">
                    {found.folders.map((f) => <Row key={f.id} icon={Folder} kind="תיקייה" name={f.name} dataKey={f.id} meta={folderMeta(folderStats(state, f.id))} onOpen={() => openFolder(f.id)} />)}
                  </ul>
                </section>
              )}
              {found.lists.length > 0 && (
                <section aria-label="רשימות"><h3 className="lists-group">רשימות</h3>
                  <ul className="ai-list lists-ul" aria-label="רשימות שנמצאו">
                    {found.lists.map(({ list, folder }) => <Row key={list.id} icon={ListIcon} kind="רשימה" name={list.name} sub={`תיקייה: ${folder.name}`} dataKey={list.id} meta={listMeta(list)} onOpen={() => openList(list.id)} />)}
                  </ul>
                </section>
              )}
              {found.vessels.length > 0 && (
                <section aria-label="כלים"><h3 className="lists-group">כלים</h3>
                  <ul className="ai-list lists-ul" aria-label="כלים שנמצאו">
                    {found.vessels.map(({ vessel, lists }) => <Row key={vessel.id} icon={ListIcon} kind="כלי" name={vessel.name} sub={`ברשימות: ${lists.map((x) => x.list.name).join(', ')}`} dataKey={vessel.id} meta={<Mono>{vessel.imo}</Mono>} onOpen={() => openVessel(vessel.id, lists[0].list.id)} />)}
                  </ul>
                </section>
              )}
            </>
          )
        ) : folders.length === 0 ? (
          <>
            <EmptyState title="אין תיקיות עדיין"><span>צור תיקייה כדי לארגן בה רשימות של כלים.</span></EmptyState>
            <div className="lists-empty-act"><Button variant="primary" icon={<Plus size={16} aria-hidden="true" />} onClick={() => ask({ type: 'folder-new' })}>תיקייה חדשה</Button></div>
          </>
        ) : (
          <>
            <div className="lists-bar">
              <Button size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={() => ask({ type: 'folder-new' })}>תיקייה חדשה</Button>
            </div>
            <ul className="ai-list lists-ul" aria-label="תיקיות">
              {sorted.map((f) => <Row key={f.id} icon={Folder} kind="תיקייה" name={f.name} dataKey={f.id} meta={folderMeta(folderStats(state, f.id))} onOpen={() => openFolder(f.id)}
                onRename={() => ask({ type: 'folder-rename', id: f.id })} onDelete={() => ask({ type: 'folder-delete', id: f.id })} />)}
            </ul>
          </>
        )}
      </div>
    </>
  );
}

/** רמה 2: רשימות בתיקייה, עם סינון לפי שם */
function Level2({ store, folder, q, clearQ, patch, openList, ask }) {
  const all = listsOf(store.state, folder.id);
  const s = lower(q.trim());
  const shown = all.filter((l) => !s || lower(l.name).includes(s)).sort((a, b) => a.name.localeCompare(b.name, 'he'));
  return (
    <>
      <div className="lists-search">
        <SearchField key={`l2-${folder.id}`} value={q} onChange={(v) => patch({ q: v })} label="סינון רשימות בתיקייה" placeholder="סינון רשימות לפי שם" className="ai-search" />
      </div>
      <div className="lists-scroll">
        <div className="lists-bar">
          <Button size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={() => ask({ type: 'list-new' })}>רשימה חדשה</Button>
        </div>
        {all.length === 0 ? (
          <EmptyState title="אין רשימות בתיקייה"><span>צור רשימה כדי להוסיף אליה כלים.</span></EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState title="לא נמצאו רשימות"><span>נסה שם אחר, או <Button variant="text" size="sm" onClick={clearQ}>הסר את הסינון</Button>.</span></EmptyState>
        ) : (
          <ul className="ai-list lists-ul" aria-label={`רשימות בתיקייה ${folder.name}`}>
            {shown.map((l) => <Row key={l.id} icon={ListIcon} kind="רשימה" name={l.name} dataKey={l.id} meta={countText(l.ids.length, 'כלי', 'כלים')} onOpen={() => openList(l.id)}
              onRename={() => ask({ type: 'list-rename', id: l.id })} onDelete={() => ask({ type: 'list-delete', id: l.id })} />)}
          </ul>
        )}
      </div>
    </>
  );
}

/** רמה 3: טבלת הכלים של הרשימה (כמו בשלב 12), בלי בורר הרשימה */
function Level3({ store, list, vessels, q, sort, selId, shown, plan, draftRange, setDraftRange, patch, ask, focusVessel, onRemoved, removedMsg }) {
  const [pop, setPop] = useState(false);
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState(null);
  const rangeBtn = useRef(null);
  const searchId = useId();
  const ids = list.ids;

  const s = lower(q.trim());
  const rows = useMemo(() => vessels.filter((v) => !s || lower(v.name).includes(s) || v.imo.includes(s) || v.mmsi.includes(s)).map((vessel) => ({ vessel })), [vessels, s]);
  const sorted = useMemo(() => sortRows(rows, SORT_COLS, sort), [rows, sort]);

  // ===== הוספת כלי =====
  const qq = lower(query.trim());
  const results = useMemo(() => (qq ? ALL_VESSELS.filter((v) => lower(v.name).includes(qq) || v.imo.includes(qq) || v.mmsi.includes(qq)).slice(0, MAX_RESULTS) : []), [qq]);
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
    if (!pick) return;
    if (store.addVessel(list.id, pick.id).ok) { setQuery(''); setPick(null); }
  };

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
  const blockReason = vessels.length === 0 ? 'הרשימה ריקה. הוסף כלים כדי להציג מסלולים' : null;

  // ריבוע הצבע: רק כשמסלולים מוצגים, ורק לכלי שמציירים לו מסלול (הצבע לפי המיקום ברשימה, לא לפי המיון)
  const colorById = useMemo(() => new Map(shown ? plan.tracked.map((t) => [t.vessel.id, t.vi]) : []), [shown, plan]);
  const columns = [
    { id: 'name', label: 'שם הכלי', weight: 24, sort: true, render: (r) => (
      <span className="lists-name">
        {colorById.has(r.vessel.id) && <VesselTag index={colorById.get(r.vessel.id)} />}
        <Link to={`/vessels/${r.vessel.id}`} className="cell-link" onClick={(e) => e.stopPropagation()}><Ltr>{r.vessel.name}</Ltr></Link>
      </span>
    ) },
    { id: 'imo', label: 'IMO', weight: 14, sort: true, render: (r) => <Mono>{r.vessel.imo}</Mono> },
    { id: 'flag', label: 'דגל', weight: 14, sort: true, render: (r) => r.vessel.flag },
    { id: 'type', label: 'סוג כלי', weight: 18, sort: true, render: (r) => <Ltr>{r.vessel.type}</Ltr> },
    { id: 'last', label: 'עדכון אחרון', weight: 18, sort: true, render: (r) => (r.vessel.lastReceived ? <Num className="sec">{r.vessel.lastReceived}</Num> : <span className="sec">{NO_DATA}</span>) },
    { id: 'remove', label: 'הסר', srLabel: 'הסר מהרשימה', weight: 8, render: (r) => (
      <Button variant="icon" size="sm" aria-label={`הסר את ${r.vessel.name} מהרשימה`} onClick={(e) => { e.stopPropagation(); store.removeVessel(list.id, r.vessel.id); onRemoved(r.vessel.id); }}><X size={16} aria-hidden="true" /></Button>
    ) },
  ];
  const toggleSort = (id) => patch({ sort: sort?.id === id ? (sort.dir === 'asc' ? { id, dir: 'desc' } : null) : { id, dir: 'asc' } });

  return (
    <>
      <div className="lists-search">
        <SearchField key={`l3-${list.id}`} value={q} onChange={(v) => patch({ q: v })} label="סינון הכלים בטבלה" placeholder="סינון הטבלה (שם, IMO, MMSI)" className="ai-search" />
      </div>
      <div className="lists-top">
        <div className="ui-field">
          <label htmlFor={searchId}>הוספת כלי לרשימה</label>
          <div className="lists-add">
            <Combobox id={searchId} value={query} placeholder="שם כלי, IMO או MMSI" groups={groups} emptyText="לא נמצאו כלים"
              onChange={(v) => { setQuery(v); setPick(null); }}
              onSelect={(it) => { setQuery(it.vessel.name); setPick(it.vessel); }} onEnter={addPicked} />
            <Button variant="primary" disabled={!pick} onClick={addPicked}>הוסף</Button>
          </div>
        </div>
        <div className="lists-actions" role="toolbar" aria-label="פעולות על הרשימה">
          <IconButton icon={Plus} label="רשימה חדשה בתיקייה" onClick={() => ask({ type: 'list-new' })} />
          <IconButton icon={Pencil} label="שינוי שם" onClick={() => ask({ type: 'list-rename', id: list.id })} />
          <IconButton icon={X} label="מחיקת רשימה" onClick={() => ask({ type: 'list-delete', id: list.id })} />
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
              <IconButton icon={X} label="נקה מסלולים" side="bottom" align="end" onClick={() => patch({ range: null })} />
            </span>
          )}
        </div>
        {shown && plan.over > 0 && <p className="lists-note">מוצגים מסלולים ל-<Num>10</Num> הכלים הראשונים ברשימה<SpecNote>הצעה</SpecNote></p>}
        {shown && plan.noData.length > 0 && <p className="lists-note"><Num>{plan.noData.length}</Num> כלים בלי מסלול<SpecNote>הצעה</SpecNote></p>}
      </div>
      <div className="lists-count">
        <span aria-live="polite">{s ? <><Num>{rows.length}</Num> מתוך <Num>{vessels.length}</Num> כלים</> : <><Num>{vessels.length}</Num> כלים</>}</span>
        <span className="lists-removed" role="status">{removedMsg}</span>
      </div>
      <div className="lists-table-scroll">
        {vessels.length === 0 ? (
          <EmptyState title="הרשימה ריקה"><span>הוסף כלים בחיפוש שמעל.</span></EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState title="לא נמצאו כלים"><span>הסר את הסינון כדי לראות את כל הכלים ברשימה.</span></EmptyState>
        ) : (
          <TableCore caption={`כלים ברשימה ${list.name}`} columns={columns} rows={sorted} rowKey={(r) => r.vessel.id} stickyHead={false} className="lists-table"
            sort={sort} onSort={toggleSort} onRowClick={(r) => focusVessel(r.vessel)} selectedKey={selId} />
        )}
      </div>
    </>
  );
}

export default function ListsPage() {
  const store = useLists();
  const { state, folders, lists } = store;
  const [params, setParams] = useSearchParams();
  const [map, setMap] = useState(null);
  const [unit] = useUnit();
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
  const goUp = () => {
    if (level === 3) go({ folderId }, listId);
    else if (level === 2) goRoot(folderId);
  };
  // מעבר רמה: הפוקוס לכותרת הרמה החדשה, ובחזרה לשורה שממנה יצאו
  useEffect(() => {
    const k = focusReq.key;
    if (!k) return;
    focusReq.key = null;
    (k === 'title' ? document.querySelector('.lists-panel .ai-crumb.current') : document.querySelector(`[data-key="${k}"]`))?.focus();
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

  const focusVessel = (v) => {
    patch({ selId: v.id });
    map?.easeTo({ center: [v.lon, v.lat], zoom: Math.max(map.getZoom(), 6), duration: 600 });
  };
  const onMapSelect = (id) => { if (level === 3 && list.ids.includes(id)) patch({ selId: id }); };
  useEffect(() => { if (selId) document.querySelector('.lists-table tr.selected')?.scrollIntoView({ block: 'nearest' }); }, [selId]);

  // ===== כותרת הנתיב =====
  const crumb = (label, onClick, current) => (current
    ? <span className="ai-crumb current" aria-current="page" tabIndex={-1} title={label}>{label}</span>
    : <button type="button" className="ai-crumb" onClick={onClick} title={label}>{label}</button>);
  const sep = <ChevronLeft size={16} aria-hidden="true" className="ai-crumb-sep" />;
  const title = (
    <nav className={`ai-crumbs${level === 3 ? ' deep' : ''}`} aria-label="נתיב">
      {crumb('רשימות', () => goRoot(), level === 1)}
      {folder && <>{sep}{crumb(folder.name, () => go({ folderId: folder.id }, 'title'), level === 2)}</>}
      {list && <>{sep}{crumb(list.name, null, true)}</>}
    </nav>
  );
  const back = level > 1 ? <Button variant="icon" size="sm" aria-label="חזרה" icon={<ChevronRight size={16} aria-hidden="true" />} onClick={goUp} /> : null;

  return (
    <div className="workspace lists">
      <Panel className="lists-panel" title={title} actions={back} flush>
        {level === 1 && <Level1 store={store} q={q} clearQ={clearQ} patch={patch} openFolder={openFolder} openList={openList} openVessel={openVessel}
          ask={(d) => (d.type === 'folder-delete' ? askDeleteFolder(d) : ask(d))} />}
        {level === 2 && folder && <Level2 store={store} folder={folder} q={q} clearQ={clearQ} patch={patch} openList={openList} ask={ask} />}
        {level === 3 && list && <Level3 key={list.id} store={store} list={list} vessels={vessels} q={q} sort={sort} selId={selId} shown={shown} plan={plan}
          draftRange={draftRange} setDraftRange={setDraftRange} patch={patch} ask={ask} focusVessel={focusVessel}
          onRemoved={(vid) => { setRemovedMsg('הכלי הוסר מהרשימה'); if (selId === vid) patch({ selId: null }); }} removedMsg={removedMsg} />}
      </Panel>
      <div className="map-col">
        <MapView vessels={mapVessels} selectedId={selId ?? undefined} onMapReady={setMap} onSelect={onMapSelect} />
      </div>
      <div className="sr-only" role="status">{notice}</div>
      {dlg}
    </div>
  );
}
