import { sendCard } from "../game/send.js";
import { pingModel, pingText } from "../game/cards-response.js";
import { getCurrentEvent, useMessage } from "alemonjs";

// src/response/ping.js
var ping_default = async () => {
	const [message] = useMessage();
	await sendCard(message, {
		model: pingModel(getCurrentEvent()?.Platform),
		text: pingText()
	});
};

export { ping_default as default };