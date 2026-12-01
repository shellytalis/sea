import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { DEFAULT_RANGE } from '../map/range';
import { MAX_VESSELS, addVessel, removeVessel } from './vesselColors';

/**
 * סט כלי השיט: state ברמת האפליקציה, בזיכרון בלבד (לא ב-URL). נשמר בניווט בתוך האפליקציה, לא ברענון.
 * כולל: הכלים בסט (עד 10), הכלי הפעיל, הבחירה בבורר ("כל הכלים" = mode 'all', כלי בודד = 'single'), צבע לכל כלי (vesselColors.js), מצב השכבות לכל כלי
 * (נשמר גם אחרי הסרה מהסט), והגדרות משותפות: רדיוסי קרבה, טווח תאריכים, יעד הגעה.
 */
export const MAX_SET = MAX_VESSELS;
const NM = 1852;
export const DEFAULT_RADII = [5, 10, 20].map((n) => n * NM);
export const EMPTY_LAYERS = { prox: false, route: false, arrival: false };

const initial = {
  ids: [],
  activeId: null,
  mode: 'single',
  colors: {},
  /** ניסיון להוסיף כלי לסט מלא: אזור הכלים מציג הודעת טקסט (בלי toast), עד הסרה או ניקוי */
  limitHit: false,
  layers: {},
  radii: DEFAULT_RADII,
  range: DEFAULT_RANGE,
  marks: true,
  arrival: { dest: null, destName: '', speed: null },
};

const Ctx = createContext(null);

export function VesselSetProvider({ children }) {
  const [state, setState] = useState(initial);
  const ref = useRef(initial);
  const [toast, setToast] = useState(null);
  const timer = useRef(0);
  const commit = useCallback((fn) => { const next = fn(ref.current); ref.current = next; setState(next); return next; }, []);

  const showToast = useCallback((message, opts = {}) => {
    clearTimeout(timer.current);
    const id = Date.now();
    setToast({ id, message, action: opts.action });
    timer.current = setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), opts.ms ?? 4000);
  }, []);
  const dismissToast = useCallback(() => { clearTimeout(timer.current); setToast(null); }, []);

  const api = useMemo(() => ({
    /** מוסיף לסט ומפעיל. { ok, reason? }. סט מלא: הכלי לא נוסף, ומוצגת הודעה באזור הכלים. כלי שכבר בסט הופך לפעיל. */
    add(id) {
      const s = ref.current;
      if (s.ids.includes(id)) { commit((x) => ({ ...x, activeId: id })); return { ok: true, already: true }; }
      if (s.ids.length >= MAX_SET) { commit((x) => ({ ...x, limitHit: true })); return { ok: false, reason: 'full' }; }
      commit((x) => ({ ...addVessel(x, id), activeId: id }));
      return { ok: true };
    },
    activate(id) { commit((x) => (x.ids.includes(id) ? { ...x, activeId: id } : x)); },
    remove(id) {
      commit((x) => {
        const next = removeVessel(x, id);
        return { ...next, limitHit: false, activeId: x.activeId === id ? (next.ids[next.ids.length - 1] ?? null) : x.activeId };
      });
    },
    /** מנקה את הסט; עם 2+ כלים מוצג toast עם "בטל" ל-5 שניות */
    clear() {
      const s = ref.current;
      const snap = { ids: s.ids, activeId: s.activeId, colors: s.colors };
      commit((x) => ({ ...x, ids: [], activeId: null, colors: {}, limitHit: false }));
      if (snap.ids.length >= 2) {
        showToast(`הסט נוקה (${snap.ids.length} כלים)`, { ms: 5000, action: { label: 'בטל', onClick: () => { commit((x) => ({ ...x, ids: snap.ids, activeId: snap.activeId, colors: snap.colors })); dismissToast(); } } });
      }
    },
    setMode(mode) { commit((x) => ({ ...x, mode })); },
    setLayer(ids, key, on) {
      commit((x) => {
        const layers = { ...x.layers };
        for (const id of ids) layers[id] = { ...EMPTY_LAYERS, ...layers[id], [key]: on };
        return { ...x, layers };
      });
    },
    setRadii(radii) { commit((x) => ({ ...x, radii })); },
    setRange(range) { commit((x) => ({ ...x, range })); },
    setMarks(marks) { commit((x) => ({ ...x, marks })); },
    setArrival(patch) { commit((x) => ({ ...x, arrival: { ...x.arrival, ...patch } })); },
    showToast,
  }), [commit, showToast, dismissToast]);

  const value = useMemo(() => ({ state, ...api }), [state, api]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.action && <button type="button" className="toast-action" onClick={toast.action.onClick}>{toast.action.label}</button>}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useVesselSet() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useVesselSet requires VesselSetProvider');
  return v;
}
