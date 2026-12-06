/**
 * טקסט השדה הסגור במצב summary (סינון "או": מספיק ערך אחד מהנבחרים): ריק = "הכל", ערך אחד = שמו,
 * שניים = "A או B", שלושה ומעלה = "N נבחרו (לפחות אחד מהם)" (שלב 10).
 */
export const multiSummary = (value, placeholder = 'הכל') => (value.length === 0 ? placeholder : value.length === 1 ? value[0] : value.length === 2 ? `${value[0]} או ${value[1]}` : `${value.length} נבחרו (לפחות אחד מהם)`);
