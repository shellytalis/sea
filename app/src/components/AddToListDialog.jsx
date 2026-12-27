import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { useLists } from "../state/lists";
import Dialog from "../ui/Dialog";
import Button from "../ui/Button";
import { TextField } from "../ui/Fields";
/**
 * הוספה לרשימה: רשימה שהכלי כבר בה מוצגת מושבתת עם הסבר, ולא נדרסת רשומה קיימת.
 * מקור הרשימות וההוספה: state/lists.jsx (שלב 12), אותו מקור כמו דף "רשימות".
 */
export default function AddToListDialog({ vessel, onClose }) {
  const store = useLists();
  const [sel, setSel] = useState(null);
  const [note, setNote] = useState("");
  const [done, setDone] = useState(null);
  const add = () => {
    if (store.addVessel(sel, vessel.id).ok) setDone(sel);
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
        {store.lists.map(({ name: l, ids }) => {
    const has = ids.includes(vessel.id);
    return <label key={l} className="ui-check">
              <input type="radio" name="list" disabled={has} checked={sel === l} onChange={() => setSel(l)} />
              <span>{l}{has && <span className="ui-hint"> · הכלי כבר קיים ברשימה זו</span>}</span>
            </label>;
  })}
      </fieldset>
      <TextField label="הערה (אופציונלי)" value={note} onChange={(e) => setNote(e.target.value)} />
    </Dialog>;
}
