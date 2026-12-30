import { sendCard } from "../game/send.js";
import { pingText } from "../game/cards-response.js";
import { useMessage } from "alemonjs";

// src/response/ping.js
var ping_default = async () => {
	const [message] = useMessage();
	await sendCard(message, {
		type: "text",
		text: pingText(),
		buttons: []
	});
};

export { ping_default as default };