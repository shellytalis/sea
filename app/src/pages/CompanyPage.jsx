import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Map } from 'lucide-react';
import { getCompanyApi } from '../data/api';
import { getVessel } from '../data/vessels';
import { RELATION_TYPES, historyOf, relationRank } from '../data/companies';
import { MultiSelect } from '../ui/Fields';
import { sortRows } from '../ui/Table';
import { EntityHead, EntityPage, EntityStatus, FactGroup, Facts, Section, StaticTable, goSection } from '../ui/Entity';
import { Tooltip } from '../ui/Badges';
import Button from '../ui/Button';
import { Ltr, Mono, Num } from '../ui/Ltr';
import SpecNote from '../ui/SpecNote';
import { EmptyState } from '../ui/States';
import useAsync from '../ui/useAsync';
import { MismatchTag, ModelSummary, ProfileTag } from '../components/ModelOutputs';
import RelationsSection from '../components/RelationsSection';
import CompanyRef from '../components/CompanyRef';
import { VesselFlags } from '../components/VesselFlags';

const SECTIONS = [
  { id: 'fleet', label: 'כלי שיט קשורים' },
  { id: 'relations', label: 'קשרים בין חברות' },
  { id: 'registration', label: 'פרטי רישום ובעלות' },
  { id: 'history', label: 'היסטוריית שינויים' },
  { id: 'notes', label: 'הערות וקבצים' },
];

const historyCols = [
  { id: 'date', label: 'תאריך', render: (r) => <Num className="sec">{r.date}</Num> },
  { id: 'field', label: 'שדה', render: (r) => r.field },
  { id: 'from', label: 'ערך קודם', render: (r) => <Ltr>{r.from}</Ltr> },
  { id: 'to', label: 'ערך חדש', render: (r) => <Ltr>{r.to}</Ltr> },
  { id: 'src', label: 'מקור', render: (r) => r.source },
];

/** מספר שורות מעל הסף הזה (או יותר משני סוגי קשר) מפעיל את סינון סוג הקשר */
const REL_FILTER_MIN_ROWS = 10;

export default function CompanyPage() {
  const { id } = useParams();
  const { status, data: c, reload } = useAsync(() => getCompanyApi(id), [id]);
  const [relFilter, setRelFilter] = useState([]);
  const [sort, setSort] = useState(null);

  if (status === 'done' && !c) {
    return (
      <div className="entity-status">
        <EmptyState title="החברה לא נמצאה"><Button to="/companies">חזרה לחיפוש חברות</Button></EmptyState>
      </div>
    );
  }
  if (status !== 'done') return <EntityStatus status={status} onRetry={reload} />;

  const src = c.stamp;
  // כרטיס "פרטי חברה": שורה אחת. ערך חסר מוצג כ-"—" (Facts)
  const profile = c.modelOutputs?.profile;
  const details = [
    ['מדינה', c.country],
    ['עיר', c.city && <Ltr key="city">{c.city}</Ltr>],
    ['גודל צי', c.fleetSize != null && <Num key="fleet">{c.fleetSize}</Num>],
    ['פרופיל', profile && (
      <span key="profile" className="company-profile">
        <ProfileTag profile={profile} />
        {profile.mismatch && <MismatchTag text={profile.mismatch} />}
      </span>
    )],
    ['עדכון אחרון', c.updated && <Num key="updated">{c.updated}</Num>],
  ].map(([k, v]) => [k, v || null]);
  // שורה לכל קשר (חברה-כלי-סוג קשר); ברירת מחדל: סוג הקשר (הסדר הקבוע) ואז שם כלי השיט
  const allRows = c.roles
    .map((r) => ({ key: `${r.vessel}:${r.role}`, vessel: getVessel(r.vessel), role: r.role }))
    .filter((r) => r.vessel)
    .sort((a, b) => relationRank(a.role) - relationRank(b.role) || a.vessel.name.localeCompare(b.vessel.name, 'en'));
  const shownTypes = RELATION_TYPES.filter((t) => allRows.some((r) => r.role === t));
  const showFilter = shownTypes.length > 2 || allRows.length > REL_FILTER_MIN_ROWS;
  const rows = relFilter.length ? allRows.filter((r) => relFilter.includes(r.role)) : allRows;
  const vesselCount = (list) => new Set(list.map((r) => r.vessel.id)).size;
  const available = vesselCount(allRows);
  const columns = [
    { id: 'name', label: 'שם כלי השיט', weight: 28, sort: (r) => r.vessel.name.toLowerCase(), render: (r) => <Link to={`/vessels/${r.vessel.id}`} className="cell-link"><Ltr>{r.vessel.name}</Ltr></Link> },
    { id: 'imo', label: 'IMO', weight: 14, render: (r) => <Mono>{r.vessel.imo}</Mono> },
    { id: 'relation', label: 'סוג הקשר', weight: 16, sort: (r) => relationRank(r.role), render: (r) => r.role },
    { id: 'type', label: 'סוג', weight: 20, render: (r) => r.vessel.type },
    { id: 'flags', label: 'אינדיקטורים', weight: 20, render: (r) => <VesselFlags v={r.vessel} withLists={false} compact /> },
    {
      id: 'map', label: '', srLabel: 'הצג על המפה', width: 48, align: 'end',
      render: (r) => (
        <Tooltip text="הצג על המפה">
          <Button to={`/?v=${r.vessel.id}`} variant="icon" size="sm" aria-label={`הצג את ${r.vessel.name} על המפה`} icon={<Map size={16} aria-hidden="true" />} />
        </Tooltip>
      ),
    },
  ];
  const shown = sort ? sortRows(rows, columns, sort) : rows;
  const toggleSort = (colId) => setSort(!sort || sort.id !== colId ? { id: colId, dir: 'asc' } : sort.dir === 'asc' ? { id: colId, dir: 'desc' } : null);
  const countText = rows.length !== vesselCount(rows) ? `${rows.length} קשרים · ${vesselCount(rows)} כלי שיט` : `${vesselCount(rows)} כלי שיט`;
  return (
    <EntityPage resetKey={c.id} sections={SECTIONS}
      header={
        <EntityHead title={<Ltr>{c.name}</Ltr>} />
      }
      summary={<>
        <Section id="details" title="פרטי חברה" flush>
          <div className="company-facts"><Facts items={details} /></div>
        </Section>
        <ModelSummary outputs={c.modelOutputs} onGo={goSection} />
      </>}>
      <Section id="fleet" title="כלי שיט קשורים" source={src} flush
        meta={allRows.length > 0 ? <>{countText} · מוצגים <Num>{available}</Num> מתוך <Num>{c.fleetSize}</Num> כלים הזמינים במערכת</> : null}>
        {allRows.length === 0 ? (
          <EmptyState title="אין כלי שיט קשורים">
            <span>לחברה מוגדרים <Num>{c.fleetSize}</Num> כלים, אך אף אחד מהם עדיין לא קיים כישות במערכת.</span>
          </EmptyState>
        ) : (
          <>
            {showFilter && (
              <div className="rel-filter">
                <MultiSelect label="סוג הקשר" display="summary" options={shownTypes} value={relFilter} onChange={setRelFilter} />
              </div>
            )}
            <StaticTable caption="כלי שיט קשורים" columns={columns} rows={shown} rowKey={(r) => r.key} sort={sort} onSort={toggleSort} />
          </>
        )}
      </Section>

      <RelationsSection company={c} />

      <Section id="registration" title="פרטי רישום ובעלות" source={src}>
        <FactGroup title="רישום" items={[
          ['כתובת', <Ltr key="a">{c.address}</Ltr>], ['שנת הקמה', <Num key="y">{c.founded}</Num>],
          ['מספר D&B', <Mono key="d">{c.dnb}</Mono>], ['אתר', c.website === '—' ? '' : <Ltr key="w">{c.website}</Ltr>], ['טלפון', c.phone === '—' ? '' : <Ltr key="p">{c.phone}</Ltr>],
        ]} />
        <FactGroup title="בעלות" items={[
          ['חברת אם', c.parent ? <CompanyRef name={c.parent} /> : 'אין'],
          ['חברות בנות', c.subsidiaries.length
            ? <ul className="plain-list">{c.subsidiaries.map((n) => <li key={n}><CompanyRef name={n} /></li>)}</ul> : 'אין'],
        ]} />
      </Section>

      <Section id="history" title="היסטוריית שינויים" source={src} flush>
        <StaticTable caption="היסטוריית שינויים" rowKey={(r) => r.date + r.field} columns={historyCols} rows={historyOf(c)} />
      </Section>

      <Section id="notes" title="הערות וקבצים" flush>
        <EmptyState title="אין הערות או קבצים לחברה זו"><SpecNote>סוגי קבצים והרשאות העלאה טרם הוגדרו.</SpecNote></EmptyState>
      </Section>
    </EntityPage>
  );
}
