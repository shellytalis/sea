import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Clock, History, PanelLeftOpen, Pencil, Search } from 'lucide-react';
import { COMPANIES, COMPANY_COUNTRIES, EMPTY_QUERY, RELATION_TYPES, citiesOf, getCompany, relationSummary, orText, searchCompanies, visibleRelations } from '../data/companies';
import { searchCompaniesApi } from '../data/api';
import { hasParams, parseQuery, parseView, queryToParams } from '../data/companyQuery';
import { Tooltip } from '../ui/Badges';
import Button from '../ui/Button';
import Chip from '../ui/Chip';
import { Ltr, Num } from '../ui/Ltr';
import { Autocomplete, MultiSelect, RangeField, Select } from '../ui/Fields';
import Panel from '../ui/Panel';
import Popover from '../ui/Popover';
import DataTable from '../ui/DataTable';
import Drawer from '../ui/Drawer';
import { Facts } from '../ui/Entity';
import { EmptyState, ErrorState, TableSkeleton } from '../ui/States';
import useAsync from '../ui/useAsync';
import useScrollbarGap from '../ui/useScrollbarGap';
import { MODEL_COLUMNS, ModelOutputsDetail } from '../components/ModelOutputs';

const fleetText = ([lo, hi]) => (lo === null && hi === null ? '' : `גודל צי ${lo ?? ''}–${hi ?? ''}`);
const relLabel = (rel) => (rel.length ? `סוג הקשר: ${orText(rel)}` : '');
const describe = (q) => [q.name.trim(), q.country, q.city, relLabel(q.rel), fleetText(q.fleet)].filter(Boolean).join(' · ');

/** דמה: חיפושים וחברות שנצפו לאחרונה (אין עדיין שכבת היסטוריית משתמש) */
const DEMO_RECENT = [
  { ...EMPTY_QUERY, rel: ['בעלים רשום'], country: 'יוון' },
  { ...EMPTY_QUERY, city: 'Hong Kong', country: 'הונג קונג', fleet: [50, null] },
  { ...EMPTY_QUERY, rel: ['מפעיל'] },
];
const DEMO_VIEWED = ['c4', 'c13', 'c2', 'c10'];

const plural = (n) => (n === 1 ? 'חברה אחת' : `${n} חברות`);
const NAME_SUGGESTIONS = COMPANIES.map((c) => c.name);
const SCROLL_KEY = 'sea-cs-scroll';
const scroller = () => document.querySelector('.cs');

/**
 * סוג הקשר (שלב 10): שורה אחת בלי שבירה. עד 3 סוגים, בסדר קבוע (בעלים רשום, מפעיל, מנהל ISM, מנהל טכני, מנהל מסחרי,
 * בעלים נהנה, סוכן); כשיש יותר, אחריהם כפתור "+N" (N = מספר הסוגים הנוספים) שפותח Popover עם כל הסוגים והכמויות.
 * כל סוג: שם וליד הכמות כמספר קטן (מונו, 12px, רקע ניטרלי), מופרדים ב-"·". הסוגים שנבחרו בסינון נכנסים תמיד לגלויים,
 * בלי הדגשה או החלשה (כל הסוגים באותה עוצמה). אם הטקסט לא נכנס: חיתוך עם שלוש נקודות, "+N" נשאר גלוי. אין title.
 * all: הרשימה המלאה בלי "+N" (בתצוגה המהירה). בלי קשרים: "—".
 */
const Relations = ({ company, selected = [], all = false }) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  // החלונית ממוקמת ב-fixed ביחס לכפתור (הטבלה גוללת ויש בה overflow שחותך חלונית רגילה); נסגרת בגלילה ובשינוי גודל
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [open]);
  const toggle = () => {
    if (!open && btn.current) {
      const r = btn.current.getBoundingClientRect();
      const below = window.innerHeight - r.bottom > 260;
      setPos({ position: 'fixed', insetInlineStart: 'auto', insetInlineEnd: 'auto', left: 'auto', right: window.innerWidth - r.right,
        ...(below ? { top: r.bottom + 4, bottom: 'auto' } : { bottom: window.innerHeight - r.top + 4, top: 'auto' }) });
    }
    setOpen(!open);
  };
  const items = relationSummary(company);
  if (items.length === 0) return '—';
  const { visible, hidden } = all ? { visible: items, hidden: [] } : visibleRelations(items, selected);
  return (
    <span className={`rel-types${all ? ' wrap' : ''}`}>
      <span className="rel-text">
        {visible.map((x, i) => (
          <span key={x.type}>
            {i > 0 && <span className="rel-sep" aria-hidden="true"> · </span>}
            {x.type}<Ltr className="rel-count"><span className="sr-only"> </span>{x.count}</Ltr>
          </span>
        ))}
      </span>
      {hidden.length > 0 && (
        <Popover open={open} onClose={() => setOpen(false)} panelProps={{ role: 'dialog', 'aria-label': 'סוגי הקשר של החברה', style: pos ?? undefined }}
          anchor={
            <button type="button" ref={btn} className="rel-more" aria-label={`עוד ${hidden.length} סוגי קשר`} aria-haspopup="dialog" aria-expanded={open}
              onClick={toggle}><Ltr>+{hidden.length}</Ltr></button>
          }>
          <ul className="rel-pop">
            {items.map((x) => <li key={x.type}><span>{x.type}</span><Ltr className="rel-count">{x.count}</Ltr></li>)}
          </ul>
        </Popover>
      )}
    </span>
  );
};
export default function CompaniesPage() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const applied = useMemo(() => parseQuery(params), [params]);
  const view = useMemo(() => parseView(params), [params]);
  const isApplied = hasParams(applied);
  const filterKey = JSON.stringify(applied);

  const [draft, setDraft] = useState(applied);
  const [editing, setEditing] = useState(false);
  // אחרי שליחה מהטופס הוא נשאר על המסך עד שמגיעות תוצאות (והפוקוס נשאר בכפתור "חיפוש")
  const [pending, setPending] = useState(false);
  const [recent, setRecent] = useState(DEMO_RECENT);
  const page = useRef(null);
  useScrollbarGap(page);

  // חזרה/קדימה בדפדפן מעדכנות את הטופס
  useEffect(() => { setDraft(applied); }, [filterKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const { status, data, reload } = useAsync(
    () => (isApplied ? searchCompaniesApi(applied) : Promise.resolve([])),
    [filterKey, isApplied],
  );
  const results = data ?? [];

  /** חזרה מהפרופיל: משחזר את מיקום הגלילה של הטבלה כפי שהיה (ה-URL כבר משחזר את החיפוש) */
  useEffect(() => {
    if (status !== 'done') return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? 'null');
      if (saved && saved.search === location.search && scroller()) { scroller().scrollTop = saved.top; }
      sessionStorage.removeItem(SCROLL_KEY);
    } catch { /* אין sessionStorage */ }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  const rememberScroll = () => {
    try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ search: location.search, top: scroller()?.scrollTop ?? 0 })); } catch { /* אין sessionStorage */ }
  };

  /** עדכון פרמטרי תצוגה (מיון/עימוד/עמודות/בחירה) בלי להוסיף רשומת היסטוריה */
  const patch = (changes) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(changes)) { if (v === null || v === '') next.delete(k); else next.set(k, v); }
    return next;
  }, { replace: true });

  /** חיפוש חדש: מסננים חדשים, שומר מיון/גודל עמוד/עמודות, מאפס עימוד ובחירה */
  const apply = (q) => {
    const next = new URLSearchParams(queryToParams(q));
    for (const k of ['sort', 'size', 'hide']) if (params.get(k)) next.set(k, params.get(k));
    setParams(next);
    setEditing(false);
  };
  const draftHasParams = hasParams(draft);
  const submit = (e) => {
    e.preventDefault();
    if (!draftHasParams) return;
    setRecent((r) => [draft, ...r.filter((x) => describe(x) !== describe(draft))].slice(0, 4));
    setPending(true);
    apply(draft);
  };
  const reset = () => { setDraft(EMPTY_QUERY); setParams(new URLSearchParams()); setEditing(false); };

  const chips = useMemo(() => {
    const q = applied;
    const out = [];
    if (q.name.trim()) out.push({ key: 'name', label: `שם: ${q.name.trim()}`, next: { ...q, name: '' } });
    if (q.country) out.push({ key: 'country', label: `מדינה: ${q.country}`, next: { ...q, country: '', city: '' } });
    if (q.city) out.push({ key: 'city', label: `עיר: ${q.city}`, next: { ...q, city: '' } });
    // צ'יף אחד לכל סינון סוג הקשר ("או"); ה-X מסיר את כולו
    if (q.rel.length) out.push({ key: 'rel', label: relLabel(q.rel), next: { ...q, rel: [] } });
    if (q.fleet[0] !== null || q.fleet[1] !== null) out.push({ key: 'fleet', label: fleetText(q.fleet), next: { ...q, fleet: [null, null] } });
    return out;
  }, [applied]);

  /** weight: משקל רוחב יחסי; שם ועמודות אותות רחבות, עמודות מספריות צרות */
  const columns = useMemo(() => [
    {
      id: 'name', label: 'שם', locked: true, weight: 17, sort: (c) => c.name.toLowerCase(),
      render: (c) => <Link to={`/companies/${c.id}`} state={{ back: location.search }} className="cell-link" onClick={rememberScroll}><Ltr>{c.name}</Ltr></Link>,
    },
    { id: 'country', label: 'מדינה', weight: 10, sort: (c) => c.country, render: (c) => c.country },
    { id: 'city', label: 'עיר', weight: 9, sort: (c) => c.city, render: (c) => <Ltr>{c.city}</Ltr> },
    { id: 'fleet', label: 'גודל צי', weight: 6, align: 'end', sort: (c) => c.fleetSize, render: (c) => <Num>{c.fleetSize}</Num> },
    { id: 'relation', label: 'סוג הקשר', weight: 18, render: (c) => <Relations company={c} selected={applied.rel} /> },
    ...MODEL_COLUMNS,
    { id: 'updated', label: 'עדכון אחרון', weight: 9, sort: (c) => c.updated, render: (c) => <Num className="sec">{c.updated}</Num> },
    {
      id: 'actions', label: '', srLabel: 'תצוגה מהירה', noManage: true, width: 48, align: 'end',
      render: (c) => (
        <Tooltip text="תצוגה מהירה">
          <Button variant="icon" size="sm" className="row-action" aria-label={`תצוגה מהירה: ${c.name}`}
            icon={<PanelLeftOpen size={16} aria-hidden="true" />} onClick={() => patch({ sel: c.id })} />
        </Tooltip>
      ),
    },
  ], [location.search, applied.rel]); // eslint-disable-line react-hooks/exhaustive-deps

  // סוג הקשר תמיד גלוי כברירת מחדל. כדי שהטבלה תיכנס בלי גלילה אופקית ב-1280px, מתחת ל-1500px מוסתרת במקומו עמודת "פרופיל"
  // (ואם צריך, אחריה "קבוצה" ו"עדכון אחרון", בסדר הזה); ניתנת להחזרה ב"ניהול עמודות"
  const defaultHidden = typeof window !== 'undefined' && window.innerWidth < 1500 ? ['m-profile'] : [];
  const sel = view.selected ? getCompany(view.selected) : null;
  const noResults = isApplied && status === 'done' && results.length === 0;
  useEffect(() => { if (status === 'done' && results.length > 0) setPending(false); }, [status, results.length]);
  // אפס תוצאות: הטופס נשאר פתוח עם הערכים שהוזנו, בלי שורת סיכום וצ'יפים
  const showForm = !isApplied || editing || pending || noResults;
  // לכל תנאי: כמה תוצאות היו אם הוא בלבד היה מוסר (מחושב בצד הלקוח מנתוני הדמה)
  const relax = useMemo(() => (noResults && chips.length >= 2
    ? chips.map((c) => ({ ...c, count: searchCompanies(c.next).length })).filter((c) => c.count > 0).sort((a, b) => b.count - a.count)
    : []), [noResults, chips]);

  const hintId = 'cs-search-hint';
  const searchButton = (
    <Button type="submit" variant="primary" disabled={!draftHasParams} aria-busy={status === 'loading' && isApplied ? true : undefined}
      aria-describedby={hintId} icon={<Search size={16} aria-hidden="true" />}>חיפוש</Button>
  );

  return (
    <div className="cs" ref={page}>
      <header className="cs-head">
        {showForm ? (
          <Panel className="cs-form-panel">
            <form className="cs-form" onSubmit={submit} aria-label="חיפוש חברות">
              <Autocomplete className="span-4" label="שם חברה" value={draft.name} onChange={(name) => setDraft({ ...draft, name })}
                suggestions={NAME_SUGGESTIONS} placeholder="הקלד שם או חלק משם" onEnter={() => submit({ preventDefault() {} })} />
              <Select className="span-2" label="מדינה" value={draft.country} options={COMPANY_COUNTRIES} onChange={(e) => setDraft({ ...draft, country: e.target.value, city: '' })} />
              <Select className="span-2" label="עיר" value={draft.city} options={draft.country ? citiesOf(draft.country) : []} disabled={!draft.country}
                placeholder={draft.country ? 'הכל' : 'בחר מדינה'} onChange={(e) => setDraft({ ...draft, city: e.target.value })} />
              <MultiSelect className="span-4" label="סוג הקשר" display="summary" options={RELATION_TYPES} value={draft.rel} onChange={(rel) => setDraft({ ...draft, rel })}
                hint="ניתן לבחור כמה סוגי קשר. חברה נכללת בחיפוש אם יש לה לפחות אחד מהם." />
              <RangeField className="span-4" label="גודל צי" min={0} value={draft.fleet} onChange={(fleet) => setDraft({ ...draft, fleet })} />
              <div className="cs-actions">
                <span id={hintId} className="sr-only">הזן פרמטר אחד לפחות</span>
                {draftHasParams ? searchButton : <Tooltip text="הזן פרמטר אחד לפחות">{searchButton}</Tooltip>}
                <Button variant="text" onClick={reset} disabled={!draftHasParams && !isApplied}>נקה</Button>
              </div>
            </form>
          </Panel>
        ) : (
          <div className="cs-summary" aria-label="סיכום החיפוש">
            <span className="cs-count" aria-live="polite">{status === 'done' ? plural(results.length) : 'מחפש…'}</span>
            {chips.map((c) => <Chip key={c.key} label={c.label} removeLabel={`הסר ${c.label}`} onRemove={() => apply(c.next)} />)}
            <Button variant="text" size="sm" className="cs-clear" onClick={reset}>נקה הכול</Button>
            <Button size="sm" icon={<Pencil size={16} aria-hidden="true" />} onClick={() => setEditing(true)}>ערוך חיפוש</Button>
          </div>
        )}
      </header>

      <div className="cs-body">
        {!isApplied && (
          <div className="cs-lists">
            <Panel title={<><History size={16} aria-hidden="true" />חיפושים אחרונים</>} flush
              actions={recent.length > 0 && <Button variant="text" size="sm" onClick={() => setRecent([])}>נקה</Button>}>
              {recent.length === 0 ? (
                <EmptyState title="אין חיפושים אחרונים"><span>חיפושים שתבצע יופיעו כאן.</span></EmptyState>
              ) : (
                <ul className="cs-list">
                  {recent.slice(0, 5).map((q) => (
                    <li key={describe(q)}><button type="button" onClick={() => { setDraft(q); apply(q); }}><span className="cs-list-main">{describe(q)}</span><ArrowLeft size={16} aria-hidden="true" /></button></li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title={<><Clock size={16} aria-hidden="true" />חברות שנצפו לאחרונה</>} flush>
              {DEMO_VIEWED.length === 0 ? (
                <EmptyState title="אין חברות שנצפו לאחרונה"><span>חברות שתפתח יופיעו כאן.</span></EmptyState>
              ) : (
                <ul className="cs-list">
                  {DEMO_VIEWED.map(getCompany).filter(Boolean).slice(0, 5).map((c) => (
                    <li key={c.id}><Link to={`/companies/${c.id}`} state={{ back: location.search }}><span className="cs-list-main"><Ltr>{c.name}</Ltr></span><span className="cs-list-detail">{c.country}</span><ArrowLeft size={16} aria-hidden="true" /></Link></li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        )}
        {isApplied && status === 'loading' && <TableSkeleton cols={8} />}
        {isApplied && status === 'error' && <ErrorState title="החיפוש נכשל" onRetry={reload}>אירעה שגיאה בטעינת התוצאות. הפרמטרים נשמרו.</ErrorState>}
        {noResults && (
          <div role="status" aria-live="polite" className="cs-noresults">
            <Panel>
              <p className="cs-nr-title">לא נמצאו חברות</p>
              <p className="cs-nr-sub">אף חברה לא עונה על כל התנאים</p>
              {chips.length === 1 && chips[0].key === 'name' && <p className="cs-nr-hint">בדוק איות, או נסה חלק קצר מהשם</p>}
              {relax.length > 0 && (
                <div className="cs-relax">
                  <h3>הסרת אחד התנאים תרחיב את התוצאות</h3>
                  <ul className="cs-relax-list">
                    {relax.map((c) => (
                      <li key={c.key}>
                        <button type="button" onClick={() => { setPending(true); apply(c.next); }}>
                          <span className="cs-list-main">{c.label}</span>
                          <span className="cs-list-detail">{plural(c.count)}</span>
                          <ArrowLeft size={16} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>
          </div>
        )}
        {isApplied && status === 'done' && results.length > 0 && (
          <DataTable rows={results} columns={columns} rowKey={(c) => c.id} caption="תוצאות חיפוש חברות"
            selectedKey={view.selected}
            sort={view.sort} onSortChange={(s) => patch({ sort: s ? `${s.id}.${s.dir}` : null, page: null })}
            page={view.page} onPageChange={(p) => patch({ page: p > 0 ? String(p + 1) : null })}
            size={view.size} onSizeChange={(n) => patch({ size: n === 25 ? null : String(n), page: null })}
            hidden={params.has('hide') ? view.hidden : defaultHidden} onHiddenChange={(h) => patch({ hide: h.join(',') })} />
        )}

        {sel && (
          <Drawer overlay title={<><Ltr>{sel.name}</Ltr><div className="ui-drawer-sub">{sel.country}</div></>}
            onClose={() => patch({ sel: null })}
            footer={<Button to={`/companies/${sel.id}`} state={{ back: location.search }} variant="primary" icon={<ArrowLeft size={16} aria-hidden="true" />}>פתח פרופיל מלא</Button>}>
            <ModelOutputsDetail outputs={sel.modelOutputs} />
            <section className="ui-drawer-group">
              <h3>נתוני מפתח</h3>
              <Facts layout="list" items={[
                ['מיקום', <>{sel.country}, <Ltr>{sel.city}</Ltr></>],
                ['גודל צי', <Num>{sel.fleetSize}</Num>],
                ['סוג הקשר', <Relations key="rel" company={sel} all />],
                ['עדכון אחרון', <Num>{sel.updated}</Num>],
              ]} />
            </section>
          </Drawer>
        )}
      </div>
    </div>
  );
}
