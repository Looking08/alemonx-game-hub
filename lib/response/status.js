import { sendCard } from "../game/send.js";
import { statusText } from "../game/cards-response.js";
import { getCurrentEvent, useMessage } from "alemonjs";

// src/response/status.js
var status_default = async () => {
	const [message] = useMessage();
	await sendCard(message, {
		type: "text",
		text: statusText(getCurrentEvent()?.Platform),
		buttons: []
	});
};

export { status_default as default };