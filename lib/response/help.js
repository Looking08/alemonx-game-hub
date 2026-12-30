import { sendCard } from "../game/send.js";
import { helpText } from "../game/cards-response.js";
import { useMessage } from "alemonjs";

// src/response/help.js
var help_default = async () => {
	const [message] = useMessage();
	await sendCard(message, {
		type: "text",
		text: helpText(),
		buttons: [[["游戏菜单", "/腾游帮助"], ["登录状态", "/登录状态"]]]
	});
};

export { help_default as default };