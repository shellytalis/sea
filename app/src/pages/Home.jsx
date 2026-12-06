import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import MapView from '../components/MapView';
import MapSearch from '../components/MapSearch';
import MapTools from '../components/map-tools/MapTools';
import BroadcastPopup, { vesselBroadcastRows } from '../components/BroadcastPopup';
import SetDrawer from '../components/SetDrawer';
import { VESSELS, getVessel } from '../data/vessels';
import { useVesselSet } from '../state/vesselSet';
import { byColor } from '../state/vesselColors';
import { mapRisk } from '../ui/severity';

// המפה מוקפאת ומכירה רק none/warning/danger: ההמרה מהסולם האחיד נעשית כאן, לא בתוכה
const MAP_VESSELS = VESSELS.map((v) => ({ ...v, risk: mapRisk(v.risk) }));

export default function Home() {
  const [params, setParams] = useSearchParams();
  const vs = useVesselSet();
  const { ids, activeId, mode, colors } = vs.state;
  const urlId = params.get('v');
  const active = getVessel(activeId);
  const [map, setMap] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(() => !!activeId);
  // במהלך ציור בכלי כללי, לחיצה על סמל כלי שייכת לציור ולא לבחירה
  const blockSelect = useRef(false);

  // כניסה עם ?v= מוסיפה לסט. אם הסט מלא: הבורר נפתח עם ההסבר, והכתובת חוזרת לכלי הפעיל
  useEffect(() => {
    if (!urlId || !getVessel(urlId)) return;
    const r = vs.add(urlId);
    if (r.ok) setDrawerOpen(true);
    else setParams(activeId ? { v: activeId } : {}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlId]);

  /** לחיצה על כלי במפה, בחירה בחיפוש או בשורה בפאנל: מוסיפה לסט (עד 10) והופכת לפעיל; כלי שכבר בסט הופך לפעיל */
  const select = (id) => {
    const r = vs.add(id);
    if (r.ok) { setDrawerOpen(true); setParams({ v: id }, { replace: true }); }
  };
  /** כלי שכבר בסט הופך לפעיל (dropdown הסט, מגירת הסט) */
  const activate = (id) => { vs.activate(id); setDrawerOpen(true); setParams({ v: id }, { replace: true }); };
  const closeDrawer = () => { setDrawerOpen(false); setParams({}, { replace: true }); };

  const showDrawer = drawerOpen && !!active;
  // כלי בודד: חלון "נתוני שידור" צף (שלב 8) במקום המגירה; המגירה העוגנת נשארה רק ל"כל הכלים"
  const showSetDrawer = showDrawer && mode === 'all';
  const setVessels = [...ids].sort(byColor(colors)).map((id) => getVessel(id)).filter(Boolean);
  // העמודה הראשונה היא בצד ההתחלה (ימין ב-RTL): מגירה מימין, מפה משמאל.
  // החיפוש וכלי המפה הם רכיבים אחים מעל המפה, לא חלק מקוד המפה.
  return (
    <div className={`workspace${showSetDrawer ? ' with-drawer' : ''}`}>
      {showSetDrawer && <SetDrawer vessels={setVessels} colors={colors} onActivate={activate} onClose={closeDrawer} />}
      <div className="map-col">
        <MapView vessels={MAP_VESSELS} selectedId={activeId ?? undefined} onMapReady={setMap}
          onSelect={(id) => { if (!blockSelect.current) select(id); }} />
        {showDrawer && mode !== 'all' && (
          <BroadcastPopup className="bp-float" name={active.name} rows={vesselBroadcastRows(active)} onClose={closeDrawer}
            onFocusMap={() => map?.easeTo({ center: [active.lon, active.lat], zoom: Math.max(map.getZoom(), 6), duration: 600 })} />
        )}
        <MapTools map={map} vessels={VESSELS} blockRef={blockSelect} onActivate={activate} onSelectVessel={select}>
          <MapSearch onPickVessel={select} />
        </MapTools>
      </div>
    </div>
  );
}
