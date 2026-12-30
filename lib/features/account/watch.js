import { invalidateReplies } from "./replies.js";
import { WATCH_SECONDS, loginResultCard } from "./cards.js";
import { setTimeout } from "node:timers/promises";

// src/features/account/watch.ts
const WATCH_MS = 100 * 1e3;
const INTERVAL_MS = 1200;
/**
* 后台轮询引擎的 pollLogin，结果通过主动消息推回原会话。
* session 里必须带 userKey —— pollLogin 靠它决定凭证存给谁。
*/
async function watchLogin({ engine, store, game, session, target, signal, pushCard }) {
	const { userKey, channel } = session;
	const deadline = Date.now() + WATCH_MS;
	let announced = false;
	const current = () => !signal.aborted && store.getSession(userKey)?.jobId === session.jobId;
	const guarded = {
		...session,
		get userKey() {
			if (!current()) throw new Error("扫码会话已失效");
			return userKey;
		}
	};
	try {
		while (Date.now() < deadline) {
			if (!current()) return;
			const result = await engine.pollLogin(guarded).catch((error) => ({
				state: "error",
				message: error?.message || String(error)
			}));
			if (!current()) return;
			if (result.state === "success") {
				invalidateReplies(userKey, game);
				store.clearSession(userKey);
				const who = result.account?.nickname || result.account?.userId || "";
				await pushCard(target, loginResultCard(game, "success", who, {
					channel,
					warning: result.warning
				}), signal);
				return;
			}
			if (result.state === "expired" || result.state === "canceled" || result.state === "error") {
				store.clearSession(userKey);
				await pushCard(target, loginResultCard(game, result.state, result.message, { channel }), signal);
				return;
			}
			if (result.scanned && !announced) {
				announced = true;
				try {
					await pushCard(target, loginResultCard(game, "scanned", "", { channel }), signal);
				} catch (error) {
					if (!signal.aborted) console.warn("[game-login] 扫码提示发送失败，继续等待确认", error);
				}
			}
			if (!current()) return;
			try {
				await setTimeout(INTERVAL_MS, void 0, { signal });
			} catch (error) {
				if (!signal.aborted) throw error;
				return;
			}
		}
		if (!current()) return;
		store.clearSession(userKey);
		await pushCard(target, loginResultCard(game, "timeout", "", { channel }), signal);
	} finally {
		if (store.getSession(userKey)?.jobId === session.jobId) store.clearSession(userKey);
	}
}

export { watchLogin };