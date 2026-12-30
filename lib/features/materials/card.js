import { gameIdOf } from "../../game/menu.js";
import { manage, materialSignal, names, status } from "./store.js";

// src/features/materials/card.mjs
const actions = [
	"安装",
	"更新",
	"检查",
	"修复",
	"卸载"
];
const commands = ["腾游素材", ...actions.map((a) => "腾游" + a + "素材")];
const games = Object.keys(names);
const short = {
	kog: "王者",
	pubg: "和平",
	val: "瓦"
};
function buttons(game) {
	const target = short[game] || "全部";
	const button = (action) => [action, "/腾游" + action + "素材 " + target];
	return [
		games.map((id) => [short[id], "/腾游素材 " + short[id]]),
		[
			"安装",
			"更新",
			"检查",
			"修复"
		].map(button),
		[
			...game ? [button("卸载")] : [],
			["总览", "/腾游素材"],
			["帮助", "/腾游帮助"]
		]
	];
}
async function materialCard(key, arg, master) {
	if (!master) return { text: "仅机器人主人可以管理素材。" };
	const action = actions[commands.indexOf(key) - 1];
	const game = gameIdOf(arg);
	if (!commands.includes(key) || arg && !game && arg !== "全部" || action === "卸载" && !game && arg !== "全部") return {
		text: "请指定王者、和平、瓦或全部，例如 /腾游检查素材 王者。",
		materialButtons: buttons("")
	};
	const signal = materialSignal();
	const results = {};
	if (action) await Promise.all((game ? [game] : games).map(async (id) => {
		if (signal.aborted) return;
		try {
			results[id] = await manage(id, action);
		} catch (error) {
			if (signal.aborted) return;
			results[id] = error.message === "素材包正在使用" ? "任务进行中" : action + "失败，请重试";
			console.warn("[素材]", id, action, error.code || error.name);
		}
	}));
	const rows = games.map((id) => {
		const { state, version, target, count, bytes } = status(id);
		const versionText = version && version !== target ? "v" + version + " → " : "";
		return {
			game: id,
			main: names[id],
			pill: state,
			tone: state === "已安装" ? "win" : "flat",
			sub: versionText + "v" + target + " · " + count + " 张 · " + (bytes / 1048576).toFixed(2) + " MiB",
			right: results[id] || ""
		};
	});
	const title = (names[game] || "腾讯游戏") + "素材";
	const subtitle = game ? "下方按钮仅管理" + names[game] : "选择游戏单独管理，当前操作范围为全部游戏";
	return {
		model: {
			title,
			subtitle,
			eyebrow: "素材管理 · " + (action || "状态"),
			theme: game || "common",
			icon: "gear",
			sections: [{
				kind: "rows",
				indexed: false,
				rows
			}],
			footer: "/腾游素材 · /腾游检查素材 · /腾游帮助"
		},
		text: [
			title,
			subtitle,
			...rows.map((r) => [
				r.main,
				r.pill,
				r.sub,
				r.right
			].filter(Boolean).join(" · "))
		].join("\n"),
		materialButtons: buttons(game)
	};
}

export { commands, materialCard };