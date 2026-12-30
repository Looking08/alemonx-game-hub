import { parseDetailArgs, parseDetailKey } from "../detail/parse.js";
import { gameIdOf } from "../../game/menu.js";
import { GAMES } from "../../game/menu/data.js";

// src/features/account/replies.mjs
const pending = /* @__PURE__ */ new Set();
const privateCommands = new Map(GAMES.flatMap((game) => game.privateQueries.map((q) => [q.cmd, game.id])));
privateCommands.set("瓦地图", "val");
privateCommands.set("王者对局详情", "kog");
privateCommands.set("和平战绩详情", "pubg");
privateCommands.set("瓦对局详情", "val");
function beginReply(user, key, arg) {
	const reply = {
		user,
		game: key === "登录状态" || key === "解绑" && !gameIdOf(arg) ? "*" : [
			"对局详情",
			"对局详细",
			"对局"
		].includes(key) ? parseDetailArgs(arg).game : privateCommands.get(key) || parseDetailKey(key)?.game,
		controller: new AbortController()
	};
	pending.add(reply);
	return {
		signal: reply.controller.signal,
		finish: () => pending.delete(reply)
	};
}
function invalidateReplies(user, game) {
	for (const reply of pending) {
		if (user !== void 0 && (reply.user !== user || reply.game !== "*" && reply.game !== game)) continue;
		pending.delete(reply);
		reply.controller.abort();
	}
}

export { beginReply, invalidateReplies };