import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { circlePolygon, distance } from '../../map/geodesy';
import { demoTrack, trackStats } from '../../map/route';
import { resolveRange } from '../../map/range';
import { addToolLayers, setToolData } from '../../map/layers';
import { DEFAULT_KNOTS, buildScene, isCircle, isPolygon, metrics, withCursor } from '../../map/scene';
import { useUnit } from '../../map/units';
import { coordsName } from '../../map/timeStops';
import { getTimeZone } from '../../map/timezone';
import useMarkers from '../../map/useMarkers';
import { DEFAULT_RADII, useVesselSet } from '../../state/vesselSet';
import { byColor } from '../../state/vesselColors';
import { clusterEvents, zoomToSeparate } from '../../area/cluster';
import { activityById } from '../../area/activities';
import { isSelfIntersecting, pointInPolygon } from '../../area/geo';
import { useAreaAnalysis } from '../../area/useAreaAnalysis';
import { filledCount, initialTerrainState, pointsOf, terrainReducer } from '../../area/terrainRows';
import { MAX_INPUT_POINTS } from '../../area/thresholds';

import { renderToStaticMarkup } from 'react-dom/server';
import ActivityIcon from './ActivityIcon';
import AreaEventCard from './AreaEventCard';
import AreaPanel from './AreaPanel';
import { GeneralToolbar, VesselBar } from './Toolbars';
import MapCluster from './MapCluster';
import { GeneralPanel, ProximityPanel, RoutePanel } from './ToolPanel';

const MAX_SAVED = 5;
const MAX_CIRCLES = 3;
const NO_EVENTS = [];
const DRAW = ['distance', 'radius', 'area', 'time', 'height', 'terrain'];
const LAYER_KEYS = ['prox', 'route'];
let seq = 0;
const uid = () => `m${++seq}`;

/** נוסח הנחיה: [ארוך, קצר]; הקצר מוצג כשרוחב המפה קטן (container query) */
function hintFor(tool, draft, items, tphase, preset) {
  if (!tool || tool.family !== 'general' || !DRAW.includes(tool.id)) return null;
  if (tool.id === 'time') return tphase === 'result' ? ['גרור את הקו להוספת ביניים', 'גרור את הקו'] : tphase === 'draw' ? (!draft ? ['לחיצה ראשונה: מוצא · לחיצה כפולה: יעד', 'ראשונה: מוצא · כפולה: יעד'] : draft.points.length === 1 && preset ? ['לחיצה ראשונה: הנקודה הבאה · לחיצה כפולה: יעד', 'ראשונה: נקודה · כפולה: יעד'] : ['לחיצה: נקודה · לחיצה כפולה: יעד', 'לחיצה: נקודה · כפולה: יעד']) : ['קבע פרמטרים ולחץ על התחל שרטוט', 'קבע פרמטרים · התחל שרטוט'];
  if (tool.id === 'terrain') {
    return null; // שלב 5ה: ההנחיה בפאנל (AreaPanel), לא בשורה צפה על המפה
  }
  if (isCircle(tool.id)) {
    if (draft) return ['לחיצה נוספת: קביעת הרדיוס (או הקלדה בלוח) · Esc: ביטול', 'לחיצה: רדיוס · Esc: ביטול'];
    if (items.filter((i) => i.kind === 'radius').length >= MAX_CIRCLES) return ['עד 3 מעגלים: מחק מעגל כדי להוסיף · Esc: סגירת הכלי', 'עד 3 מעגלים · Esc: סגירה'];
    return ['לחיצה על המפה: בחירת מרכז · גרירת ידית: עריכה · Esc: סגירת הכלי', 'לחיצה: מרכז · Esc: סגירה'];
  }
  if (draft) return ['לחיצה: הוספת נקודה · לחיצה כפולה או Enter: סיום · Backspace: מחיקת נקודה · Esc: ביטול', 'לחיצה: נקודה · Enter: סיום · Esc: ביטול'];
  if (items.length >= MAX_SAVED) return ['הגעת ל-5 מדידות: מחק אחת כדי להמשיך · Esc: סגירת הכלי', 'עד 5 מדידות · Esc: סגירה'];
  if (tool.id === 'height') return ['לחיצה על המפה: נקודה לקריאת גובה, ושתי נקודות ויותר לפרופיל · גרירת ידית: עריכה · Esc: סגירת הכלי', 'לחיצה: נקודה · Esc: סגירה'];
  return ['לחיצה על המפה: תחילת מדידה · גרירת ידית: עריכה · Esc: סגירת הכלי', 'לחיצה: תחילת מדידה · Esc: סגירה'];
}

/**
 * כלי מפה: כלים כלליים (מצב יחיד { family, id }, פאנל אחד בכל רגע) ושכבות כלי שיט על סט הכלים (מעגלי קרבה, מסלול,
 * הגעה) שאפשר להפעיל במקביל, לכלי הנבחר בבורר או ל"כל הכלים" (כל הסט). הסט והשכבות שמורים ב-state ברמת האפליקציה.
 * רכיב אחי של המפה (לא בתוך קוד המפה): מקבל את מופע המפה דרך onMapReady.
 * children: כלי החיפוש, שיושב בשורת ה-overlay (חיפוש ב-start, הנחיה באמצע, מקום לזום ב-end).
 */
export default function MapTools({ map, vessels, onActivate, onSelectVessel, blockRef, children }) {
  const vs = useVesselSet();
  const { ids, activeId, mode, layers, radii, range, marks, colors } = vs.state;
  const [tool, setTool] = useState(null);
  const [items, setItems] = useState([]);
  const [draft0, setDraft] = useState(null);
  const [cursor, setCursor] = useState(null);
  const [selId, setSelId] = useState(null);
  const [timeSpeed, setTimeSpeed] = useState(null); // חישוב זמנים: ריק בהתחלה (נדרשת מהירות תקינה, 1 עד 60, כדי לשרטט)
  // חישוב זמנים (שלב 13): סוג המוצא, שעת היציאה ואזור הזמן. שם המוצא/היעד והערת מהירות נשמרים על הטיוטה/המדידה עצמה
  const [depart, setDepartState] = useState({ mode: 'now', ms: null });
  const tz = getTimeZone();
  const [speedMode, setSpeedMode] = useState('avg'); // כשהמוצא כלי עם נתוני מהירות: min | avg | max | other
  const [tdraw, setTdraw] = useState(false); // חישוב זמנים: מצב שרטוט (אחרת הגדרה, או תוצאה כשיש מסלול)
  const [tsetup, setTsetup] = useState(null); // המוצא שנבחר בהגדרה (כלי או נמל): { ll, originName, course, vesselId, fallback }
  const [shortcutVessel, setShortcutVessel] = useState(null); // הכלי שממנו נפתח הכלי (קיצור), לאיפוס "מסלול חדש"
  const [pend, setPend] = useState(null); // יעד שנבחר לפני המוצא: { ll, name }
  const [watch, setWatch] = useState({});
  const [hoverLL, setHoverLL] = useState(null);
  const [unit, setUnit] = useUnit();
  const [areaNotice, setAreaNotice] = useState(''); // הודעה קצרה בחקירת שטח (פוליגון חוצה את עצמו, פחות מ-3 קודקודים)
  const [zoom, setZoom] = useState(5);
  const [toolsOpen, setToolsOpen] = useState(true); // הסרגל האנכי: פתוח כברירת מחדל (כמו לפני שלב 6ג)
  // חקירת שטח (שלב 5ג): רשימת נקודות אחת משותפת לדקירה ולהזנה ידנית. הפוליגון והטיוטה נגזרים ממנה; הניתוח רץ רק מ-ts.applied
  const [ts, tdispatch] = useReducer(terrainReducer, undefined, initialTerrainState);
  const [inputMode, setInputMode] = useState('click'); // 'click' (דקירה במפה) | 'manual' (הזנה ידנית)

  const isTerrain = tool?.family === 'general' && tool.id === 'terrain';
  const tpoints = useMemo(() => pointsOf(ts), [ts.rows]); // eslint-disable-line react-hooks/exhaustive-deps
  const draft = useMemo(() => (isTerrain ? (!ts.closed && tpoints.length ? { kind: 'terrain', points: tpoints } : null) : draft0), [isTerrain, ts.closed, tpoints, draft0]);
  const terrainItem = useMemo(() => (isTerrain && ts.closed ? { id: 'terrain', kind: 'terrain', points: tpoints, visible: true } : undefined), [isTerrain, ts.closed, tpoints]);

  // סדר הכלים בכל רשימה ופאנל: לפי מספר הכלי (צבע)
  const setVessels = useMemo(() => [...ids].sort(byColor(colors)).map((id) => vessels.find((v) => v.id === id)).filter(Boolean), [ids, vessels, colors]);
  const active = setVessels.find((v) => v.id === activeId) ?? null;
  const targets = mode === 'all' ? setVessels : active ? [active] : [];
  const targetIds = targets.map((v) => v.id);
  const rr = useMemo(() => resolveRange(range), [range]);

  const st = useRef({});
  const timeOpen = tool?.family === 'general' && tool.id === 'time';
  const timeRead = timeOpen && !draft && items.some((i) => i.kind === 'time'); // תוצאה: בלי צלב, בלי הוספת נקודות; הנקודות נגררות
  const tphase = !timeOpen ? null : timeRead ? 'result' : tdraw ? 'draw' : 'setup';
  st.current = { pend, tphase, tsetup, timeRead, tdraw, tool, items, draft, selId, timeSpeed, targetIds, tpoints, terrainClosed: ts.closed, tCount: filledCount(ts) };

  const drawing = tool?.family === 'general' && DRAW.includes(tool.id);
  const picking = drawing && (!timeOpen || tphase === 'draw');
  const selected = drawing ? (tool.id === 'terrain' ? terrainItem : items.find((i) => i.id === selId && i.kind === tool.id)) : undefined;

  const commit = useCallback((g) => {
    const id = uid();
    // חקירת שטח מחזיקה פוליגון אחד בכל רגע: שרטוט חדש מחליף את הקודם
    setItems((l) => [...(g.kind === 'terrain' ? l.filter((x) => x.kind !== 'terrain') : l), { ...g, id, visible: true }]);
    setDraft(null);
    setTdraw(false);
    setCursor(null);
    setSelId(id);
    setAreaNotice('');
  }, []);
  /** חקירת שטח: סגירה ("close": "הצגה על המפה" או סגירה בדקירה) או עדכון אחרי סגירה ("update"). אותן הודעות שגיאה בשני האופנים (FR-01) */
  const applyTerrain = useCallback((type) => {
    const pts = st.current.tpoints;
    if (pts.length < 3) { setAreaNotice('נדרשים לפחות 3 קודקודים כדי לסגור פוליגון.'); return false; }
    if (isSelfIntersecting(pts)) { setAreaNotice('צלעות הפוליגון חוצות זו את זו, ולכן הוא לא נסגר. מחק או הזז נקודה.'); return false; }
    setAreaNotice('');
    tdispatch({ type });
    return true;
  }, []);
  const finish = useCallback(() => {
    const d = st.current.draft;
    if (!d || isCircle(d.kind)) return;
    if (d.kind === 'terrain') { applyTerrain('close'); return; }
    if (d.points.length < (isPolygon(d.kind) ? 3 : 2)) return;
    commit({ kind: d.kind, points: d.points, ...(d.kind === 'time' ? { speed: st.current.timeSpeed, course: d.course, vesselId: d.vesselId, fallback: d.fallback, originName: d.originName, destName: d.destName ?? coordsName(d.points[d.points.length - 1]) } : {}) });
  }, [commit, applyTerrain]);

  const pickGeneral = (id) => {
    setDraft(null); setCursor(null); setSelId(null);
    setTool((t) => (t?.family === 'general' && t.id === id ? null : { family: 'general', id }));
  };

  /** התאמת התצוגה לשכבה שהופעלה, עם מקום לפאנל בקצה ה-end */
  const fit = (pts) => {
    if (!map || !pts.length) return;
    const lons = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    const pad = 0.05;
    map.fitBounds([[Math.min(...lons) - pad, Math.min(...lats) - pad], [Math.max(...lons) + pad, Math.max(...lats) + pad]], { padding: { top: 120, bottom: 160, left: 440, right: 60 }, maxZoom: 10, duration: 600 });
  };

  /**
   * לחיצה על שכבה בסרגל: אם אינה פעילה לכל היעדים, מפעילה ופותחת את הפאנל; אם פעילה והפאנל פתוח, מכבה (לחיצה חוזרת);
   * אם פעילה והפאנל סגור, פותחת את הפאנל. היעדים: הכלי הנבחר בבורר, או כל הסט כשנבחר "כל הכלים".
   */
  const toggleLayer = (key) => {
    setDraft(null); setCursor(null); setSelId(null);
    if (!targets.length) return;
    const allOn = targets.every((v) => layers[v.id]?.[key]);
    const open = tool?.family === 'vessel' && tool.id === key;
    if (allOn && open) { vs.setLayer(targetIds, key, false); setTool(null); return; }
    setTool({ family: 'vessel', id: key });
    if (!allOn) {
      vs.setLayer(targetIds, key, true);
      if (key === 'prox') fit(targets.flatMap((v) => circlePolygon([v.lon, v.lat], Math.max(...radii), 24)));
      if (key === 'route') fit(targets.flatMap((v) => demoTrack(v, rr.hours).map((p) => p.ll)));
    }
  };
  const setEye = (key) => {
    const anyOn = targets.some((v) => layers[v.id]?.[key]);
    vs.setLayer(targetIds, key, !anyOn);
  };

  // ===== חישוב זמנים (שלב 13): מוצא (כלי / נמל / נקודה), יעד (נמל או לחיצה), יציאה ואזור זמן =====
  const timeIsOpen = tool?.family === 'general' && tool.id === 'time';
  const placeOf = (x) => (x.kind === 'vessel' ? { ll: [x.v.lon, x.v.lat], name: x.v.name } : { ll: [x.p.lon, x.p.lat], name: x.p.name });
  /** אריזת מוצא שנבחר (כלי או נמל): מיקום, שם, כיוון, ומהירות התחלתית */
  const packOrigin = (x) => {
    const { ll, name } = placeOf(x);
    const slow = x.kind === 'vessel' && !(x.v.speed >= 1);
    // כלי עם נתוני מהירות: ברירת מחדל "ממוצעת"; בלעדיהם המהירות הנוכחית (או 10 קשר מתחת ל-1)
    const spd = x.kind === 'vessel' ? (x.v.speedStats?.avg ?? (slow ? DEFAULT_KNOTS : x.v.speed)) : st.current.timeSpeed;
    if (x.kind === 'vessel') { setTimeSpeed(spd); setSpeedMode('avg'); }
    return { ll, spd, vessel: x.kind === 'vessel', extra: { course: x.kind === 'vessel' ? x.v.course : undefined, vesselId: x.kind === 'vessel' ? x.v.id : undefined, fallback: x.kind === 'vessel' && slow && !x.v.speedStats, originName: name } };
  };
  /** מוצא בחיפוש: בהגדרה נשמר (ואם כבר נבחר יעד, עוברים ישר לתוצאה); בשרטוט מחליף את הנקודה הראשונה; בתוצאה מחליף את המוצא */
  const setOrigin = (x) => {
    const { ll, spd, vessel, extra } = packOrigin(x);
    const { draft: d, items: list, selId: sid, tphase: ph } = st.current;
    const sel = list.find((i) => i.id === sid && i.kind === 'time');
    setTsetup({ ll, ...extra });
    if (ph === 'result' && sel) { setItems((l) => l.map((i) => (i.id === sel.id ? { ...i, ...extra, ...(vessel ? { speed: spd } : {}), points: [ll, ...i.points.slice(1)] } : i))); fit([ll]); return; }
    if (ph === 'draw') { setDraft(d?.kind === 'time' ? { ...d, ...extra, points: [ll, ...d.points.slice(1)] } : { kind: 'time', points: [ll], ...extra }); fit([ll]); return; }
    fit([ll]);
  };
  /** יעד בחיפוש: בהגדרה, עם מוצא, מושלם ישר לתוצאה (מסלול ישר); בשרטוט הוא הנקודה האחרונה והשרטוט מסתיים; בתוצאה מחליף את היעד */
  const setDest = (x) => {
    const { ll, name } = placeOf(x);
    const { draft: d, items: list, selId: sid, tphase: ph } = st.current;
    const sel = list.find((i) => i.id === sid && i.kind === 'time');
    if (ph === 'result' && sel) {
      setItems((l) => l.map((i) => (i.id === sel.id ? { ...i, points: [...i.points.slice(0, -1), ll], destName: name } : i)));
      fit([...sel.points.slice(0, -1), ll]);
    } else if (ph === 'draw' && d?.kind === 'time') {
      commit({ kind: 'time', points: [...d.points, ll], speed: st.current.timeSpeed, course: d.course, vesselId: d.vesselId, fallback: d.fallback, originName: d.originName, destName: name });
      fit([...d.points, ll]);
    } else setPend({ ll, name }); // בהגדרה: נשמר, והמסלול מושלם כשיש גם מוצא ומהירות תקינה
  };
  /** "שרטט במפה": עוברים לשרטוט; מוצא שכבר נבחר הוא הנקודה הראשונה */
  const startDraw = () => {
    if (!(st.current.timeSpeed >= 1 && st.current.timeSpeed <= 60)) return;
    const su = st.current.tsetup;
    setPend(null); setCursor(null); setSelId(null);
    setDraft(su ? { kind: 'time', points: [su.ll], course: su.course, vesselId: su.vesselId, fallback: su.fallback, originName: su.originName } : null);
    setTdraw(true);
  };
  // הגדרה: מוצא ויעד שנבחרו בחיפוש, ומהירות תקינה: עוברים ישר לתוצאה (מסלול ישר)
  useEffect(() => {
    if (tphase !== 'setup' || !tsetup || !pend || !(timeSpeed >= 1 && timeSpeed <= 60)) return;
    setPend(null);
    commit({ kind: 'time', points: [tsetup.ll, pend.ll], speed: timeSpeed, course: tsetup.course, vesselId: tsetup.vesselId, fallback: tsetup.fallback, originName: tsetup.originName, destName: pend.name });
    fit([tsetup.ll, pend.ll]);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  /** "מסלול חדש": חוזר להגדרה, עם שדות ריקים, או עם הכלי כמוצא אם הכלי נפתח מהקיצור */
  const newRoute = () => {
    setItems((l) => l.filter((x) => x.kind !== 'time')); setCursor(null); setSelId(null); setPend(null); setDraft(null); setTdraw(false);
    const v = shortcutVessel;
    if (!v) { setTsetup(null); setTimeSpeed(null); return; }
    const o = packOrigin({ kind: 'vessel', v });
    setTsetup({ ll: o.ll, ...o.extra });
  };
  /** הקיצור מסרגל כלי השיט: פותח את חישוב הזמנים עם הכלי הפעיל כמוצא (לחיצה חוזרת סוגרת) */
  const toggleTimeFromVessel = () => {
    if (timeIsOpen) { closeTool(); return; }
    if (!active) return;
    setDraft(null); setCursor(null); setSelId(null); setTdraw(false);
    setTool({ family: 'general', id: 'time' });
    setPend(null);
    setShortcutVessel(active);
    setOrigin({ kind: 'vessel', v: active });
  };

  // חישוב זמנים חי (שלב 13ב): בלי מדידות שמורות. יציאה מהכלי מנקה אותו מהמפה
  useEffect(() => {
    if (!timeIsOpen) { setPend(null); setShortcutVessel(null); setTsetup(null); setTdraw(false); setTimeSpeed(null); setItems((l) => (l.some((x) => x.kind === 'time') ? l.filter((x) => x.kind !== 'time') : l)); }
  }, [timeIsOpen]);

  // סט ריק: אין כלי שיט, ולכן גם פאנל כלי שיט נסגר
  useEffect(() => { if (!setVessels.length) setTool((t) => (t?.family === 'vessel' ? null : t)); }, [setVessels.length]);

  // שכבות GeoJSON: נוספות בכל style.load, מתחת לסמלי הכלים
  const featuresRef = useRef([]);
  useEffect(() => {
    if (!map) return undefined;
    const add = () => { addToolLayers(map); setToolData(map, featuresRef.current); };
    map.on('style.load', add);
    try { if (map.getStyle()?.layers?.length) add(); } catch { /* הסגנון עוד לא נטען */ }
    return () => { map.off('style.load', add); };
  }, [map]);

  // אירועי מפה: נרשמים פעם אחת; קוראים את המצב העדכני מ-st
  useEffect(() => {
    if (!map) return undefined;
    const isDrawing = () => { const t = st.current.tool; return t?.family === 'general' && DRAW.includes(t.id); };
    const onClick = (e) => {
      if (!isDrawing()) return;
      const { tool: t, draft: d, items: list } = st.current;
      const ll = [e.lngLat.lng, e.lngLat.lat];
      if (t.id === 'terrain') {
        // דקירה מוסיפה נקודה לרשימה המשותפת (בשני האופנים). פוליגון סגור: לחיצה לא מתחילה שרטוט חדש (היא סוגרת כרטיס); "נקה" מתחיל מחדש
        if (st.current.terrainClosed) return;
        if (st.current.tCount >= MAX_INPUT_POINTS) { setAreaNotice(`עד ${MAX_INPUT_POINTS} נקודות.`); return; }
        const last = st.current.tpoints[st.current.tpoints.length - 1];
        if (last) { const a = map.project(last); if (Math.hypot(a.x - e.point.x, a.y - e.point.y) < 4) return; } // הלחיצה השנייה של לחיצה כפולה
        setAreaNotice('');
        tdispatch({ type: 'addPoint', ll });
        return;
      }
      if (isCircle(t.id)) {
        if (!d) {
          if (list.length >= MAX_SAVED || (t.id === 'radius' && list.filter((i) => i.kind === 'radius').length >= MAX_CIRCLES)) return;
          setSelId(null);
          setDraft({ kind: t.id, center: ll, radius: null });
          return;
        }
        const r = distance(d.center, ll);
        if (r >= 1) commit({ kind: d.kind, center: d.center, radius: r });
        return;
      }
      if (t.id === 'time') {
        if (st.current.tphase !== 'draw') return; // הגדרה ותוצאה: לחיצה לא מוסיפה נקודות
        if (!d) { setDraft({ kind: 'time', points: [ll], originName: coordsName(ll) }); return; }
      }
      if (!d) {
        if (list.length >= MAX_SAVED) return;
        setSelId(null);
        setAreaNotice('');
        setDraft({ kind: t.id, points: [ll] });
        return;
      }
      const a = map.project(d.points[d.points.length - 1]);
      if (Math.hypot(a.x - e.point.x, a.y - e.point.y) < 4) return; // הלחיצה השנייה של לחיצה כפולה
      setAreaNotice('');
      setDraft({ ...d, points: [...d.points, ll] });
    };
    const onDbl = () => { if (isDrawing() && !isCircle(st.current.tool.id)) finish(); };
    let raf = 0;
    const onMove = (e) => {
      if (!isDrawing() || (st.current.tool.id === 'time' && st.current.tphase !== 'draw')) return;
      map.getCanvas().style.cursor = 'crosshair'; // MapView מאפס סמן ביציאה מסמל כלי
      if (!st.current.draft) return;
      const ll = [e.lngLat.lng, e.lngLat.lat];
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setCursor(ll));
    };
    map.on('click', onClick);
    map.on('dblclick', onDbl);
    map.on('mousemove', onMove);
    return () => { cancelAnimationFrame(raf); map.off('click', onClick); map.off('dblclick', onDbl); map.off('mousemove', onMove); };
  }, [map, commit, finish]);

  // חישוב זמנים במצב קריאה: גרירת הקו יוצרת נקודת ביניים חדשה במקום שבו נגררה (ממשיכים לגרור אותה)
  useEffect(() => {
    if (!map) return undefined;
    const distSeg = (p, a, b) => {
      const dx = b.x - a.x; const dy = b.y - a.y;
      const t = dx || dy ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy))) : 0;
      return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    };
    const onDown = (e) => {
      const { timeRead: read, items: list, selId: sid } = st.current;
      const it = read && list.find((i) => i.id === sid && i.kind === 'time');
      if (!it || e.originalEvent?.button) return;
      let best = 0; let bd = Infinity;
      for (let i = 0; i < it.points.length - 1; i++) { const d = distSeg(e.point, map.project(it.points[i]), map.project(it.points[i + 1])); if (d < bd) { bd = d; best = i; } }
      e.preventDefault(); // בלי גרירת מפה
      const ins = best + 1;
      const id = it.id;
      let inserted = false;
      const at = (ll) => { const replace = inserted; inserted = true; setItems((l) => l.map((x) => (x.id === id ? { ...x, points: [...x.points.slice(0, ins), ll, ...x.points.slice(ins + (replace ? 1 : 0))] } : x))); };
      at([e.lngLat.lng, e.lngLat.lat]);
      const rect = map.getCanvas().getBoundingClientRect();
      const move = (ev) => { const p = map.unproject([ev.clientX - rect.left, ev.clientY - rect.top]); at([p.lng, p.lat]); };
      const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', up);
    };
    const over = () => { if (st.current.timeRead) map.getCanvas().style.cursor = 'copy'; };
    const out = () => { if (st.current.timeRead) map.getCanvas().style.cursor = ''; };
    map.on('mousedown', 'mt-line', onDown);
    map.on('mouseenter', 'mt-line', over);
    map.on('mouseleave', 'mt-line', out);
    return () => { map.off('mousedown', 'mt-line', onDown); map.off('mouseenter', 'mt-line', over); map.off('mouseleave', 'mt-line', out); };
  }, [map]);

  // סמן crosshair, ללא זום בלחיצה כפולה, וחסימת בחירת כלי מסמל במהלך ציור
  useEffect(() => {
    if (blockRef) blockRef.current = picking;
    if (!map || !picking) return undefined;
    map.doubleClickZoom.disable();
    map.getCanvas().style.cursor = 'crosshair';
    return () => {
      if (blockRef) blockRef.current = false;
      try { map.doubleClickZoom.enable(); map.getCanvas().style.cursor = ''; } catch { /* המפה כבר הוסרה */ }
    };
  }, [map, picking, blockRef]);

  // מקלדת: Esc מבטל טיוטה או סוגר כלי (ב-capture, לפני Drawer), Enter מסיים, Backspace מוחק נקודה
  useEffect(() => {
    const onKey = (e) => {
      const { tool: t, draft: d } = st.current;
      if (!t) return;
      // חישוב זמנים: Backspace בשרטוט בלי נקודות חוזר להגדרה
      if (t.id === 'time' && !d && st.current.tphase === 'draw' && e.key === 'Backspace' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) { e.preventDefault(); setTdraw(false); return; }
      const tag = e.target?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        // שדה בפאנל הכלי: Esc משחרר את הפוקוס (ולא סוגר את המגירה); שאר השדות (חיפוש) מטפלים בעצמם
        if (e.key === 'Escape' && e.target.closest('.mt-panel')) { e.preventDefault(); e.stopImmediatePropagation(); e.target.blur(); }
        return;
      }
      if (e.key === 'Escape') {
        if (document.querySelector('[role=listbox], [role=dialog].mt-vpop, .mt-popmenu, .tm-pop')) return; // תפריט/בורר פתוח מטפל ב-Esc בעצמו
        e.preventDefault();
        e.stopImmediatePropagation();
        // כרטיס אירוע פתוח נסגר ראשון, והכלי נשאר פעיל
        if (st.current.closeCard) { st.current.closeCard(); return; }
        if (t.id === 'time' && st.current.tphase === 'draw') { setDraft(null); setCursor(null); setTdraw(false); return; } // ביטול שרטוט: חוזרים להגדרה (המוצא שנבחר נשאר)
        if (d) { if (t.id === 'terrain') tdispatch({ type: 'reset' }); else setDraft(null); setCursor(null); setAreaNotice(''); } else { setTool(null); setSelId(null); setAreaNotice(''); }
      } else if (e.key === 'Enter' && d && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault();
        finish();
      } else if (d && !isCircle(d.kind) && (e.key === 'Backspace' || (t.id === 'terrain' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        if (t.id === 'terrain') tdispatch({ type: 'undoLast' }); // בטל נקודה אחרונה (Backspace או Ctrl+Z)
        else setDraft((x) => (x.points.length <= 1 ? null : { ...x, points: x.points.slice(0, -1) }));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish]);

  // סצנה: פיצ'רים, תוויות וידיות
  const edit = draft ? { id: 'draft', g: draft } : selected && selected.visible ? { id: selected.id, g: selected } : null;
  const tracks = useMemo(
    () => Object.fromEntries(setVessels.filter((v) => layers[v.id]?.route).map((v) => [v.id, demoTrack(v, rr.hours)])),
    [setVessels, layers, rr.hours],
  );
  // מצב חקירת שטח: יש פוליגון סגור. מוצג רק השטח: מסכה מחוץ לפוליגון, בלי מדידות שמורות, בלי שכבות כלי השיט ובלי תווית שטח.
  // ההסתרה דרך השכבות שלנו (mt-geo, סמנים) ודרך visibility/filter של שכבות הסמלים הקיימות מבחוץ, בלי לגעת ב-MapView; ביציאה הכול חוזר.
  const explore = !!terrainItem;
  const departMs = depart.mode === 'now' ? Math.floor(Date.now() / 6e4) * 6e4 : depart.ms; // "עכשיו" יציב בתוך הדקה
  const scene = useMemo(
    () => buildScene({
      items: [...(explore ? [] : items), ...(terrainItem ? [terrainItem] : [])], draft, cursor, edit, unit,
      mask: explore ? terrainItem.points : null,
      time: { departMs, tz, knots: timeSpeed },
      vessels: (explore ? [] : setVessels).map((v) => ({
        vessel: v,
        vi: colors[v.id] ?? 0,
        active: v.id === activeId,
        radii: layers[v.id]?.prox ? radii : null,
        route: tracks[v.id] ? { track: tracks[v.id], hours: rr.hours, marks } : null,
      })),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, draft, cursor, selId, tool, unit, explore, terrainItem, setVessels, layers, radii, tracks, rr.hours, marks, activeId, colors, departMs, tz, timeSpeed],
  );
  featuresRef.current = scene.features;
  useEffect(() => { if (map) setToolData(map, scene.features); }, [map, scene.features]);

  const moveHandle = useCallback((h, ll) => {
    const upd = (g) => {
      if (isCircle(g.kind)) return h.idx === 'c' ? { ...g, center: ll } : { ...g, radius: Math.max(1, distance(g.center, ll)) };
      const pts = g.points.slice();
      pts[h.idx] = ll;
      if (g.kind === 'time') return { ...g, points: pts, ...(h.idx === 0 ? { originName: coordsName(ll), vesselId: undefined } : {}), ...(g.destName && h.idx === pts.length - 1 ? { destName: coordsName(ll) } : {}) };
      return { ...g, points: pts };
    };
    if (st.current.tool?.id === 'terrain' && (h.id === 'draft' || h.id === 'terrain')) { tdispatch({ type: 'movePoint', index: h.idx, ll }); return; } // עדכון השורה ברשימה המשותפת
    if (h.id === 'draft') setDraft((d) => (d ? upd(d) : d));
    else setItems((l) => l.map((x) => (x.id === h.id ? upd(x) : x)));
  }, []);
  /** חישוב זמנים: לחיצה כפולה על נקודת ביניים מוחקת אותה; מוצא ויעד נשארים */
  const deletePoint = (h) => setItems((l) => l.map((x) => (x.id === h.id && x.kind === 'time' && h.idx > 0 && h.idx < x.points.length - 1 ? { ...x, points: x.points.filter((_, j) => j !== h.idx) } : x)));
  const rawLive = draft ? withCursor(draft, cursor) : selected;
  const live = rawLive && rawLive.kind === 'time' && rawLive.speed == null ? { ...rawLive, speed: timeSpeed } : rawLive;
  const m = metrics(live);
  // ===== חקירת שטח (ניתוח אזור) =====
  // הניתוח רץ מ-ts.applied בלבד: בסגירה, ב"עדכון" ובסיום גרירת קודקוד, לא תוך כדי הקלדה
  const analysis = useAreaAnalysis({ polygon: isTerrain && ts.closed ? ts.applied?.points ?? null : null, polygonKey: isTerrain && ts.closed ? ts.applied?.id ?? null : null, rev: ts.rev });
  // "כלים בשטח כעת": שיוך לפי point-in-polygon (כולל הגבול)
  const hits = useMemo(() => (terrainItem ? vessels.filter((v) => pointInPolygon([v.lon, v.lat], terrainItem.points)).map((v) => ({ v })) : []), [terrainItem, vessels]);
  const showEvents = !!terrainItem && analysis.tab === 'range' && analysis.status === 'ready';
  const eventList = showEvents ? analysis.shown.shown : NO_EVENTS;
  const clusters = useMemo(() => clusterEvents(eventList, zoom), [eventList, zoom]);
  const selEvent = showEvents ? eventList.find((e) => e.id === analysis.selId) : undefined;
  st.current.closeCard = selEvent ? () => analysis.setSelId(null) : null;
  const actLabel = activityById(analysis.activity)?.label ?? '';
  // סמל קטן בתוך נקודת האירוע (שלב 5ד): הצבע לא נושא משמעות לבדו
  const actIcon = useMemo(() => renderToStaticMarkup(<ActivityIcon id={analysis.activity} />), [analysis.activity]);
  const selectEvent = (id, { center } = {}) => {
    analysis.setSelId(id);
    const e = eventList.find((x) => x.id === id);
    if (center && e && map) map.easeTo({ center: [e.lon, e.lat], zoom: Math.max(map.getZoom(), zoomToSeparate(e, eventList, map.getZoom())), duration: 600 });
  };
  const zoomInto = (c) => {
    const lons = c.events.map((e) => e.lon);
    const lats = c.events.map((e) => e.lat);
    map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 100, maxZoom: 13, duration: 600 });
  };
  const closableFirst = tool?.id === 'terrain' && draft?.points?.length >= 3;
  // זום המפה (לקיבוץ נקודות): מתעדכן בסיום זום
  useEffect(() => {
    if (!map) return undefined;
    const f = () => setZoom(map.getZoom());
    f();
    map.on('zoomend', f);
    return () => { map.off('zoomend', f); };
  }, [map]);
  // סמלי כלי השיט של המפה (שכבות "vessels" ו-"sel-ring" שנוצרות ב-MapView): מוסתרים במצב חקירת שטח, וב"כלים בשטח כעת" מוצגים רק הכלים שבפוליגון.
  // visibility ו-filter מבחוץ; ביציאה ובכל style.load הערכים המקוריים חוזרים (ל-vessels אין filter מקורי).
  const tabNow = analysis.tab === 'now';
  const hitKey = hits.map((h) => h.v.id).join(',');
  useEffect(() => {
    if (!map) return undefined;
    const apply = () => {
      const showVessels = !explore || tabNow;
      if (map.getLayer('vessels')) {
        map.setLayoutProperty('vessels', 'visibility', showVessels ? 'visible' : 'none');
        map.setFilter('vessels', explore && tabNow ? ['in', ['get', 'id'], ['literal', hitKey ? hitKey.split(',') : []]] : null);
      }
      if (map.getLayer('sel-ring')) map.setLayoutProperty('sel-ring', 'visibility', explore ? 'none' : 'visible');
    };
    apply();
    map.on('style.load', apply);
    return () => { map.off('style.load', apply); };
  }, [map, explore, tabNow, hitKey]);
  // יציאה מהכלי (סגירה, כלי אחר, "נקה הכול"): הפוליגון והניתוח מסתיימים יחד
  useEffect(() => {
    if (!isTerrain) { tdispatch({ type: 'reset' }); setInputMode('click'); }
  }, [isTerrain]);
  // כלי פיתוח וצילומי מסך: מופע המפה זמין בחלון (רק ב-dev)
  useEffect(() => { if (import.meta.env.DEV && map) { window.__seaMap = map; window.__seaFeatures = () => featuresRef.current; } }, [map]);
  useMarkers(map, [
    ...(explore ? [] : scene.chips).map((c) => ({ key: `c-${c.key}`, lngLat: c.lngLat, text: c.text, anchor: c.anchor, offset: c.offset, className: `map-chip ${c.color}${c.vi != null ? ` vi-${c.vi}` : ''}${c.strong ? ' strong' : ''}${c.multi ? ' multi' : ''}${c.dim ? ' dim' : ''}` })),
    ...scene.arrows.map((a) => ({ key: `a-${a.key}`, lngLat: a.lngLat, rotation: a.rotation, className: `map-arrow vi-${a.vi}${a.dim ? ' dim' : ''}` })),
    ...(explore ? [] : setVessels).map((v) => ({ key: `set-${v.id}`, lngLat: [v.lon, v.lat], className: `map-ring set vi-${colors[v.id] ?? 0}${v.id === activeId ? '' : ' dim'}` })),
    ...(analysis.tab === 'now' ? hits : []).map(({ v }) => ({ key: `ring-${v.id}`, lngLat: [v.lon, v.lat], className: 'map-ring' })),
    ...clusters.map((c) => (c.events.length === 1
      ? { key: `ev-${c.id}`, lngLat: [c.lon, c.lat], className: `map-event act-${analysis.activity}${c.id === analysis.selId ? ' sel' : ''}`, html: actIcon, label: `${actLabel}: ${c.events[0].vessel.name}`, onClick: () => selectEvent(c.id) }
      : { key: c.id, lngLat: [c.lon, c.lat], className: `map-cluster act-${analysis.activity}${c.events.some((e) => e.id === analysis.selId) ? ' sel' : ''}`, text: String(c.events.length), label: `קבוצה של ${c.events.length} אירועים, התקרב לפירוק`, onClick: () => zoomInto(c) })),
    ...(hoverLL ? [{ key: 'hover', lngLat: hoverLL, className: 'map-ring small' }] : []),
    ...scene.handles.map((h) => ({ key: `h-${h.key}`, lngLat: h.lngLat, text: h.n != null ? String(h.n) : undefined, className: `map-handle${h.n != null ? ' stop' : ''}${closableFirst && h.id === 'draft' && h.idx === 0 ? ' closable' : ''}`, draggable: true, onDrag: (ll) => moveHandle(h, ll), onDouble: h.id === 'draft' ? finish : h.n != null ? () => deletePoint(h) : undefined,
      onClick: closableFirst && h.id === 'draft' && h.idx === 0 ? finish : undefined, // סגירת פוליגון בלחיצה על הקודקוד הראשון
      onDragEnd: h.id === 'terrain' ? () => applyTerrain('update') : undefined })),
  ]);

  // ===== פאנל =====
  const patchSel = (fn) => setItems((l) => l.map((x) => (x.id === selId ? fn(x) : x)));
  const closeTool = () => { setPend(null); setHoverLL(null); setTool(null); setDraft(null); setCursor(null); setSelId(null); setAreaNotice(''); };
  const hint = hintFor(tool, draft, items, tphase, !!tsetup);
  const meta = mode === 'all' ? <bdi dir="ltr">ALL VESSELS (<span className="num">{setVessels.length}</span>)</bdi> : active ? <bdi dir="ltr">{active.name}</bdi> : null;
  const anyOn = (key) => targets.some((v) => layers[v.id]?.[key]);

  // שדות ונתוני מוצא/יעד לפי מצב: הגדרה (בחירה בחיפוש), שרטוט (הנקודה הראשונה והאחרונה), תוצאה (המסלול)
  const tcur = tphase === 'setup' ? tsetup : tphase === 'draw' ? draft : live;
  const timeProps = {
    points: live?.points ?? [], vesselId: tcur?.vesselId, speedStats: vessels.find((v) => v.id === tcur?.vesselId)?.speedStats, speedMode, setSpeedMode,
    phase: tphase, readMode: timeRead, speedValid: timeSpeed >= 1 && timeSpeed <= 60, onStart: startDraw,  onNewRoute: newRoute, vessels, onPickOrigin: setOrigin, onPickDest: setDest,
    originName: tcur?.originName ?? '',
    destName: tphase === 'result' ? live?.destName ?? '' : tphase === 'draw' ? '' : pend?.name ?? '', // בשרטוט היעד ריק: מוצג רק אחרי הסיום
    onClearOrigin: () => setTsetup(null), onClearDest: () => setPend(null),
    fallback: !!tcur?.fallback, knots: timeSpeed,
    departMode: depart.mode, departMs, setDepart: (mode, ms) => setDepartState({ mode, ms: mode === 'custom' ? (ms ?? Date.now()) : null }), tz,
  };

  let panel = null;
  if (isTerrain) {
    panel = (
      <AreaPanel analysis={analysis} polygon={terrainItem?.points} committed={!!terrainItem} notice={areaNotice} unit={unit} onClose={closeTool}
        ts={ts} dispatch={tdispatch} inputMode={inputMode} setInputMode={setInputMode}
        onShow={() => applyTerrain(ts.closed ? 'update' : 'close')}

        onClear={() => { tdispatch({ type: 'reset' }); setCursor(null); setAreaNotice(''); }}
        hits={hits} watch={watch} onPickVessel={onSelectVessel}
        onAddToList={(list, vids) => setWatch((w) => ({ ...w, [list]: [...new Set([...(w[list] ?? []), ...vids])] }))}
        onSelectEvent={(id) => selectEvent(id, { center: true })} />
    );
  } else if (drawing) {
    panel = (
      <GeneralPanel tool={tool.id} time={timeProps} onHover={setHoverLL} onSpeed={(k) => { if (selected) patchSel((x) => ({ ...x, speed: k })); else setTimeSpeed(k); }} live={!!live} m={m} unit={unit} setUnit={setUnit} items={items} selId={selId} max={MAX_SAVED}
        onSelect={(id) => {
          const it = items.find((x) => x.id === id);
          setDraft(null); setCursor(null); setSelId(id);
          setItems((l) => l.map((x) => (x.id === id ? { ...x, visible: true } : x)));
          setTool({ family: 'general', id: it.kind });
        }}
        onToggle={(id) => setItems((l) => l.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x)))}
        onDelete={(id) => { setItems((l) => l.filter((x) => x.id !== id)); if (selId === id) setSelId(null); }}
        onClose={closeTool}
        onClearCurrent={() => { if (draft) { setDraft(null); setCursor(null); } else if (selId) { setItems((l) => l.filter((x) => x.id !== selId)); setSelId(null); } }}
        onRadius={(r) => { if (isCircle(draft?.kind) && draft.center) commit({ kind: draft.kind, center: draft.center, radius: r }); else if (selected) patchSel((x) => ({ ...x, radius: r })); }} />
    );
  } else if (tool?.family === 'vessel' && targets.length) {
    const close = () => setTool(null);
    if (tool.id === 'prox') {
      panel = (
        <ProximityPanel meta={meta} targets={targets} colors={colors} all={vessels} radii={radii} anyOn={anyOn('prox')} unit={unit} setUnit={setUnit}
          onRadii={vs.setRadii} onToggle={() => setEye('prox')} onClose={close}
          onClear={() => { vs.setRadii(DEFAULT_RADII); vs.setLayer(targetIds, 'prox', false); close(); }} onPickVessel={onSelectVessel} />
      );
    } else if (tool.id === 'route') {
      const statsList = targets.map((v) => trackStats(tracks[v.id] ?? demoTrack(v, rr.hours), rr.hours));
      panel = (
        <RoutePanel meta={meta} targets={targets} colors={colors} info={rr} marks={marks} anyOn={anyOn('route')} statsList={statsList} unit={unit} setUnit={setUnit}
          onMarks={vs.setMarks} onToggle={() => setEye('route')} onClose={close} onClear={() => { vs.setLayer(targetIds, 'route', false); close(); }} />
      );
    }
  }

  const toolStates = {
    ...Object.fromEntries(LAYER_KEYS.map((k) => {
      const n = targets.filter((v) => layers[v.id]?.[k]).length;
      return [k, n === 0 ? 'off' : n === targets.length ? 'on' : 'part'];
    })),
    time: tool?.family === 'general' && tool.id === 'time' ? 'on' : 'off',
  };
  const hasSet = setVessels.length > 0;

  return (
    <>
      <div className="mt-row">
        {children}
        <MapCluster toolsOpen={toolsOpen} onToggleTools={() => setToolsOpen((v) => !v)} />
        {hint && (
          <div className="mt-hint" role="status">
            <span className="mt-hint-long">{hint[0]}</span>
            <span className="mt-hint-short">{hint[1]}</span>
          </div>
        )}
      </div>
      {toolsOpen && (
        <div className={`mt-barwrap${hasSet ? ' with-vbar' : ''}`}>
          <GeneralToolbar active={tool?.family === 'general' ? tool.id : null} onPick={pickGeneral}
            canClear={items.length > 0 || !!draft || !!terrainItem} onClear={() => { setItems([]); setDraft(null); tdispatch({ type: 'reset' }); setCursor(null); setSelId(null); setAreaNotice(''); }} />
        </div>
      )}
      <div className={`mt-stack${hasSet ? ' with-vbar' : ''}`}>{panel}</div>
      {selEvent && <AreaEventCard map={map} event={selEvent} unit={unit} now={Date.now()} onClose={() => analysis.setSelId(null)} />}
      {hasSet && (
        <VesselBar vessels={setVessels} activeId={activeId} colors={colors} mode={mode} limitHit={vs.state.limitHit}
          onSelectAll={() => vs.setMode('all')}
          onFocus={(id) => { vs.setMode('single'); onActivate(id); }}

          onRemove={vs.remove} onClear={vs.clear}
          range={{ from: rr.from, to: rr.to, preset: range.preset }} onRange={vs.setRange}
          toolStates={toolStates} openTool={tool?.family === 'vessel' ? tool.id : tool?.family === 'general' && tool.id === 'time' ? 'time' : null} onTool={(k) => (k === 'time' ? toggleTimeFromVessel() : toggleLayer(k))} canTime={!!active} />
      )}
    </>
  );
}
