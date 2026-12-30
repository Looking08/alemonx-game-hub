// src/game/render/layout.mjs
const CANVAS_W = 840;
const VIEWPORT_H = 600;
function columnsFor(n) {
	if (n <= 3) return Math.max(n, 1);
	if (n === 4 || n === 8) return 4;
	return 3;
}
function gridColumns(section) {
	if (section.aspect > 1 && [6, 9].includes(section.items?.length) && section.columns >= 3) return 3;
	const max = section.aspect < 1 ? 3 : section.aspect > 1 ? 4 : 6;
	return Math.max(1, Math.min(max, Number(section.columns) || 5));
}

export { CANVAS_W, VIEWPORT_H, columnsFor, gridColumns };