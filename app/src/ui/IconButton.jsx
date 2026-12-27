import { useId } from 'react';

/**
 * כפתור אייקון משותף (שלב 6ג): פאנל הכלי, אשכול הכפתורים העליון והסרגל האנכי. אין גרסאות מקומיות.
 * מצבים: רגיל (רקע שקוף), ריחוף (מסגרת עדינה), פוקוס מקלדת (טבעת), פעיל/לחוץ (aria-pressed: רקע מלא וקו קצר מתחת לאייקון;
 * "mixed" = קו מקווקו), מושבת (aria-disabled: ניגודיות מופחתת וטולטיפ שמסביר למה).
 * בלי caption: אייקון בלבד עם aria-label וטולטיפ (בריחוף ובפוקוס, אחרי השהיה קצרה). עם caption: אייקון ותווית גלויה, בלי טולטיפ.
 * side: צד הטולטיפ. align: 'center' | 'start' | 'end'.
 */
export default function IconButton({ icon: Icon, label, tooltip, caption, side = 'bottom', align = 'center', size, variant, pressed, disabled = false, disabledReason, className = '', onClick, buttonRef, ...rest }) {
  const tipId = useId();
  const tip = disabled && disabledReason ? disabledReason : tooltip ?? label;
  return (
    <button {...rest} ref={buttonRef} type="button" className={`ib${size === 'sm' ? ' sm' : ''}${variant === 'primary' ? ' primary' : ''}${caption ? ' captioned' : ''}${className ? ` ${className}` : ''}`}
      aria-label={caption ? undefined : label} aria-pressed={pressed} aria-disabled={disabled || undefined}
      aria-describedby={!caption && tip !== label ? tipId : undefined} onClick={disabled ? undefined : onClick}>
      <Icon size={size === 'sm' ? 16 : 20} aria-hidden="true" />
      {caption ? <span className="ib-caption">{caption}</span> : <span id={tipId} role="tooltip" className={`ib-tip ${side} ${align}`}>{tip}</span>}
    </button>
  );
}
