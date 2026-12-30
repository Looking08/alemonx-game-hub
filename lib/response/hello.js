import { sendCard } from "../game/send.js";
import { helloText } from "../game/cards-response.js";
import { useEvent, useMessage } from "alemonjs";

// src/response/hello.js
var hello_default = async () => {
	const [event] = useEvent();
	const [message] = useMessage();
	const current = event?.current ?? {};
	const name = current.UserName || current.UserId || "你";
	await sendCard(message, {
		type: "text",
		text: helloText(name),
		buttons: []
	});
};

export { hello_default as default };