import { materialSignal } from "../features/materials/store.js";
import { materialCard } from "../features/materials/card.js";
import { argOf } from "../game/args.js";
import { sendCard } from "../game/send.js";
import { useEvent, useMessage, useRoute } from "alemonjs";

// src/response/materials.mjs
var materials_default = async () => {
	const [message] = useMessage();
	const [route] = useRoute();
	const [evt] = useEvent();
	const event = evt?.current || {};
	const signal = materialSignal();
	const card = await materialCard(route.key, argOf(route, event, true), event.IsMaster === true);
	if (!signal.aborted) await sendCard(message, {
		...card,
		lifecycleSignal: signal
	});
};

export { materials_default as default };