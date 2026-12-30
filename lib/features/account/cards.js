import { store } from "../../infrastructure/engine.js";
import { invalidateReplies } from "./replies.js";
import { accountStatus } from "./status.js";
import { GAME_NAMES } from "../../game/hub.js";
import { commandText } from "../../game/args.js";
import { GAMES, gameById } from "../../game/menu/data.js";
import { gameIdOf } from "../../game/menu.js";
import { iconSvg } from "../../game/render/icons.js";
import { ACCENT, ICON } from "../../presentation/format.js";

// src/features/account/cards.mjs
async function statusCard(userKey) {
	const { logged, games } = await accountStatus(userKey, true);
	const rows = games.map(({ game, name, logged, nickname, channel, savedAt }) => {
		if (!logged) return {
			game,
			main: name,
			sub: "未登录",
			right: "<span class=\"ico lose\">" + iconSvg("prohibit") + "</span>"
		};
		return {
			game,
			main: name,
			sub: [
				nickname || "已登录",
				`${channel === "qq" ? "QQ" : "微信"}通道`,
				savedAt && `${savedAt} 登录`
			].filter(Boolean).join(" · "),
			right: "<span class=\"ico win\">" + iconSvg("check") + "</span>"
		};
	});
	return {
		model: {
			eyebrow: "账号 · 登录状态",
			title: `${logged} / 3 已登录`,
			subtitle: "凭证按你的 QQ 单独保存，群里其他人看不到",
			accent: ACCENT.common,
			theme: "common",
			icon: ICON.common,
			sections: [{
				kind: "rows",
				indexed: false,
				rows
			}],
			footer: "/营地登录 · /和平登录 · /瓦登录"
		},
		text: `【/登录状态】${logged} / 3 已登录`
	};
}
async function unbindCard(userKey, keyword) {
	const [storeModule, { loginJobs }] = await Promise.all([store(), import("./jobs.js")]);
	const game = gameIdOf(keyword);
	if (!game) {
		const accounts = storeModule.listAccounts(userKey);
		const mine = [
			"王者",
			"和平",
			"瓦"
		].filter((name) => accounts[gameIdOf(name)]);
		return {
			type: "text",
			text: !mine.length ? "当前没有已登录的游戏。" : keyword ? "请一次选择一个游戏，确认后再发送解绑指令。" : "请选择要解绑的游戏，确认发送后将删除对应凭证。",
			buttons: mine.length ? [mine.map((name) => [
				name,
				"/解绑 " + name,
				false
			])] : [[["登录状态", "/登录状态"], ["游戏菜单", "/腾游帮助"]]]
		};
	}
	loginJobs.cancel(userKey, game);
	const session = storeModule.getSession(userKey);
	if (session?.game === game && session.jobId) storeModule.clearSession(userKey);
	storeModule.dropAccount(game, userKey);
	invalidateReplies(userKey, game);
	return unboundCard(game);
}
function unboundCard(game) {
	return {
		type: "text",
		text: `已解绑${GAME_NAMES[game]}账号。`,
		buttons: [[["重新登录", commandText(gameById(game).login[0])], ["登录状态", "/登录状态"]]]
	};
}
const WATCH_SECONDS = 100;
function channelInfo(game, options) {
	const meta = gameById(game) || GAMES[0];
	const channel = options.channel === "qq" ? "qq" : "wx";
	const current = meta.channels.find((c) => c.key === channel);
	const other = meta.channels.find((c) => c.key !== channel);
	return {
		meta,
		label: current.label,
		retry: commandText(current.cmd),
		switchButton: ["切换" + other.label, commandText(other.cmd)]
	};
}
async function loginQrCard(game, qrDataUrl, appName, options = {}) {
	const { meta, label, retry, switchButton } = channelInfo(game, options);
	return {
		type: "image-text",
		loginState: "qr",
		game,
		retry,
		model: {
			eyebrow: label + " 扫码登录",
			title: appName || meta.name,
			theme: game,
			icon: meta.icon,
			png: true,
			sections: [{
				kind: "image",
				image: {
					src: qrDataUrl,
					width: 320,
					height: 320
				}
			}]
		},
		text: `请用${label === "QQ" ? "手机 QQ" : label}扫一扫，并在手机上确认登录。\n请在 ${100} 秒内完成，请勿转发二维码。`,
		fallbackText: "二维码发送失败，请重新获取。",
		buttons: [[switchButton, ["登录状态", "/登录状态"]]]
	};
}
function loginResultCard(game, state, detail, options = {}) {
	const { meta, retry, switchButton } = channelInfo(game, options);
	const messages = {
		success: [
			meta.name + "登录成功。",
			detail && "当前账号：" + detail,
			options.warning?.replace(/^登录成功，?/, "")
		].filter(Boolean).join("\n"),
		scanned: "已扫码，请在手机上确认登录。",
		expired: "二维码已过期，请重新获取。",
		canceled: "已取消登录。",
		timeout: "等待扫码超时，请重新获取二维码。",
		error: /timeout|超时/i.test(detail) ? "登录请求超时，请重新获取二维码。" : "登录失败，请稍后重新扫码。"
	};
	const result = {
		type: "text",
		game,
		loginState: state,
		text: messages[state] || messages.error
	};
	if (state === "scanned") return {
		...result,
		buttons: []
	};
	if (state === "success") return result;
	return {
		...result,
		buttons: [[["重新获取", retry], switchButton]]
	};
}

export { WATCH_SECONDS, loginQrCard, loginResultCard, statusCard, unbindCard, unboundCard };