import { useId } from 'react';
import Dialog from './Dialog';
import Button from './Button';

/**
 * דיאלוג טופס ליצירה ולעריכה (נבנה על Dialog). Enter בשדה שולח; פוקוס פתיחה על השדה הראשון; שגיאה מוצגת מתחת לשדה (בשדה עצמו).
 * submitLabel: "יצירה" / "שמירה"; canSubmit: בעריכה false כל עוד אין שינוי; dirty: יש שינויים שלא נשמרו (הרקע לא סוגר).
 */
export default function FormDialog({ title, submitLabel, onSubmit, onClose, dirty = false, canSubmit = true, className = '', children }) {
  const id = useId();
  return (
    <Dialog title={title} onClose={onClose} dirty={dirty} className={className}
      footer={<>
        <Button variant="primary" type="submit" form={id} disabled={!canSubmit}>{submitLabel}</Button>
        <Button onClick={onClose}>ביטול</Button>
      </>}>
      <form id={id} className="ui-form" noValidate onSubmit={(e) => { e.preventDefault(); if (canSubmit) onSubmit(); }}>
        {children}
      </form>
    </Dialog>
  );
}
