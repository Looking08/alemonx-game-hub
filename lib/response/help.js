import { sendCard } from "../game/send.js";
import { helpModel, helpText } from "../game/cards-response.js";
import { useMessage } from "alemonjs";

// src/response/help.js
var help_default = async () => {
	const [message] = useMessage();
	await sendCard(message, {
		model: helpModel(),
		text: helpText()
	});
};

export { help_default as default };