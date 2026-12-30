import { imageMime } from "./render/image.js";
import { games, store } from "../infrastructure/engine.js";
import { loginJobs } from "../features/account/jobs.js";
import { watchLogin } from "../features/account/watch.js";
import { gameById } from "./menu/data.js";
import { argOf } from "./args.js";
import { loginQrCard } from "../features/account/cards.js";
import { errorCard } from "../presentation/cards.js";
import { CHANNEL_NAMES, DEFAULT_CHANNEL, GAME_NAMES, LOGIN_CHANNELS, channelOfArg, loginCommandOf, targetOf, userKeyOf } from "./hub.js";
import "./cards.js";
import { pushCard, sendCard } from "./send.js";
import { createBackgroundRunner, useEvent, useMessage, useRoute } from "alemonjs";
import { randomUUID } from "node:crypto";

// src/game/login.mjs
/**
* 聊天内扫码登录：二维码与操作说明同发，结果以文本返回原会话。
*
* 一个指令模块服务多个指令名，靠 useRoute().key 反查游戏；
* 渠道（微信 / QQ）既可以用「/瓦登录 QQ」这种参数指定，也有
* 「/瓦QQ登录」这种把渠道写进指令名的别名，两条路都走同一个函数。
*
* 轮询在后台跑，结果用主动消息推回原会话，指令本身不会被 100 秒的等待卡住。
*/
var login_default = async () => {
	const [message] = useMessage();
	const [route] = useRoute();
	const [evt] = useEvent();
	const event = evt?.current || {};
	const userKey = userKeyOf(event);
	if (!userKey) {
		await sendCard(message, { text: "无法确认消息发送者，请重新发送指令。" });
		return;
	}
	const target = {
		...targetOf(event),
		Platform: event.Platform,
		BotId: event.BotId ?? event.Target?.BotId
	};
	if (!target.targetId) {
		await sendCard(message, { text: "无法确认扫码结果的发送位置，请重新发送指令。" });
		return;
	}
	const command = loginCommandOf(route?.key);
	const game = command?.game || "";
	if (!game) {
		await sendCard(message, errorCard("未识别的登录指令", "可用：/营地登录、/和平登录、/瓦登录", [
			"营地登录 QQ",
			"和平登录 QQ",
			"瓦登录 QQ"
		]));
		return;
	}
	const arg = argOf(route, event, true);
	const argChannel = channelOfArg(arg);
	if (arg && (!argChannel || command.channel && command.channel !== argChannel)) {
		await sendCard(message, {
			type: "text",
			text: "请选择微信或 QQ 登录。",
			game,
			loginRequired: true
		});
		return;
	}
	const channel = command?.channel || argChannel || "wx";
	if (!(LOGIN_CHANNELS[game] || []).includes(channel)) {
		await sendCard(message, errorCard(`${GAME_NAMES[game]}不支持${CHANNEL_NAMES[channel] || channel}登录`, `这个游戏目前只开了${(LOGIN_CHANNELS[game] || ["wx"]).map((c) => CHANNEL_NAMES[c]).join(" / ")}扫码`, [gameById(game).login[0]]));
		return;
	}
	return loginJobs.start(userKey, async (signal) => {
		const module = await games[game]();
		const storeModule = await store();
		if (signal.aborted) return;
		storeModule.clearSession(userKey);
		let started;
		try {
			started = await module.startLogin({ channel });
		} catch {
			if (signal.aborted) return;
			await sendCard(message, {
				...errorCard(`申请${GAME_NAMES[game]}${CHANNEL_NAMES[channel]}二维码失败`, "请稍后重试。"),
				game,
				loginRequired: true
			}, signal);
			return;
		}
		if (signal.aborted) return;
		const { session, qr, appName } = started || {};
		const encoded = /^data:image\/[^,]+;base64,(.+)$/s.exec(qr || "");
		const valid = encoded ? imageMime(Buffer.from(encoded[1], "base64")) : /^data:image\/svg\+xml,.+/.test(qr || "");
		if (!session || !valid) {
			await sendCard(message, {
				type: "text",
				text: "未能获取有效二维码，请重新登录。",
				game,
				loginRequired: true
			}, signal);
			return;
		}
		const active = {
			...session,
			appName,
			userKey,
			channel,
			jobId: randomUUID()
		};
		storeModule.saveSession(active);
		const clean = () => {
			if (storeModule.getSession(userKey)?.jobId === active.jobId) storeModule.clearSession(userKey);
		};
		signal.addEventListener("abort", clean, { once: true });
		try {
			if (!await sendCard(message, await loginQrCard(game, qr, appName, { channel }), signal) || signal.aborted) {
				clean();
				return;
			}
			return createBackgroundRunner(() => watchLogin({
				engine: module,
				store: storeModule,
				game,
				session: active,
				target,
				signal,
				pushCard
			}));
		} catch (error) {
			clean();
			throw error;
		}
	}, game);
};

export { login_default as default };