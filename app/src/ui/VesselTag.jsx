/**
 * ריבוע הצבע של כלי בסט (--map-vessel-N). בלי מספר (שלב 6ב): הצבע אינו לבדו, כי שם הכלי תמיד מופיע לידו.
 * index: אינדקס הצבע 0..9.
 */
export default function VesselTag({ index = 0 }) {
  return <span className={`mt-swatch vi-${index}`} aria-hidden="true" />;
}
