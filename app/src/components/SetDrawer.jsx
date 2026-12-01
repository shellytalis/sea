import { useState } from 'react';
import { Check } from 'lucide-react';
import Drawer from '../ui/Drawer';
import { Shape } from '../ui/Badges';
import { Ltr } from '../ui/Ltr';
import VesselTag from '../ui/VesselTag';
import { SEVERITY_LABEL } from '../ui/severity';

/**
 * מגירת המידע כשנבחר "כל הכלים": רשימת הסט לפי מספר הכלי (תג צבע ממוספר, שם, סוג, צורת חומרה). לחיצה על שורה ממקדת את המפה על הכלי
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
              <VesselTag index={colors[v.id] ?? 0} />
              <Shape risk={v.risk} />
              <span className="set-row-text">
                <Ltr className="cell-name">{v.name}</Ltr>
                <span className="set-row-sub">{v.type} · {SEVERITY_LABEL[v.risk] ?? ''}</span>
              </span>
              {v.id === focus && <Check size={16} aria-label="ממוקד במפה" />}
            </button>
          </li>
        ))}
      </ul>
    </Drawer>
  );
}
