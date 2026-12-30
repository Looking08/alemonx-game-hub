// JSXP 按 body 的实际边界截图。视口只决定初始布局，长文本、长列表由浏览器自然撑高。
export const CANVAS_W = 840
export const VIEWPORT_H = 600

export function columnsFor(n) {
  if (n <= 3) return Math.max(n, 1)
  if (n === 4 || n === 8) return 4
  return 3
}

export function gridColumns(section) {
  if (section.aspect > 1 && [6, 9].includes(section.items?.length) && section.columns >= 3) return 3
  const max = section.aspect < 1 ? 3 : section.aspect > 1 ? 4 : 6
  return Math.max(1, Math.min(max, Number(section.columns) || 5))
}
