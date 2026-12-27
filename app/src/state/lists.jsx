import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { EXTRA_VESSELS, LISTS, VESSELS } from '../data/vessels';
import { addToList, createList, deleteList, removeFromList, renameList, seedLists } from '../lists/model';

/**
 * רשימות כלי שיט (שלב 12): state ברמת האפליקציה, בזיכרון בלבד (כמו "הוסף לרשימה" היום; לא נשמר ברענון).
 * נזרע מ-LISTS ו-vessel.lists. הפעולות מחזירות { ok, error?, name? }; הלוגיקה עצמה ב-lists/model.js (טהורה, עם בדיקות).
 */
const Ctx = createContext(null);

export function ListsProvider({ children }) {
  const [lists, setLists] = useState(() => seedLists(LISTS, [...VESSELS, ...EXTRA_VESSELS]));
  const ref = useRef(lists);
  const api = useMemo(() => {
    // המצב העדכני נקרא מ-ref, כדי שהתוצאה (ok/error) תהיה זמינה מיד למי שקרא
    const run = (fn) => {
      const r = fn(ref.current);
      if (r.ok) { ref.current = r.lists; setLists(r.lists); }
      return r;
    };
    return {
      lists,
      create: (name) => run((l) => createList(l, name)),
      rename: (from, to) => run((l) => renameList(l, from, to)),
      remove: (name) => run((l) => deleteList(l, name)),
      addVessel: (name, id) => run((l) => addToList(l, name, id)),
      removeVessel: (name, id) => run((l) => removeFromList(l, name, id)),
    };
  }, [lists]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const useLists = () => useContext(Ctx);
