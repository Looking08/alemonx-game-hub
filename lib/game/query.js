import { HELP_KEY } from "./brand.js";
import { argOf } from "./args.js";
import { userKeyOf } from "./hub.js";
import { errorCard } from "../presentation/cards.js";
import "./cards.js";
import { DETAIL_NAME, DETAIL_WORD, parseDetailKey } from "../features/detail/parse.js";
import { sendCard } from "./send.js";
import { handlers, resolveHandler } from "./commands.js";
import { useEvent, useMessage, useRoute } from "alemonjs";

// src/game/query.mjs
var query_default = async () => {
	const [message] = useMessage();
	const [route] = useRoute();
	const [evt] = useEvent();
	const event = evt?.current || {};
	const key = String(route?.key || "").trim();
	const arg = argOf(route, event, [
		"对局详情",
		"对局详细",
		"对局"
	].includes(key));
	const userKey = userKeyOf(event);
	if (!userKey) {
		await sendCard(message, { text: "无法确认消息发送者，请重新发送指令。" });
		return;
	}
	const handler = resolveHandler(key, arg);
	if (!handler) {
		await sendCard(message, errorCard("未识别的指令", key || "(空)", [
			HELP_KEY,
			"瓦详细1",
			"王者详细1",
			"和平详细1"
		]));
		return;
	}
	try {
		const result = await handler(arg, userKey);
		await sendCard(message, {
			...result,
			key,
			arg
		});
	} catch (error) {
		const raw = error?.message || String(error);
		if (raw.includes("尚未登录") || raw.includes("请先扫码") || raw.includes("请先登录")) {
			await sendCard(message, {
				...errorCard("尚未登录", raw, [
					"营地登录",
					"和平登录",
					"瓦登录",
					"瓦登录 QQ"
				]),
				key,
				arg,
				loginRequired: true
			});
			return;
		}
		if (/没有可(查看|查)|最近没有对局|暂无可展示/.test(raw)) {
			await sendCard(message, {
				...errorCard("暂无对局", raw, [
					"王者详细1",
					"和平详细1",
					"瓦详细1"
				]),
				key,
				arg,
				failed: true
			});
			return;
		}
		await sendCard(message, {
			...errorCard("查询失败", raw),
			key,
			arg,
			failed: true
		});
	}
};

export { DETAIL_NAME, DETAIL_WORD, query_default as default, handlers, parseDetailKey, resolveHandler };