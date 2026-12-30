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
	瓦英雄: "图鉴",
	瓦同场: "同场",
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
function cardActions({ key = "", arg = "", model, loginRequired, loginState, match, failed, game, buttons, hero, type, empty, master } = {}) {
	if (buttons) return buttons;
	key = commandName(key);
	if (key === "游戏帮助") key = HELP_KEY;
	const legacy = [
		"对局详情",
		"对局详细",
		"对局"
	].includes(key);
	const detail = legacy ? parseDetailArgs(arg) : parseDetailKey(key);
	if (legacy && !detail.game) return [shortcuts("王者详细1", "和平详细1", "瓦详细1")];
	const id = game || detail?.game || key === "腾游帮助" && gameIdOf(arg) || Object.keys(games).find((id) => key === games[id].name + "帮助" || Object.hasOwn(games[id].commands, key)) || model?.theme;
	if (key === "登录状态") return [shortcuts("王者帮助", "和平帮助", "瓦帮助"), shortcuts(HELP_KEY)];
	if (!Object.hasOwn(games, id)) {
		if (key === "腾游帮助" && master) return [home[0], [...home[1], ["素材", "/腾游素材"]]];
		return key === "腾游帮助" || key === "解绑" ? home : [];
	}
	const { queries } = games[id];
	const { help, channels, detailWord } = gameById(id);
	const login = channels.map(({ label, cmd }) => [label + "登录", commandText(cmd)]);
	const nav = [["帮助", commandText(help)], ...shortcuts("登录状态", HELP_KEY)];
	if (loginState === "scanned") return [];
	if (loginRequired || loginState && loginState !== "success") return [login];
	if (loginState === "success") return [shortcuts(queries[1], queries[0], "登录状态")];
	const helpButton = ["帮助", commandText(help)];
	if (failed || empty || type === "text") {
		if (failed && !empty && detail) {
			const index = Number(detail.index || !legacy && arg || 1);
			if (Number.isInteger(index) && index >= 1 && index <= 12) return [[["重试", "/" + detailWord + index], ...shortcuts(queries[0])]];
		}
		if (failed && !empty && Object.hasOwn(games[id].commands, key) && (!arg || /^[\p{Script=Han}A-Za-z0-9·]{1,16}$/u.test(arg))) return [[["重试", commandText([key, arg].filter(Boolean).join(" "))], helpButton]];
		return [[...shortcuts(queries[key === queries[0] ? 1 : 0]), helpButton]];
	}
	if (id === "kog" && typeof hero === "string" && /^[\p{Script=Han}A-Za-z0-9·]{1,12}$/u.test(hero)) {
		const row = [];
		if (!["英雄皮肤", "查皮肤"].includes(key)) row.push(["皮肤", "/英雄皮肤 " + hero]);
		if (key !== "英雄战力") row.push(["战力", "/英雄战力 " + hero]);
		return [[
			...row,
			...shortcuts("英雄列表"),
			helpButton
		]];
	}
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
	if (key.endsWith("帮助")) {
		if (id === "kog") related.push([
			"皮肤",
			"/英雄皮肤",
			false
		], [
			"战力",
			"/英雄战力",
			false
		]);
		if (id === "val") related.push(...shortcuts("瓦英雄", "瓦同场"));
		if (related.length > 4) rows.push(related.splice(0, 3));
		rows.push(related, login, nav.filter(([, command]) => command !== commandText(help)));
		return rows;
	}
	if (key === "瓦英雄") return [shortcuts("瓦特工", "瓦地图"), [helpButton]];
	if (key === "瓦枪械") {
		const sorts = [
			"击杀",
			"爆头",
			"回合",
			"最远"
		];
		const current = sorts.find((sort) => String(arg).includes(sort)) || "击杀";
		return [sorts.filter((sort) => sort !== current).map((sort) => [sort, "/瓦枪械 " + sort]), [...shortcuts("瓦特工"), helpButton]];
	}
	if (detail || detailKeys.includes(key)) rows.push(shortcuts(queries[0], queries[1]));
	else rows.push([...related.slice(0, 3), helpButton]);
	return rows;
}
function addActions(format, rows, plain, body = "") {
	if (plain) {
		const existing = new Set(body.split(/[\n　，。：:、；「」【】]| {2,}/).map((part) => part.trim()));
		const text = [body, ...rows.map((row) => row.map(([, cmd]) => cmd).filter((cmd) => !existing.has(cmd)).join("  ")).filter(Boolean)].filter(Boolean).join("\n");
		return text ? format.addText(text) : format;
	}
	if (body) format.addText(body);
	if (!rows.length) return format;
	const group = Format.createButtonGroup();
	rows.forEach((row, index) => {
		group.addRow();
		for (const [label, data, autoEnter = true] of row) group.addButton(label, data, {
			type: "command",
			autoEnter,
			style: index ? "gray" : "blue",
			rawData: {}
		});
	});
	return format.addButtonGroup(group);
}

export { addActions, cardActions };