import { Fragment } from 'react';
import Dialog from './Dialog';
import Button from './Button';
import { confirmVerb } from './confirmText';

/**
 * דיאלוג אישור מחיקה/הסרה יחיד לכל המערכת (נבנה על Dialog).
 * action: 'delete' | 'remove'; noun: "תיקייה"; name: שם הפריט; lines: שורות תוצאה (טקסט או JSX);
 * irreversible: ברירת מחדל true למחיקה ו-false להסרה. title/confirmLabel רק לדריסה.
 * הפוקוס ההתחלתי על "ביטול", כך ש-Enter לא מוחק בטעות. הגוף פסקה אחת: השורות ברצף ואחריהן "אי אפשר לשחזר". gender משמש את הודעת הסיום (confirmDone).
 */
export default function ConfirmDialog({ action = 'delete', noun, name, lines = [], irreversible = action === 'delete', onConfirm, onClose, title, confirmLabel }) {
  const v = confirmVerb(action);
  return (
    <Dialog className="ui-confirm" onClose={onClose}
      title={title ?? <>{v.inf} את ה{noun} ״<bdi>{name}</bdi>״?</>}
      footer={<>
        <Button variant="danger" onClick={onConfirm}>{confirmLabel ?? v.label}</Button>
        <Button data-autofocus onClick={onClose}>ביטול</Button>
      </>}>
      <p className="ui-confirm-text">
        {lines.map((l, i) => <Fragment key={i}>{i > 0 && ' '}{l}</Fragment>)}
        {irreversible && <>{lines.length > 0 && <br />}אי אפשר לשחזר את המחיקה.</>}
      </p>
    </Dialog>
  );
}
