import { store } from "../../infrastructure/engine.js";
import { GAME_NAMES } from "../../game/hub.js";

// src/features/account/status.mjs
async function accountStatus(userKey, includeUserId = false) {
	const accounts = (await store()).listAccounts(userKey);
	const games = [
		"kog",
		"pubg",
		"val"
	].map((id) => {
		const account = accounts[id] || null;
		const raw = String(account?.channel || account?.loginPlatform || "").toLowerCase();
		const channel = raw === "qq" || raw === "qqconnect" ? "qq" : raw ? "wx" : "";
		return {
			game: id,
			name: GAME_NAMES[id],
			logged: Boolean(account),
			nickname: account ? String(account.nickname || account.userName || account.roleName || includeUserId && account.userId || "") : "",
			channel: account ? channel : "",
			savedAt: account && account.savedAt ? String(account.savedAt).slice(0, 10) : ""
		};
	});
	return {
		logged: games.filter((g) => g.logged).length,
		games
	};
}

export { accountStatus };