import { lifecycle } from "./app/lifecycle.js";
import gameHubExpose from "./expose/index.js";
import router_default from "./router.js";
import { defineChildren } from "alemonjs";

// src/index.ts
var src_default = defineChildren({
	register() {
		return {
			response: router_default,
			expose: gameHubExpose
		};
	},
	...lifecycle
});

export { src_default as default };