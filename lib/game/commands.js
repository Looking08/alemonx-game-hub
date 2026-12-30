import { HELP_KEY, LEGACY_HELP_KEY } from "./brand.js";
import { commandName } from "./args.js";
import { kogBattleDetailCard } from "../features/kog/cards.js";
import { pubgBattleDetailCard } from "../features/pubg/cards.js";
import { valMatchDetailCard } from "../features/val/cards.js";
import { DETAIL_NAME, DETAIL_WORD, parseDetailArgs, parseDetailKey } from "../features/detail/parse.js";
import { statusCard, unbindCard } from "../features/account/cards.js";
import { valCommands } from "../features/val/commands.js";
import { pubgCommands } from "../features/pubg/commands.js";
import { kogCommands } from "../features/kog/commands.js";
import "./cards.js";
import { gameHelpText, gameIdOf, level1Text, menuImage } from "./menu.js";

// src/game/commands.mjs
/**
* 帮助：一级菜单（支持的三个游戏），带参数直接跳二级。
* 菜单是预渲染的 PNG，同时保留发送失败时的文字说明；没有图（新机器没跑过 render.mjs）回退文本。
*/
function helpMenu(arg) {
	const gameId = gameIdOf(arg);
	return {
		image: menuImage(gameId || "help"),
		text: gameId ? gameHelpText(gameId) : level1Text()
	};
}
function battleDetailOf(userKey, game, index) {
	if (game === "kog") return kogBattleDetailCard(userKey, index);
	if (game === "pubg") return pubgBattleDetailCard(userKey, index);
	return valMatchDetailCard(userKey, index);
}
function detailPicker() {
	return {
		model: {
			eyebrow: "对局详情 · 选游戏",
			title: "要看哪一款的对局？",
			subtitle: "发送「/瓦详细2」查看倒数第二局，末尾数字可替换",
			accent: "#5b7cfa",
			theme: "common",
			icon: "folder",
			sections: [{
				kind: "chips",
				chips: [
					"/瓦详细1",
					"/王者详细1",
					"/和平详细1"
				],
				hot: true
			}],
			footer: "/瓦详细1 · /王者详细2 · /和平详细3"
		},
		text: "用法：/瓦详细1、/王者详细1、/和平详细1"
	};
}
function detailRoute(arg, userKey) {
	const { game, index } = parseDetailArgs(arg);
	if (!game) return detailPicker();
	return battleDetailOf(userKey, game, index);
}
/**
* 连写指令 → handler。`局号` 可以省略（`瓦详细` 就是第 1 局），
* 也可以放到空格后面（`瓦详细 2`），两条路都通。
*/
function detailHandlerOf(key, arg) {
	const parsed = parseDetailKey(key);
	if (!parsed) return null;
	let index = parsed.index;
	if (!index) {
		const num = String(arg || "").trim().match(/^(\d{1,2})$/);
		index = num ? num[1] : "1";
	}
	return (_, userKey) => battleDetailOf(userKey, parsed.game, index);
}
const ROUTES = {
	[HELP_KEY]: helpMenu,
	[LEGACY_HELP_KEY]: helpMenu,
	王者帮助: () => helpMenu("kog"),
	和平帮助: () => helpMenu("pubg"),
	瓦帮助: () => helpMenu("val"),
	登录状态: (_, userKey) => statusCard(userKey),
	对局详情: (arg, userKey) => detailRoute(arg, userKey),
	对局详细: (arg, userKey) => detailRoute(arg, userKey),
	对局: (arg, userKey) => detailRoute(arg, userKey),
	...kogCommands,
	...pubgCommands,
	...valCommands,
	解绑: (arg, userKey) => unbindCard(userKey, arg)
};
/** 供离线自测：固定指令直接查表，连写指令（瓦详细2）走 detailHandlerOf */
const handlers = Object.freeze(ROUTES);
function resolveHandler(key, arg = "") {
	const name = commandName(key);
	return Object.hasOwn(ROUTES, name) ? ROUTES[name] : detailHandlerOf(name, arg);
}

export { DETAIL_NAME, DETAIL_WORD, handlers, parseDetailKey, resolveHandler };