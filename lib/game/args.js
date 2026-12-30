import { HELP_KEY, LEGACY_HELP_KEY } from "./brand.js";

// src/game/args.mjs
const COMMAND_PREFIXES = Object.freeze([
	"/",
	"#",
	"＃",
	"!",
	"！"
]);
function commandName(value) {
	const text = String(value ?? "").trim();
	let start = 0;
	while (COMMAND_PREFIXES.includes(text[start])) start++;
	return text.slice(start).trimStart();
}
function commandText(value) {
	const text = commandName(value);
	const key = text.split(/\s/, 1)[0];
	const canonical = key === "游戏帮助" ? HELP_KEY + text.slice(key.length) : text;
	return COMMAND_PREFIXES[0] + canonical;
}
/** 从路由里取参数；兼容「指令名 参数」和「指令名参数」两种写法 */
function argOf(route, event, all = false) {
	const args = route?.rawArgs || [];
	if (args.length) return String(all ? args.join(" ") : args[0]).trim();
	const raw = commandName(event?.MessageText);
	const key = commandName(route?.key);
	if (!key || !raw.startsWith(key)) return "";
	return raw.slice(key.length).trim();
}

export { COMMAND_PREFIXES, argOf, commandName, commandText };