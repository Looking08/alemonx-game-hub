import { HELP_KEY, LEGACY_HELP_KEY } from "./brand.js";
import { commandName, commandText } from "./args.js";
import { parseDetailArgs, parseDetailKey } from "../features/detail/parse.js";
import { gameById } from "./menu/data.js";
import { gameIdOf } from "./menu.js";
import { kogCommands } from "../features/kog/commands.js";
import { pubgCommands } from "../features/pubg/commands.js";
import { valCommands } from "../features/val/commands.js";
import { Format } from "alemonjs";

// src/game/buttons.mjs
const games = {
	kog: {
		name: "王者",
		commands: kogCommands,
		queries: [
			"王者战绩",
			"王者主页",
			"英雄列表"
		]
	},
	pubg: {
		name: "和平",
		commands: pubgCommands,
		queries: [
			"和平战绩",
			"角色卡",
			"和平周报",
			"枪械熟练度",
			"王牌印记"
		]
	},
	val: {
		name: "瓦",
		commands: valCommands,
		queries: [
			"瓦战绩",
			"瓦面板",
			"瓦地图",
			"瓦枪械",
			"瓦特工"
		]
	}
};
const labels = {
	王者帮助: "王者",
	和平帮助: "和平",
	瓦帮助: "瓦",
	[HELP_KEY]: HELP_KEY,
	登录状态: "账号",
	王者战绩: "战绩",
	和平战绩: "战绩",
	瓦战绩: "战绩",
	王者主页: "主页",
	英雄列表: "英雄",
	角色卡: "角色",
	和平周报: "周报",
	枪械熟练度: "枪械",
	王牌印记: "印记",
	瓦面板: "面板",
	瓦地图: "地图",
	瓦枪械: "枪械",
	瓦特工: "特工",
	王者详细1: "王者",
	和平详细1: "和平",
	瓦详细1: "瓦"
};
const shortcuts = (...names) => names.map((name) => [labels[name] || name, commandText(name)]);
const home = [shortcuts("王者帮助", "和平帮助", "瓦帮助"), shortcuts("登录状态", HELP_KEY)];
const detailKeys = [
	"王者对局详情",
	"和平战绩详情",
	"瓦对局详情",
	"瓦同场"
];
function cardActions({ key = "", arg = "", model, loginRequired, loginState, match, failed, game, materialButtons } = {}) {
	if (materialButtons) return materialButtons;
	key = commandName(key);
	if (key === "游戏帮助") key = HELP_KEY;
	const legacy = [
		"对局详情",
		"对局详细",
		"对局"
	].includes(key);
	const detail = legacy ? parseDetailArgs(arg) : parseDetailKey(key);
	if (legacy && !detail.game) return [shortcuts("王者详细1", "和平详细1", "瓦详细1"), home[1]];
	const id = game || detail?.game || key === "腾游帮助" && gameIdOf(arg) || Object.keys(games).find((id) => key === games[id].name + "帮助" || Object.hasOwn(games[id].commands, key)) || model?.theme;
	if (!Object.hasOwn(games, id)) return home;
	const { queries } = games[id];
	const { help, channels, detailWord } = gameById(id);
	const login = channels.map(({ label, cmd }) => [label + "登录", commandText(cmd)]);
	const nav = [["帮助", commandText(help)], ...shortcuts("登录状态", HELP_KEY)];
	if (loginState === "qr" || loginState === "scanned") return [nav];
	if (loginRequired || loginState && loginState !== "success") return [login, nav];
	const rows = [];
	if (key === queries[0] || key === "瓦面板") {
		const count = Math.min(12, model?.sections?.find((s) => s.kind === "rows")?.rows?.length || 0);
		for (let i = 1; i <= count; i++) {
			if ((i - 1) % 4 === 0) rows.push([]);
			rows.at(-1).push([count > 9 ? String(i) : i + "局", "/" + detailWord + i]);
		}
	} else if (!failed && (detail || detailKeys.includes(key))) {
		const total = Math.min(12, Number(match?.total) || 12);
		const n = Number(match?.index || detail?.index || (!legacy && /^\d{1,2}$/.test(arg) ? arg : 1));
		const row = [];
		if (n > 1 && n <= total) row.push(["上一局", "/" + detailWord + (n - 1)]);
		if (n >= 1 && n < total) row.push(["下一局", "/" + detailWord + (n + 1)]);
		if (id === "val" && n >= 1 && n <= total) row.push(key === "瓦同场" ? ["详情", "/瓦详细" + n] : ["同场", "/瓦同场 " + n]);
		if (row.length) rows.push(row);
	}
	const related = shortcuts(...queries.filter((q) => q !== key));
	if (related.length > 4) rows.push(related.splice(0, 3));
	rows.push(related);
	if (key.endsWith("帮助")) rows.push(login);
	const current = key === "腾游帮助" ? help : key;
	rows.push(nav.filter(([, command]) => command !== commandText(current)));
	return rows;
}
function addActions(format, rows, plain) {
	if (plain) return format.addText("\n" + rows.map((row) => row.map(([, command]) => command).join("  ")).join("\n"));
	const group = Format.createButtonGroup();
	rows.forEach((row, index) => {
		group.addRow();
		for (const [label, data] of row) group.addButton(label, data, {
			type: "command",
			autoEnter: true,
			style: index ? "gray" : "blue",
			rawData: {}
		});
	});
	return format.addButtonGroup(group);
}

export { addActions, cardActions };