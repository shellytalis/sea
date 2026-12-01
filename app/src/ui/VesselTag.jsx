/**
 * תג צבע של כלי בסט (שלב 6א): ריבוע בצבע הכלי (--map-vessel-N) ובתוכו מספרו 1..10, כי צבע לא נושא משמעות לבדו.
 * index: אינדקס הצבע 0..9.
 */
export default function VesselTag({ index = 0 }) {
  return <span className={`mt-swatch vi-${index}`} role="img" aria-label={`כלי ${index + 1}`}>{index + 1}</span>;
}
