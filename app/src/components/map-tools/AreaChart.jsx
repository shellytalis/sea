import { useId, useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { Tooltip } from '../../ui/Badges';
import { CHART_KINDS, bucketText, buildChart } from '../../area/charts';
import { activityById } from '../../area/activities';

/**
 * גרף הפעילות הנבחרת (שלב 11, מדרגה א'): SVG בנוי ידנית, בלי ספריית גרפים. כל הקואורדינטות באחוזים מגודל האזור (גובה --area-chart-h),
 * ולכן אין בו פיקסלים קשיחים; גובה הטקסט וצבעים מ-CSS (טוקנים). הצבע הוא --chart-bar בשני המצבים, ולא צבע הפעילות.
 * מספרים ותוויות תאריך/שעה LTR (direction על ה-SVG). לצד ה-SVG: tooltip לכל עמודה וטבלה מוסתרת ויזואלית לקוראי מסך.
 */
const V = { top: 14, base: 80, label: 94 }; // גרף אנכי: אחוזי גובה לראש העמודה הגבוהה, לקו הבסיס ולתוויות הציר
const H = { origin: 68, span: 56 }; // גרף אופקי: נקודת ההתחלה של העמודות (מימין), ואורך העמודה הארוכה ביותר
const pct = (n) => `${+n.toFixed(2)}%`;
const clip = (s, max = 16) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
const tipLabel = (kind, b) => (kind === 'hour' ? `${b.label}:00` : kind === 'time' ? `שבוע מ-${b.label}` : b.label);

function Vertical({ kind, buckets }) {
  const n = buckets.length;
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const col = 100 / n;
  const every = kind === 'time' && n > 7 ? 2 : 1;
  return (
    <>
      <line className="area-chart-base" x1="0" x2="100%" y1={pct(V.base)} y2={pct(V.base)} />
      {buckets.map((b, i) => {
        const h = (b.count / max) * (V.base - V.top);
        const cx = col * (i + 0.5);
        const axis = kind === 'hour' ? b.axis : i % every === 0;
        return (
          <g key={b.key}>
            {b.count > 0 && <rect className="area-chart-bar" x={pct(col * i + col * 0.2)} y={pct(V.base - h)} width={pct(col * 0.6)} height={pct(h)} />}
            {(b.count > 0 || kind === 'time') && <text className="area-chart-val" x={pct(cx)} y={pct(V.base - h)} dy="-0.4em" textAnchor="middle">{b.count}</text>}
            {axis && <text className="area-chart-axis" x={pct(cx)} y={pct(V.label)} textAnchor="middle">{b.label}</text>}
          </g>
        );
      })}
    </>
  );
}

function Horizontal({ buckets }) {
  const n = buckets.length;
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const row = 100 / n;
  return (
    <>
      {buckets.map((b, i) => {
        const cy = row * (i + 0.5);
        const w = (b.count / max) * H.span;
        return (
          <g key={b.key}>
            <text className="area-chart-axis" x="100%" y={pct(cy)} textAnchor="end" dominantBaseline="central">{clip(b.label)}</text>
            <rect className="area-chart-bar h" x={pct(H.origin - w)} width={pct(w)} style={{ y: `calc(${pct(cy)} - var(--space-1) * 1.5)` }} />
            <text className="area-chart-val" x={pct(H.origin - w - 1)} y={pct(cy)} textAnchor="end" dominantBaseline="central">{b.count}</text>
          </g>
        );
      })}
    </>
  );
}

export default function AreaChart({ analysis: a, now }) {
  const id = useId();
  const loading = a.status === 'loading';
  const count = a.result?.counts[a.activity];
  const empty = !loading && (typeof count !== 'number' || count === 0);
  const kind = a.chartBy;
  const chart = useMemo(() => (loading || empty ? null : buildChart(kind, a.list, a.range, now)), [loading, empty, kind, a.list, a.range, now]);
  const kindLabel = CHART_KINDS.find((k) => k.id === kind)?.label;
  const name = `גרף ${activityById(a.activity)?.label ?? ''} לפי ${kindLabel}`;
  return (
    <div className="area-chart">
      <div className="area-chart-top">
        <label htmlFor={id} className="area-chart-label">הצג לפי</label>
        <span className="area-chart-by">
          <select id={id} className="ui-input sm" value={kind} disabled={loading || empty} onChange={(e) => a.setChartBy(e.target.value)}>
            {CHART_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </div>
      <div className="area-chart-body" aria-busy={loading || undefined}>
        {loading ? <span className="area-act-skel" aria-hidden="true" />
          : !chart ? <p className="area-chart-empty">אין נתונים להצגה</p> : (
            <>
              <svg className="area-chart-svg" role="img" aria-label={name}>
                {chart.orientation === 'vertical' ? <Vertical kind={kind} buckets={chart.buckets} /> : <Horizontal buckets={chart.buckets} />}
              </svg>
              <div className={`area-chart-hits ${chart.orientation}`} style={{ '--n': chart.buckets.length }}>
                {chart.buckets.map((b) => (
                  <Tooltip key={b.key} delay={250} text={`${tipLabel(kind, b)}: ${bucketText(kind, b.count)}`}><span className="area-chart-hit" /></Tooltip>
                ))}
              </div>
              <table className="sr-only">
                <caption>{name}</caption>
                <thead><tr><th scope="col">{kindLabel}</th><th scope="col">{kind === 'flag' || kind === 'type' ? 'כלים' : 'אירועים'}</th></tr></thead>
                <tbody>{chart.buckets.map((b) => <tr key={b.key}><th scope="row">{tipLabel(kind, b)}</th><td>{b.count}</td></tr>)}</tbody>
              </table>
            </>
          )}
      </div>
    </div>
  );
}
