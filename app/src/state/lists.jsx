import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { FOLDER_SEED } from '../data/lists';
import { EXTRA_VESSELS, VESSELS } from '../data/vessels';
import { addToList, createFolder, createList, deleteFolder, deleteList, removeFromList, renameFolder, renameList, normalizeState, seedState, setReason } from '../lists/model';

/**
 * תיקיות ורשימות כלי שיט (שלבים 12 ו-12ב): state ברמת האפליקציה, בזיכרון בלבד (לא נשמר ברענון).
 * נזרע מ-data/lists.js ומ-vessel.lists. הפעולות מחזירות { ok, error?, id? }; הלוגיקה עצמה ב-lists/model.js (טהורה, עם בדיקות).
 */
const Ctx = createContext(null);
// המשתמש המחובר באפליקציה הוא קבוע דמה (כמו בכותרת העליונה); אין עדיין מקור משותף
const CURRENT_USER = 'דנה כהן';

export function ListsProvider({ children }) {
  const [state, setState] = useState(() => normalizeState(seedState(FOLDER_SEED, [...VESSELS, ...EXTRA_VESSELS])));
  const ref = useRef(state);
  const api = useMemo(() => {
    // המצב העדכני נקרא מ-ref, כדי שהתוצאה (ok/error) תהיה זמינה מיד למי שקרא
    const run = (fn) => {
      const r = fn(ref.current);
      if (r.ok) { ref.current = r.state; setState(r.state); }
      return r;
    };
    return {
      state,
      folders: state.folders,
      lists: state.lists,
      createFolder: (name) => run((s) => createFolder(s, name)),
      renameFolder: (id, name) => run((s) => renameFolder(s, id, name)),
      deleteFolder: (id) => run((s) => deleteFolder(s, id)),
      createList: (folderId, name) => run((s) => createList(s, folderId, name)),
      renameList: (id, name) => run((s) => renameList(s, id, name)),
      deleteList: (id) => run((s) => deleteList(s, id)),
      addVessel: (id, vesselId, opts) => run((s) => addToList(s, id, vesselId, { by: CURRENT_USER, ...opts })),
      removeVessel: (id, vesselId) => run((s) => removeFromList(s, id, vesselId)),
      setReason: (id, vesselId, text) => run((s) => setReason(s, id, vesselId, text)),
    };
  }, [state]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const useLists = () => useContext(Ctx);
