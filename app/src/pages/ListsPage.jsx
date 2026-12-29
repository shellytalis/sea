import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarRange, Check, ChevronDown, ChevronLeft, Copy, Download, ExternalLink, Focus, Folder, List as ListIcon, MapPinned, Pencil, Plus, Search, Ship, Trash2, X } from 'lucide-react';
import MapView from '../components/MapView';
import { RangePopover } from '../components/map-tools/Toolbars';
import { EXTRA_VESSELS, VESSELS, getVessel } from '../data/vessels';
import {
  NAME_MAX, REASON_MAX, folderOf, folderStats, listsOf, searchAll, sortedFolders, validateFolderName, validateListName, vesselIdsOf,
} from '../lists/model';
import { buildListCsv, csvFileName, imoLines } from '../lists/export';
import { buildListsParams, parseListsParams, planTracks, rangeHours } from '../lists/url';
import { addToolLayers, setToolData } from '../map/layers';
import { DEFAULT_RANGE, fmtDay, fmtFull, rangeLabel, resolveRange } from '../map/range';
import { demoTrack } from '../map/route';
import { buildScene } from '../map/scene';
import { useUnit } from '../map/units';
import useMarkers from '../map/useMarkers';
import { downloadCsv } from '../area/csv';
import { useLists } from '../state/lists';
import { MAX_SET, useVesselSet } from '../state/vesselSet';
import InlinePanel from '../ui/InlinePanel';
import Button from '../ui/Button';
import Dialog from '../ui/Dialog';
import ConfirmDialog from '../ui/ConfirmDialog';
import { confirmDone } from '../ui/confirmText';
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

const DRAWER_ID = 'lists-drawer';

/** מגירה פתוחה ברמה (אחת בלבד) והמפעיל שאליו חוזר הפוקוס. לחיצה על המפעיל שוב סוגרת */
function useDrawer(initial = null) {
  const [kind, setKind] = useState(initial);
  const openerRef = useRef(null);
  const focusOpener = () => requestAnimationFrame(() => { if (openerRef.current?.isConnected) openerRef.current.focus(); });
  const close = (restoreFocus = true) => { setKind(null); if (restoreFocus) focusOpener(); };
  const toggle = (k, e) => {
    if (kind === k) { close(); return; }
    openerRef.current = e?.currentTarget ?? openerRef.current;
    setKind(k);
  };
  // תכונות למפעיל: מצב פתוח ובקרה על המגירה
  const attrs = (k) => ({ 'aria-expanded': kind === k, 'aria-controls': kind === k ? DRAWER_ID : undefined });
  return { kind, toggle, close, attrs, is: (k) => kind === k };
}

/** מגירת שם (יצירת תיקייה/רשימה): הערך שהוקלד נשמר אצל הקורא כשהמגירה מוחלפת. השגיאה מתחת לשדה, והמגירה לא נסגרת */
function NameDrawer({ title, label, value, onValue, validate, onSubmit, onClose }) {
  const [touched, setTouched] = useState(false);
  const error = validate(value);
  const errId = useId();
  const submit = () => {
    setTouched(true);
    if (!error) onSubmit(value);
  };
  return (
    <InlinePanel id={DRAWER_ID} title={title} onClose={onClose}
      actions={<><Button variant="primary" size="sm" onClick={submit}>יצירה</Button><Button size="sm" onClick={onClose}>ביטול</Button></>}>
      <TextField label={label} value={value} autoComplete="off" data-autofocus aria-invalid={touched && !!error} aria-describedby={touched && error ? errId : undefined}
        onChange={(e) => { onValue(e.target.value); setTouched(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }}
        hint={<>עד <Num>{NAME_MAX}</Num> תווים, שם ייחודי</>} />
      {touched && error && <p id={errId} className="mt-field-error" role="alert">{error}</p>}
    </InlinePanel>
  );
}

/** שורת שינוי שם בתוך הרשימה: שדה עם הערך מסומן, שמירה וביטול בקצה. Enter שומר, Esc מבטל, שגיאה מתחת לשדה */
function RenameRow({ icon: Icon, initial, label, validate, onSave, onCancel }) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const error = validate(value);
  const errId = useId();
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const save = () => { setTouched(true); if (!error) onSave(value); };
  return (
    <li className="lists-li lists-editing">
      <div className="lists-row lists-row-edit">
        <Icon size={16} aria-hidden="true" className="lists-row-icon" />
        <input ref={ref} className="ui-input sm lists-edit-input" aria-label={label} value={value} autoComplete="off" aria-invalid={touched && !!error} aria-describedby={touched && error ? errId : undefined}
          onChange={(e) => { setValue(e.target.value); setTouched(true); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); } }} />
        <Button variant="icon" size="sm" aria-label="שמירה" title="שמירה" onClick={save}><Check size={16} aria-hidden="true" /></Button>
        <Button variant="icon" size="sm" aria-label="ביטול" title="ביטול" onClick={onCancel}><X size={16} aria-hidden="true" /></Button>
      </div>
      {touched && error && <p id={errId} className="mt-field-error lists-edit-err" role="alert">{error}</p>}
    </li>
  );
}

/** סיבה בתוך פירוט השורה: עריכה בשורה. Enter ו-blur שומרים, Esc מבטל, ריק מוחק. מונה מ-160 תווים */
function ReasonEditor({ initial, onSave, onCancel }) {
  const [value, setValue] = useState(initial);
  const ref = useRef(null);
  const done = useRef(false);
  useEffect(() => { ref.current?.focus(); }, []);
  const finish = (save) => { if (done.current) return; done.current = true; if (save) onSave(value); else onCancel(); };
  return (
    <span className="lists-note-edit">
      <input ref={ref} className="ui-input sm" aria-label="סיבה" placeholder="סיבה (לא חובה)" maxLength={REASON_MAX} value={value} autoComplete="off"
        onChange={(e) => setValue(e.target.value)} onBlur={() => finish(true)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } }} />
      {value.length >= 160 && <span className="lists-note-count"><Num>{value.length}</Num>/<Num>{REASON_MAX}</Num></span>}
    </span>
  );
}

/** מגירת הוספת כלים: שדה "כלי" (חיפוש ובחירה) ושדה "סיבה", וכפתור "הוספה". אחרי הוספה השדות מתרוקנים והמגירה נשארת פתוחה */
function AddDrawer({ list, store, onClose }) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const errId = useId();
  const qq = lower(query.trim());
  const results = useMemo(() => (!picked && qq.length >= 2 ? ALL_VESSELS.filter((v) => lower(v.name).includes(qq) || v.imo.includes(qq) || v.mmsi.includes(qq)).slice(0, MAX_RESULTS) : []), [qq, picked]);
  const focusVessel = () => requestAnimationFrame(() => document.querySelector('.ip-add [data-vessel-input]')?.focus());
  const pick = (v) => { setPicked(v); setError(''); };
  const submit = () => {
    if (!picked) { setError('בחר כלי'); return; }
    if (store.addVessel(list.id, picked.id, { reason }).ok) {
      setMsg(`${picked.name} נוסף לרשימה`);
      setPicked(null); setQuery(''); setReason(''); setError('');
      focusVessel();
    }
  };
  return (
    <InlinePanel id={DRAWER_ID} title="הוספת כלים" subtitle={list.name} onClose={onClose} className="ip-add"
      actions={<Button variant="primary" size="sm" onClick={submit}>הוספה</Button>}>
      <div className="ip-field">
        <span className="ui-label" id={`${errId}-l`}>כלי</span>
        {picked ? (
          <div className="ip-picked" role="group" aria-labelledby={`${errId}-l`}>
            <span className="ip-picked-text"><strong><Ltr>{picked.name}</Ltr></strong> <Mono>{picked.imo}</Mono></span>
            <Button variant="icon" size="sm" aria-label="נקה את הכלי שנבחר" title="נקה" onClick={() => { setPicked(null); setQuery(''); focusVessel(); }}><X size={16} aria-hidden="true" /></Button>
          </div>
        ) : (
          <input type="search" className="ui-input" data-autofocus data-vessel-input autoComplete="off" aria-labelledby={`${errId}-l`} aria-invalid={!!error} aria-describedby={error ? errId : undefined}
            placeholder="שם כלי, IMO או MMSI" value={query} onChange={(e) => { setQuery(e.target.value); setError(''); }} />
        )}
        {error && <p id={errId} className="mt-field-error" role="alert">{error}</p>}
        {!picked && qq.length === 1 && <p className="ip-hint">הקלד לפחות 2 תווים</p>}
        {!picked && qq.length >= 2 && results.length === 0 && <p className="ip-hint">לא נמצאו כלים</p>}
        {results.length > 0 && (
          <ul className="ip-results" aria-label="תוצאות">
            {results.map((v) => {
              const has = list.ids.includes(v.id);
              const body = (
                <>
                  <span className="ip-vessel-main">
                    <strong><Ltr>{v.name}</Ltr></strong>
                    <span className="ip-vessel-sub"><Mono>{v.imo}</Mono> · {v.flag} · <Ltr>{v.type}</Ltr></span>
                  </span>
                  {has && <span className="ip-already">כבר ברשימה</span>}
                </>
              );
              return <li key={v.id} className="ip-vessel" data-vessel={v.id}>{has ? <div className="ip-vessel-row">{body}</div> : <button type="button" className="ip-vessel-row ip-pick" onClick={() => pick(v)}>{body}</button>}</li>;
            })}
          </ul>
        )}
      </div>
      <div className="ip-field">
        <label className="ui-label" htmlFor={`${errId}-r`}>סיבה</label>
        <input id={`${errId}-r`} className="ui-input" autoComplete="off" placeholder="סיבה (לא חובה)" maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} />
        {reason.length >= 160 && <span className="lists-note-count"><Num>{reason.length}</Num>/<Num>{REASON_MAX}</Num></span>}
      </div>
      <span className="sr-only" role="status">{msg}</span>
    </InlinePanel>
  );
}

/** מגירת חיפוש כלי ברשימה: הטבלה מסוננת חי (הערך ב-vq של ה-URL). סגירה מנקה את הסינון */
function FindDrawer({ value, onValue, shown, total, onClose }) {
  const [text, setText] = useState(value); // מצב מקומי: הכתובת מתעדכנת אחרי ההקלדה, ובלי זה תווים הולכים לאיבוד
  return (
    <InlinePanel id={DRAWER_ID} title="חיפוש כלי ברשימה" onClose={onClose}>
      <input type="search" className="ui-input" data-autofocus autoComplete="off" aria-label="חיפוש כלי ברשימה" placeholder="שם, IMO, MMSI או הערה" value={text} onChange={(e) => { setText(e.target.value); onValue(e.target.value); }} />
      <p className="ip-hint" role="status"><Num>{shown}</Num> מתוך <Num>{total}</Num> כלים</p>
    </InlinePanel>
  );
}

/** שורה בתיקייה/רשימה: כפתור שורה מלא, ופעולות (שינוי שם, מחיקה) שמופיעות בריחוף ובפוקוס */
function Row({ icon: Icon, name, meta, dataKey, onOpen, onRename, onDelete, kind, sub, group = false }) {
  return (
    <li className="lists-li" {...(group ? { role: 'group', 'aria-label': name } : {})}>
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
          {onRename && <Button variant="icon" size="sm" data-rename={dataKey} aria-label={`שינוי שם ${kind} ${name}`} title="שינוי שם" onClick={onRename}><Pencil size={16} aria-hidden="true" /></Button>}
          {onDelete && <Button variant="icon" size="sm" aria-label={`מחיקת ${kind} ${name}`} title="מחיקה" onClick={onDelete}><Trash2 size={16} aria-hidden="true" /></Button>}
        </div>
      )}
    </li>
  );
}

/** עורך שמות בשורה לרמות 1-2: מזהה השורה שבעריכה, וחזרת פוקוס לעיפרון אחרי סיום */
function useInlineRename() {
  const [editId, setEditId] = useState(null);
  const stop = (id) => { setEditId(null); requestAnimationFrame(() => document.querySelector(`[data-rename="${id}"]`)?.focus()); };
  return { editId, start: setEditId, stop };
}

const countText = (n, one, many) => <><Num>{n}</Num> {n === 1 ? one : many}</>;
const folderSub = (s) => <>{countText(s.lists, 'רשימה', 'רשימות')} · {countText(s.vessels, 'כלי', 'כלים')}</>;

/** שלד משותף לשלוש הרמות: נתיב (2-3) / חיפוש כללי / כותרת מקטע (שם, ספירה, פעולות) / מגירה מוטמעת / תוכן שגולל לבדו */
function Skeleton({ crumbs, search, title, count, action, toolbar, removed, drawer, children }) {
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
      {drawer}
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
function AddButton({ label, onClick, ...aria }) {
  return <Button size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={onClick} {...aria}>{label}</Button>;
}

const MAX_VESSEL_ROWS = 5;
const heCmp = (a, b) => a.localeCompare(b, 'he');

/** כלי בתוצאות: ברשימה אחת שורה רגילה; בכמה רשימות כותרת (לא לחיצה) ושורה לכל רשימה, הנוכחית ראשונה */
function VesselHit({ hit, currentListId, openVessel }) {
  const navigate = useNavigate();
  const [more, setMore] = useState(false);
  const { vessel, lists } = hit;
  if (lists.length === 1) {
    return <Row key={vessel.id} group icon={Ship} kind="כלי" name={vessel.name} sub={`ברשימות: ${lists[0].list.name}`} dataKey={vessel.id} onOpen={() => openVessel(vessel.id, lists[0].list.id)} />;
  }
  const sorted = [...lists].sort((a, b) => (a.list.id === currentListId ? -1 : b.list.id === currentListId ? 1 : heCmp(a.folder.name, b.folder.name) || heCmp(a.list.name, b.list.name)));
  const shown = more ? sorted : sorted.slice(0, MAX_VESSEL_ROWS);
  return (
    <li className="lists-vg" role="group" aria-label={vessel.name}>
      <div className="lists-vg-head">
        <Ship size={16} aria-hidden="true" className="lists-row-icon" />
        <Ltr className="lists-vg-name">{vessel.name}</Ltr>
        <Mono className="lists-vg-imo">{vessel.imo}</Mono>
        <IconButton icon={ExternalLink} size="sm" label="פתיחת דף הכלי" className="lists-vg-ext" onClick={() => navigate(`/vessels/${vessel.id}`)} />
      </div>
      <ul className="lists-vg-rows">
        {shown.map(({ list, folder }) => {
          const m = list.meta?.[vessel.id] ?? {};
          const reason = m.reason || 'לא צוינה סיבה';
          return (
            <li key={list.id}>
              <button type="button" className="lists-vg-row" data-key={`${vessel.id}:${list.id}`} aria-label={`${folder.name} › ${list.name}`} onClick={() => openVessel(vessel.id, list.id)}>
                <span className="lists-vg-path"><bdi className="lists-vg-folder">{folder.name}</bdi> › <bdi>{list.name}</bdi></span>
                <span className="lists-vg-sub"><span className="lists-vg-reason" title={reason}>{reason}</span>{m.by ? <span className="lists-vg-by"> · נוסף ע״י <bdi>{m.by}</bdi></span> : null}</span>
                <ChevronLeft size={16} aria-hidden="true" className="lists-row-go" />
              </button>
            </li>
          );
        })}
      </ul>
      {!more && sorted.length > MAX_VESSEL_ROWS && <Button variant="text" size="sm" className="lists-vg-more" onClick={() => setMore(true)}>{sorted.length - MAX_VESSEL_ROWS === 1 ? 'ועוד רשימה אחת' : `ועוד ${sorted.length - MAX_VESSEL_ROWS} רשימות`}</Button>}
    </li>
  );
}

/** תוצאות חיפוש כלליות (רמות 1 ו-2): מקובצות לתיקיות / רשימות / כלים, כל אחת עם ספירה */
function Results({ found, state, clearQ, openFolder, openList, openVessel, currentListId = null }) {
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
      {group('v', 'כלים', found.vessels.length, found.vessels.map((hit) => <VesselHit key={hit.vessel.id} hit={hit} currentListId={currentListId} openVessel={openVessel} />))}
    </>
  );
}
const resultCount = (f) => f.folders.length + f.lists.length + f.vessels.length;

const searchPlace = 'חיפוש תיקייה, רשימה או כלי';

/** רמה 1: תיקיות. עם חיפוש כללי (2 תווים ומעלה): תוצאות מקובצות */
function Level1({ store, q, clearQ, patch, openFolder, openList, openVessel, ask, notify, crumbs }) {
  const { state, folders } = store;
  const D = useDrawer();
  const R = useInlineRename();
  const [nameDraft, setNameDraft] = useState('');
  const found = useMemo(() => searchAll(state, q, ALL_VESSELS, MAX_RESULTS), [state, q]);
  const sorted = sortedFolders(state);
  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key="l1" value={q} onChange={(v) => patch({ q: v })} label={searchPlace} placeholder={searchPlace} className="ai-search" />}
      title={found ? 'תוצאות' : 'תיקיות'} count={found ? resultCount(found) : folders.length}
      action={found ? null : <AddButton label="תיקייה חדשה" {...D.attrs('new')} onClick={(e) => D.toggle('new', e)} />}
      drawer={!found && D.is('new') && (
        <NameDrawer title="תיקייה חדשה" label="שם התיקייה" value={nameDraft} onValue={setNameDraft} validate={(v) => validateFolderName(v, folders)} onClose={() => D.close()}
          onSubmit={(v) => { const r = store.createFolder(v); if (r.ok) { notify('התיקייה נוצרה'); setNameDraft(''); D.close(false); openFolder(r.id); } }} />
      )}>
      {found ? <Results found={found} state={state} clearQ={clearQ} openFolder={openFolder} openList={openList} openVessel={openVessel} /> : folders.length === 0 ? (
        <EmptyState title="אין תיקיות"><span>צור תיקייה חדשה כדי לארגן בה רשימות של כלים.</span></EmptyState>
      ) : (
        <ul className="ai-list lists-ul" aria-label="תיקיות">
          {sorted.map((f) => (R.editId === f.id ? (
            <RenameRow key={f.id} icon={Folder} initial={f.name} label="שם התיקייה" validate={(v) => validateFolderName(v, folders, f.id)} onCancel={() => R.stop(f.id)}
              onSave={(v) => { if (store.renameFolder(f.id, v).ok) { notify('שם התיקייה שונה'); R.stop(f.id); } }} />
          ) : (
            <Row key={f.id} icon={Folder} kind="תיקייה" name={f.name} dataKey={f.id} sub={folderSub(folderStats(state, f.id))} onOpen={() => openFolder(f.id)}
              onRename={() => R.start(f.id)} onDelete={() => ask({ type: 'folder-delete', id: f.id })} />
          )))}
        </ul>
      )}
    </Skeleton>
  );
}

/** רמה 2: רשימות בתיקייה. החיפוש כללי (כמו ברמה 1) */
function Level2({ store, folder, q, clearQ, patch, openFolder, openList, openVessel, ask, notify, crumbs }) {
  const { state, lists } = store;
  const D = useDrawer();
  const R = useInlineRename();
  const [nameDraft, setNameDraft] = useState('');
  const all = listsOf(state, folder.id).slice().sort((a, b) => a.name.localeCompare(b.name, 'he'));
  const found = useMemo(() => searchAll(state, q, ALL_VESSELS, MAX_RESULTS), [state, q]);
  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key={`l2-${folder.id}`} value={q} onChange={(v) => patch({ q: v })} label={searchPlace} placeholder={searchPlace} className="ai-search" />}
      title={found ? 'תוצאות' : 'רשימות'} count={found ? resultCount(found) : all.length}
      action={found ? null : <AddButton label="רשימה חדשה" {...D.attrs('new')} onClick={(e) => D.toggle('new', e)} />}
      drawer={!found && D.is('new') && (
        <NameDrawer title="רשימה חדשה" label="שם הרשימה" value={nameDraft} onValue={setNameDraft} validate={(v) => validateListName(v, lists, folder.id)} onClose={() => D.close()}
          onSubmit={(v) => { const r = store.createList(folder.id, v); if (r.ok) { notify('הרשימה נוצרה'); setNameDraft(''); D.close(false); openList(r.id); } }} />
      )}>
      {found ? <Results found={found} state={state} clearQ={clearQ} openFolder={openFolder} openList={openList} openVessel={openVessel} /> : all.length === 0 ? (
        <EmptyState title="אין רשימות בתיקייה"><span>צור רשימה חדשה כדי להוסיף אליה כלים.</span></EmptyState>
      ) : (
        <ul className="ai-list lists-ul" aria-label={`רשימות בתיקייה ${folder.name}`}>
          {all.map((l) => (R.editId === l.id ? (
            <RenameRow key={l.id} icon={ListIcon} initial={l.name} label="שם הרשימה" validate={(v) => validateListName(v, lists, l.folderId, l.id)} onCancel={() => R.stop(l.id)}
              onSave={(v) => { if (store.renameList(l.id, v).ok) { notify('שם הרשימה שונה'); R.stop(l.id); } }} />
          ) : (
            <Row key={l.id} icon={ListIcon} kind="רשימה" name={l.name} dataKey={l.id} meta={countText(l.ids.length, 'כלי', 'כלים')} onOpen={() => openList(l.id)}
              onRename={() => R.start(l.id)} onDelete={() => ask({ type: 'list-delete', id: l.id })} />
          )))}
        </ul>
      )}
    </Skeleton>
  );
}

const matchesVessel = (v, s, note) => lower(v.name).includes(s) || v.imo.includes(s) || v.mmsi.includes(s) || lower(v.flag ?? '').includes(s) || lower(v.type ?? '').includes(s) || lower(note ?? '').includes(s);

/** רמה 3: טבלת הכלים של הרשימה, בעמודות שנכנסות בפאנל בלי גלישה אופקית */
function Level3({ store, list, vessels, q, vq, sort, selId, shown, plan, draftRange, setDraftRange, patch, focusVessel, onAskRemove, removedMsg, crumbs, onFit, onMain, onExport, onCopy, notify, clearQ, openFolder, openList, openVessel }) {
  const D = useDrawer(vq ? 'find' : null);
  const [openIds, setOpenIds] = useState(() => new Set()); // שורות שהפירוט שלהן פתוח (לא ב-URL)
  const [reasonEdit, setReasonEdit] = useState(null);
  const globalFound = useMemo(() => searchAll(store.state, q, ALL_VESSELS, MAX_RESULTS), [store.state, q]);
  const meta = useMemo(() => list.meta ?? {}, [list.meta]);

  const s = lower(vq.trim());
  const rows = useMemo(() => vessels.filter((v) => !s || matchesVessel(v, s, meta[v.id]?.reason)).map((vessel) => ({ vessel })), [vessels, s, meta]);
  const sorted = useMemo(() => sortRows(rows, SORT_COLS, sort), [rows, sort]);

  // המגירה פתוחה = הסינון פעיל; סגירה (או החלפה במגירה אחרת) מנקה אותו
  const closeDrawer = () => { if (D.is('find')) patch({ vq: '' }); D.close(); };
  const toggleDrawer = (k, e) => { if (D.kind === 'find' && k !== 'find') patch({ vq: '' }); D.toggle(k, e); };

  // ===== טווח ו"הצג": המגירה נשארת פתוחה =====
  const applyRange = (r) => {
    const abs = resolveRange(r); // קיצור נשמר כגבולות מוחלטים ברגע ההצגה
    const range = { from: abs.from, to: abs.to };
    setDraftRange(range);
    patch({ range });
  };
  const clearRoutes = () => { patch({ range: null }); notify('המסלולים נוקו'); };
  const empty = vessels.length === 0;
  const off = empty ? { disabled: true, disabledReason: 'הרשימה ריקה' } : {};
  const filtering = !!s;
  const allTip = (t) => (filtering ? `${t}. מועתקים כל ${vessels.length} הכלים ברשימה` : undefined);

  // ריבוע הצבע: רק כשמסלולים מוצגים, ורק לכלי שמציירים לו מסלול (הצבע לפי המיקום ברשימה, לא לפי המיון)
  const colorById = useMemo(() => new Map(shown ? plan.tracked.map((t) => [t.vessel.id, t.vi]) : []), [shown, plan]);
  const toggleOpen = (id) => setOpenIds((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const saveReason = (id, text) => {
    const r = store.setReason(list.id, id, text);
    setReasonEdit(null);
    if (r.ok) notify('הסיבה נשמרה');
  };
  const columns = [
    { id: 'name', label: 'שם הכלי', weight: 36, sort: true, render: (r) => (
      <span className="lists-name">
        {colorById.has(r.vessel.id) && <VesselTag index={colorById.get(r.vessel.id)} />}
        <span className="lists-name-text">
          <Link to={`/vessels/${r.vessel.id}`} className="cell-link" title={r.vessel.name} onClick={(e) => e.stopPropagation()}><Ltr>{r.vessel.name}</Ltr></Link>
          <Mono className="lists-imo">{r.vessel.imo}</Mono>
        </span>
      </span>
    ) },
    { id: 'flag', label: 'דגל', weight: 20, sort: true, render: (r) => <span className="lists-cut" title={r.vessel.flag}>{r.vessel.flag}</span> },
    { id: 'type', label: 'סוג כלי', weight: 25, sort: true, render: (r) => <Ltr className="lists-cut lists-cut-ltr" title={r.vessel.type}>{r.vessel.type}</Ltr> },
    { id: 'remove', label: 'פעולות', srLabel: 'פעולות', weight: 19, render: (r) => {
      const open = openIds.has(r.vessel.id);
      return (
        <span className="lists-actcell">
          <Button variant="icon" size="sm" className="lists-rm lists-acts" aria-label={`הסר את ${r.vessel.name} מהרשימה`} title="הסר מהרשימה" onClick={(e) => { e.stopPropagation(); onAskRemove(r.vessel.id); }}><X size={16} aria-hidden="true" /></Button>
          <Button variant="icon" size="sm" className={`lists-chev${open ? ' open' : ''}`} aria-label={`פירוט ${r.vessel.name}`} title="פירוט" aria-expanded={open} aria-controls={`lists-det-${r.vessel.id}`}
            onClick={(e) => { e.stopPropagation(); toggleOpen(r.vessel.id); }}><ChevronDown size={16} aria-hidden="true" /></Button>
        </span>
      );
    } },
  ];
  const toggleSort = (id) => patch({ sort: sort?.id === id ? (sort.dir === 'asc' ? { id, dir: 'desc' } : null) : { id, dir: 'asc' } });
  const detailRow = (r) => {
    const id = r.vessel.id;
    if (!openIds.has(id)) return null;
    const m = meta[id] ?? {};
    return (
      <tr className="lists-detail" id={`lists-det-${id}`}><td colSpan={columns.length}>
        <dl className="lists-det-grid">
          <div><dt>סיבה:</dt><dd>
            {reasonEdit === id ? <ReasonEditor initial={m.reason ?? ''} onSave={(t) => saveReason(id, t)} onCancel={() => setReasonEdit(null)} /> : (
              <>
                <span className={m.reason ? 'lists-reason' : 'lists-reason none'}>{m.reason || 'לא צוינה סיבה'}</span>
                <Button variant="icon" size="sm" aria-label={`עריכת הסיבה ל-${r.vessel.name}`} title="עריכת הסיבה" onClick={() => setReasonEdit(id)}><Pencil size={16} aria-hidden="true" /></Button>
              </>
            )}
          </dd></div>
          <div><dt>נוסף על ידי:</dt><dd>{m.by}</dd></div>
          <div><dt>נוסף בתאריך:</dt><dd><Num>{m.at ? fmtFull(m.at) : ''}</Num></dd></div>
        </dl>
      </td></tr>
    );
  };
  const rangeLabelText = shown && !empty ? `טווח תאריכים: ${rangeLabel(shown.from, shown.to)}. מסלולים מוצגים` : 'טווח תאריכים להצגת מסלולים';

  return (
    <Skeleton crumbs={crumbs}
      search={<SearchField key={`l3-${list.id}`} value={q} onChange={(v) => patch({ q: v })} label={searchPlace} placeholder={searchPlace} className="ai-search" />}
      title={globalFound ? 'תוצאות' : 'כלים'} count={globalFound ? resultCount(globalFound) : filtering ? `${rows.length} מתוך ${vessels.length}` : vessels.length}
      removed={<span className="lists-removed" role="status">{removedMsg}</span>}
      toolbar={globalFound ? null : <>
        <IconButton icon={Plus} size="sm" className="accent" label="הוספת כלים לרשימה" {...D.attrs('add')} onClick={(e) => toggleDrawer('add', e)} />
        <IconButton icon={Search} size="sm" label="חיפוש כלי ברשימה" {...(q ? { disabled: true, disabledReason: 'נקה את החיפוש הכללי כדי לחפש ברשימה' } : off)} {...D.attrs('find')} onClick={(e) => toggleDrawer('find', e)} />
        <IconButton icon={Download} size="sm" label="ייצוא CSV" tooltip={allTip('ייצוא CSV')} {...off} onClick={onExport} />
        <IconButton icon={Copy} size="sm" label="העתקת מספרי IMO" tooltip={allTip('העתקת מספרי IMO')} {...off} onClick={onCopy} />
        <span className="lists-sep" aria-hidden="true" />
        <IconButton icon={CalendarRange} size="sm" label={rangeLabelText} className={shown && !empty && !D.is('range') ? 'dot' : ''} {...D.attrs('range')} {...off} onClick={(e) => toggleDrawer('range', e)} />
        <IconButton icon={Focus} size="sm" label="התמקדות בכל הכלים" {...off} onClick={onFit} />
        <IconButton icon={MapPinned} size="sm" label="פתיחה במפה הראשית" {...off} onClick={onMain} />
      </>}
      drawer={!globalFound && (D.is('add') ? (
        <AddDrawer list={list} store={store} onClose={closeDrawer} />
      ) : D.is('find') ? (
        <FindDrawer value={vq} onValue={(v) => patch({ vq: v })} shown={rows.length} total={vessels.length} onClose={closeDrawer} />
      ) : D.is('range') && !empty ? (
        <InlinePanel id={DRAWER_ID} title="טווח תאריכים" onClose={closeDrawer} className="ip-range">
          <RangePopover embedded range={{ ...resolveRange(draftRange), preset: draftRange.preset ?? null }} onApply={applyRange} onCancel={closeDrawer} applyLabel="הצג"
            onClear={clearRoutes} clearDisabled={!shown} blockReason={null}
            footnote={<>
              {shown && plan.over > 0 && <p className="ip-foot">מוצגים מסלולים ל-<Num>10</Num> הכלים הראשונים ברשימה<SpecNote>הצעה</SpecNote></p>}
              {shown && plan.noData.length > 0 && <p className="ip-foot"><Num>{plan.noData.length}</Num> כלים בלי מסלול<SpecNote>הצעה</SpecNote></p>}
              <div className="ip-status"><span>{shown ? <>מוצג: מסלולים · <Num>{fmtDay(shown.from)}</Num> – <Num>{fmtDay(shown.to)}</Num></> : ''}</span><span>נתוני דמה</span></div>
            </>} />
        </InlinePanel>
      ) : null)}>
      {globalFound ? <Results found={globalFound} state={store.state} clearQ={clearQ} openFolder={openFolder} openList={openList} openVessel={openVessel} currentListId={list.id} /> : vessels.length === 0 ? (
        <EmptyState title="הרשימה ריקה"><span>הוסף כלים בלחיצה על +.</span></EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState title="לא נמצאו כלים ברשימה"><span><Button variant="text" size="sm" onClick={() => { patch({ vq: '' }); D.close(false); }}>נקה חיפוש</Button></span></EmptyState>
      ) : (
        <TableCore caption={`כלים ברשימה ${list.name}`} columns={columns} rows={sorted} rowKey={(r) => r.vessel.id} stickyHead={false} className="lists-table"
          sort={sort} onSort={toggleSort} onRowClick={(r) => focusVessel(r.vessel)} selectedKey={selId} renderAfter={detailRow} rowClassName={(r) => (openIds.has(r.vessel.id) ? 'has-detail' : '')} />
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
  const { level, folderId, listId, q, vq, sort, selId, range: shown } = view;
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
  const here = { folderId, listId, q, vq, sort, selId, range: shown };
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
  // אחרי סגירת דיאלוג (הפותח כבר לא קיים): הפוקוס לכותרת המקטע, כדי שלא יאבד
  const focusSection = () => setTimeout(() => (document.querySelector('.lists-panel .lists-sectitle') ?? document.querySelector('.lists-panel .lists-crumb.current'))?.focus(), 0);
  const doDeleteFolder = (id) => {
    store.deleteFolder(id);
    close();
    focusSection();
    setNotice(confirmDone('delete', 'תיקייה', 'f'));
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
      return f && <ConfirmDialog noun="תיקייה" name={f.name} onClose={close} onConfirm={() => doDeleteFolder(id)}
        lines={[n === 1 ? 'התיקייה והרשימה שבה יימחקו.' : <>התיקייה ו-<Num>{n}</Num> הרשימות שבה יימחקו.</>, 'הכלים עצמם לא יימחקו.']} />;
    }
    if (type === 'to-main') {
      return <Dialog title="פתיחה במפה הראשית" onClose={close} footer={<><Button variant="primary" onClick={sendToMain}>המשך</Button><Button onClick={close}>ביטול</Button></>}>
        <p>הסט הנוכחי יוחלף בכלי הרשימה (עד {MAX_SET} הראשונים). להמשיך?</p>
      </Dialog>;
    }
    if (type === 'list-delete') {
      const l = lists.find((x) => x.id === id);
      return l && <ConfirmDialog noun="רשימה" name={l.name} onClose={close}
        onConfirm={() => { store.deleteList(id); close(); focusSection(); setNotice(confirmDone('delete', 'רשימה', 'f')); if (listId === id) go({ folderId: l.folderId }, 'title'); }}
        lines={['הרשימה והסיבות שהוזנו לכלים בה יימחקו.', 'הכלים עצמם לא יימחקו.']} />;
    }
    if (type === 'vessel-remove') {
      const v = resolveVessels(id).at(0);
      const cur = lists.find((x) => x.id === listId);
      return v && cur && <ConfirmDialog action="remove" noun="כלי" name={v.name} onClose={close}
        title={<>להסיר את הכלי ״<bdi>{v.name}</bdi>״ מהרשימה ״<bdi>{cur.name}</bdi>״?</>}
        onConfirm={() => { store.removeVessel(listId, id); close(); focusSection(); setRemovedMsg(confirmDone('remove', 'כלי', 'm', 'מהרשימה')); if (selId === id) patch({ selId: null }); }}
        lines={['הכלי יישאר במערכת.', 'הסיבה שהוזנה לו ברשימה הזו תימחק.']} />;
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
  const exportCsv = () => { downloadCsv(buildListCsv(vessels, list.meta), csvFileName(list.name)); setNotice(`יוצאו ${vessels.length} כלים ל-CSV`); };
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
          {level === 3 && list && <Level3 key={list.id} {...common} notify={setNotice} vq={vq} list={list} vessels={vessels} sort={sort} selId={selId} shown={shown} plan={plan}
            draftRange={draftRange} setDraftRange={setDraftRange} onFit={fitAll} onMain={askMain} onExport={exportCsv} onCopy={copyImos} focusVessel={focusVessel}
            onAskRemove={(vid) => ask({ type: 'vessel-remove', id: vid })} removedMsg={removedMsg} />}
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
