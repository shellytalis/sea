/**
 * אייקון "חיפוש מתקדם" (שלב 7ב): זכוכית מגדלת עם סימן סליידרים קטן בתוכה. נוצר כאן כי אין כזה ב-lucide;
 * באותו סגנון של lucide (קו 24x24, stroke ב-currentColor, עיגול קצוות, עובי לפי `.lucide` ב-global.css).
 */
export default function AdvancedSearchIcon({ size = 20, ...rest }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-advanced-search" aria-hidden="true" {...rest}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
      <path d="M7.5 9h1.25M13.25 9h1.25M7.5 13h5.25" />
      <circle cx="11" cy="9" r="1.25" />
      <circle cx="14" cy="13" r="1.25" />
    </svg>
  );
}
