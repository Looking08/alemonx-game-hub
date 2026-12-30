import { sendCard } from "../game/send.js";
import { helloModel, helloText } from "../game/cards-response.js";
import { useEvent, useMessage } from "alemonjs";

// src/response/hello.js
var hello_default = async () => {
	const [event] = useEvent({ selects: ["message.create"] });
	const [message] = useMessage();
	const current = event?.current ?? {};
	const name = current.UserName || current.UserId || "你";
	await sendCard(message, {
		model: helloModel(name),
		text: helloText(name)
	});
};

export { hello_default as default };