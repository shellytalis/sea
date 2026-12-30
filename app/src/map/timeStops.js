import { distance } from './geodesy.js';
import { travelHours } from './units.js';

/** נ.צ. של נקודה מהמפה לתצוגה בשדה: קו רוחב, קו אורך, שלוש ספרות אחרי הנקודה: 31.599°N 34.488°E */
export const coordsName = (ll) => `${Math.abs(ll[1]).toFixed(3)}°${ll[1] < 0 ? 'S' : 'N'} ${Math.abs(ll[0]).toFixed(3)}°${ll[0] < 0 ? 'W' : 'E'}`;

/** עצירות חישוב זמנים: לכל נקודה מרחק מצטבר, מרחק הקטע ושעה (ms) מהיציאה ומהמהירות. נקודות מעבר בלבד, בלי זמן שהייה */
export function timeStops(points, knots, departMs) {
  let cum = 0;
  return points.map((p, i) => {
    const seg = i ? distance(points[i - 1], p) : 0;
    cum += seg;
    return { ll: p, seg, cum, at: departMs + travelHours(cum, knots) * 36e5 };
  });
}
