import { sendCard } from "../game/send.js";
import { statusModel, statusText } from "../game/cards-response.js";
import { getCurrentEvent, useMessage } from "alemonjs";

// src/response/status.js
var status_default = async () => {
	const [message] = useMessage();
	await sendCard(message, {
		model: statusModel(getCurrentEvent()?.Platform),
		text: statusText()
	});
};

export { status_default as default };