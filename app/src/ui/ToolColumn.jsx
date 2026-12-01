import IconButton from './IconButton';

/**
 * עמודת כלים: כפתורים בטור, כל אחד אייקון ותווית (IconButton עם caption), 56px רוחב. תבנית משותפת לסרגל כלי המפה האנכי
 * ולפקד "מצב" (שלב 6ה). items: [{ id, label, icon, pressed, onClick, className }]
 */
export default function ToolColumn({ items, label, as: Tag = 'div', className = '', ...rest }) {
  return (
    <Tag {...rest} className={`mt-bar${className ? ` ${className}` : ''}`} aria-label={label}>
      {items.map((t) => (
        <IconButton key={t.id} data-item={t.id} icon={t.icon} label={t.label} caption={t.label} className={`mt-tool${t.className ? ` ${t.className}` : ''}`} pressed={t.pressed} onClick={t.onClick} />
      ))}
    </Tag>
  );
}
