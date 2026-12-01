import { useState } from 'react';

import Drawer from '../ui/Drawer';
import { Shape } from '../ui/Badges';
import { Ltr } from '../ui/Ltr';
import VesselTag from '../ui/VesselTag';
import { SEVERITY_LABEL } from '../ui/severity';

/**
 * מגירת המידע כשנבחר "כל הכלים": רשימת הסט (ריבוע צבע, שם, סוג, צורת חומרה). השורה הממוקדת מסומנת ברקע, בפס וב-aria-current (בלי ✓). לחיצה על שורה ממקדת את המפה על הכלי
 * ומגדירה אותו פעיל, בלי לצאת מהמצב. עם הבחירה ב"כל הכלים" אין כלי מסומן (הבחירה הבודדת נוקתה); שורה מסומנת רק אחרי לחיצה עליה כאן.
 */
export default function SetDrawer({ vessels, colors, onActivate, onClose }) {
  const [focus, setFocus] = useState(null);
  return (
    <Drawer side="start" label="הסט" title={<>הסט ({vessels.length})<div className="ui-drawer-sub">לחיצה על כלי ממקדת אותו במפה</div></>} onClose={onClose}>
      <ul className="set-list" aria-label="כלים בסט">
        {vessels.map((v) => (
          <li key={v.id}>
            <button type="button" className={`set-row${v.id === focus ? ' on' : ''}`} aria-current={v.id === focus || undefined} onClick={() => { setFocus(v.id); onActivate(v.id); }}>
              <Shape risk={v.risk} />
              <span className="set-row-text">
                <span className="mt-rowname" dir="ltr"><VesselTag index={colors[v.id] ?? 0} /><Ltr className="cell-name">{v.name}</Ltr></span>
                <span className="set-row-sub">{v.type} · {SEVERITY_LABEL[v.risk] ?? ''}</span>
              </span>

            </button>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
