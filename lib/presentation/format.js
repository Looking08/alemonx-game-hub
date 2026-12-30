// src/presentation/format.mjs
/** 亮色主题下的主色：官方色的压深版，白底上过对比度（正文 ≥4.5:1） */
const ACCENT = {
	kog: "#b07d1a",
	pubg: "#b45f1d",
	val: "#d8354a",
	common: "#3550b5"
};
const ICON = {
	kog: "crown",
	pubg: "parachute",
	val: "crosshair",
	common: "gear"
};
const fit = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
/** 卡片里 `.fig .line` 是原样注入的（要用 <b> 上色），所以文本必须自己转义 */
const esc = (text) => String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** 0.1276 → 12.8%，已经是字符串的（"63.0"）补个百分号 */
function pct(value, digits = 1) {
	const n = Number(value);
	if (!Number.isFinite(n)) return "—";
	if (n > 0 && n <= 1) return `${(n * 100).toFixed(digits)}%`;
	return `${n.toFixed(digits)}%`;
}
/** 小数保留一位，去掉多余的 .0 */
const dec = (value, digits = 1) => {
	const n = Number(value);
	if (!Number.isFinite(n)) return fit(value) || "—";
	return n.toFixed(digits).replace(/\.0$/, "");
};
/** 对局结果 → 胶囊语义色。先判负（「失败」「负」），再判胜，避免「2胜1负」这类混合文本误判 */
function toneOf(result) {
	const text = fit(result);
	if (!text) return "";
	if (/失败|落败|负$|lose|defeat/i.test(text)) return "lose";
	if (/胜利|获胜|赢|win/i.test(text)) return "win";
	if (/平局|平分|draw/i.test(text)) return "flat";
	return "";
}
const PILL_TEXT = {
	win: "胜利",
	lose: "失败",
	flat: "平局"
};
function pick(obj, keys) {
	for (const key of keys) {
		const value = obj?.[key];
		if (value !== void 0 && value !== null && value !== "" && typeof value !== "object") return value;
	}
	return "";
}
function fmtTime(ms) {
	if (!ms) return "";
	const date = new Date(Number(ms));
	if (Number.isNaN(date.getTime())) return "";
	const p = (n) => String(n).padStart(2, "0");
	return `${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}
function fmtPercent(value) {
	const text = fit(value);
	if (!text) return "";
	return /%/.test(text) || !/^[\d.]+$/.test(text) ? text : `${text}%`;
}
const clip = (text, max) => text.length > max ? `${text.slice(0, max - 1)}…` : text;

export { ACCENT, ICON, PILL_TEXT, clip, dec, esc, fit, fmtPercent, fmtTime, pct, pick, toneOf };