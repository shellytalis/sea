import { Map, Building2, List, ListChecks, Route, Anchor, FlaskConical, BrainCircuit } from 'lucide-react';

/**
 * יעדי תפריט הצד הראשי. group: "core" (ליבה) או "analysis" (ניתוח); קו מפריד בין קבוצות מוצג רק כשכולם גלויים (nav/railLayout.js).
 * הסדר: כל הליבה ואז הניתוח, כדי שהקבוצות יהיו רציפות. label: השם המלא (tooltip, aria-label, תפריט "עוד"); short: התווית בתפריט כשהיא ארוכה.
 * match: מתי הפריט פעיל; דפי כלי שייכים ל"מפה", דפי חברה ל"חברות".
 */
export const NAV = [
  { id: 'map', to: '/', icon: Map, label: 'מפה', group: 'core', match: (p) => p === '/' || p.startsWith('/vessels') },
  { id: 'companies', to: '/companies', icon: Building2, label: 'חברות', group: 'core', match: (p) => p.startsWith('/companies') },
  { id: 'lists', to: '/lists', icon: List, label: 'רשימות', group: 'core', match: (p) => p.startsWith('/lists') },
  { id: 'ports', to: '/ports', icon: Anchor, label: 'נמלים', group: 'core', match: (p) => p.startsWith('/ports') },
  { id: 'tracking', to: '/tracking', icon: ListChecks, label: 'אוניות למעקב', short: 'מעקב', group: 'analysis', match: (p) => p.startsWith('/tracking') },
  { id: 'od', to: '/od', icon: Route, label: 'ניתוח מקור–יעד', short: 'ניתוח', group: 'analysis', match: (p) => p.startsWith('/od') },
  { id: 'models', to: '/models', icon: FlaskConical, label: 'מודלים', group: 'analysis', match: (p) => p.startsWith('/models') },
  { id: 'ai-models', to: '/ai-models', icon: BrainCircuit, label: 'מודלי בינה מלאכותית', short: 'מודלי AI', group: 'analysis', match: (p) => p.startsWith('/ai-models') },
];
