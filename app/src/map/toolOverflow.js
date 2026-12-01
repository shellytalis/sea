/** עד MAX_VISIBLE_TOOLS כלים גלויים בסרגל כלי השיט; השאר בתפריט "⋯" (שלב 6ג). פונקציה טהורה */
export const MAX_VISIBLE_TOOLS = 5;

/** @template T @param {T[]} tools @returns {{visible: T[], overflow: T[]}} */
export function splitTools(tools, max = MAX_VISIBLE_TOOLS) {
  return { visible: tools.slice(0, max), overflow: tools.slice(max) };
}
