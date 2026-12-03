import { useSyncExternalStore } from 'react';
import { Tooltip } from '../ui/Badges';
import Button from '../ui/Button';
import AdvancedSearchIcon from '../ui/AdvancedSearchIcon';
import { ADVANCED_SEARCH_COMPACT_BELOW, ADVANCED_SEARCH_LABEL, advancedSearchView } from '../ui/advancedSearch';

const QUERY = `(max-width: ${ADVANCED_SEARCH_COMPACT_BELOW - 1}px)`;
const subscribe = (cb) => { const m = window.matchMedia(QUERY); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const useCompact = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);

/**
 * כפתור "חיפוש מתקדם" בכותרת הגלובלית (שלבים 7א-7ב): בין שם המסך לשעון, כפתור משני עם טקסט, ובמסך צר אייקון בלבד.
 * ללא סימון "פעיל" (הוא פותח משטח ולא מדליק מצב). הפונקציונליות מחוץ לתכולה: onClick ריק.
 */
export default function AdvancedSearchButton({ onClick }) {
  const view = advancedSearchView(useCompact());
  const icon = <AdvancedSearchIcon size={20} />;
  const common = { variant: 'secondary', size: 'sm', 'aria-haspopup': 'dialog', onClick };
  if (view.showText) {
    return <Button {...common} className="tb-adv" icon={icon}>{ADVANCED_SEARCH_LABEL}</Button>;
  }
  return (
    <Tooltip text={view.tooltip}>
      <Button {...common} className="tb-adv compact" aria-label={view.ariaLabel} icon={icon} />
    </Tooltip>
  );
}
