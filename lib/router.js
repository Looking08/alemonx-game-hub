import { commands } from "./features/materials/card.js";
import { DETAIL_WORD } from "./features/detail/parse.js";
import { LOGIN_ALIAS } from "./game/hub.js";
import { COMMAND_PREFIXES } from "./game/args.js";
import { handlers } from "./game/commands.js";
import { Router } from "alemonjs";

// src/router.ts
const router = Router.create({ events: ["message.create", "private.message.create"] });
const appGroup = router.group({ routeText: {
	prefixes: [...COMMAND_PREFIXES],
	stripPrefix: true,
	allowBare: false
} });
appGroup.use("help", () => import("./response/help.js"));
appGroup.use("ping", () => import("./response/ping.js"));
appGroup.use("hello", () => import("./response/hello.js"));
appGroup.use("状态", () => import("./response/status.js"));
for (const name of commands) appGroup.use(name, () => import("./response/materials.js"));
for (const name of Object.keys(LOGIN_ALIAS)) appGroup.use(name, () => import("./game/login.js"));
for (const name of Object.keys(handlers)) appGroup.use(name, () => import("./game/query.js"));
const DETAIL_PREFIXES = Object.keys(DETAIL_WORD);
const DETAIL_WORDS = ["详细", "详情"];
const DETAIL_INDEXES = ["", ...Array.from({ length: 12 }, (_, i) => String(i + 1))];
for (const prefix of DETAIL_PREFIXES) for (const word of DETAIL_WORDS) for (const index of DETAIL_INDEXES) appGroup.use(`${prefix}${word}${index}`, () => import("./game/query.js"));
var router_default = router.define;

export { router_default as default };