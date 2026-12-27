import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { sortedFolders } from "../lists/model";
import { useLists } from "../state/lists";
import Dialog from "../ui/Dialog";
import Button from "../ui/Button";
import { TextField } from "../ui/Fields";
/**
 * הוספה לרשימה: הרשימות מקובצות לפי תיקייה (כותרת קבוצה לכל תיקייה). רשימה שהכלי כבר בה מוצגת מושבתת עם הסבר, ולא נדרסת רשומה קיימת.
 * מקור התיקיות, הרשימות וההוספה: state/lists.jsx (שלבים 12 ו-12ב), אותו מקור כמו דף "רשימות".
 */
export default function AddToListDialog({ vessel, onClose }) {
  const store = useLists();
  const [sel, setSel] = useState(null);
  const [note, setNote] = useState("");
  const [done, setDone] = useState(null);
  const groups = sortedFolders(store.state).map((f) => ({ folder: f, lists: store.lists.filter((l) => l.folderId === f.id) })).filter((g) => g.lists.length > 0);
  const add = () => {
    const l = store.lists.find((x) => x.id === sel);
    if (l && store.addVessel(sel, vessel.id).ok) setDone(l.name);
  };
  if (done) {
    return <Dialog title="הוספה לרשימה" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>סגור</Button>}>
        <p className="ui-success" role="status"><CircleCheck size={16} aria-hidden="true" />הכלי נוסף לרשימה "{done}"</p>
      </Dialog>;
  }
  return <Dialog title="הוספה לרשימה" onClose={onClose} footer={<>
        <Button variant="primary" disabled={!sel} onClick={add}>הוסף</Button>
        <Button onClick={onClose}>ביטול</Button>
      </>}>
      <fieldset className="ui-checks">
        <legend>בחר רשימה</legend>
        {groups.length === 0 && <span className="ui-hint">אין רשימות. צור רשימה בדף "רשימות".</span>}
        {groups.map(({ folder, lists }) => (
          <div key={folder.id} role="group" aria-label={`תיקייה ${folder.name}`} className="ui-check-group">
            <div className="ui-check-group-label" aria-hidden="true">{folder.name}</div>
            {lists.map((l) => {
              const has = l.ids.includes(vessel.id);
              return <label key={l.id} className="ui-check">
                  <input type="radio" name="list" disabled={has} checked={sel === l.id} onChange={() => setSel(l.id)} />
                  <span>{l.name}{has && <span className="ui-hint"> · הכלי כבר קיים ברשימה זו</span>}</span>
                </label>;
            })}
          </div>
        ))}
      </fieldset>
      <TextField label="הערה (אופציונלי)" value={note} onChange={(e) => setNote(e.target.value)} />
    </Dialog>;
}
