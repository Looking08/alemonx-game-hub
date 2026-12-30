// src/features/account/jobs.ts
var LoginJobs = class {
	jobs = /* @__PURE__ */ new Map();
	closed = false;
	open() {
		this.closed = false;
	}
	cancel(user, game) {
		const job = this.jobs.get(user);
		if (job?.game === game) job.controller.abort();
	}
	async start(user, prepare, game = "") {
		if (this.closed) return;
		const previous = this.jobs.get(user);
		previous?.controller.abort();
		const controller = new AbortController();
		const { signal } = controller;
		const ready = Promise.resolve(previous?.done).then(() => {
			if (!signal.aborted) return prepare(signal);
		});
		const done = ready.then(async (watch) => {
			if (watch && !signal.aborted) await watch();
		}, () => {}).catch((error) => {
			if (!signal.aborted) console.error("[game-login] 轮询异常", error);
		}).finally(() => {
			if (this.jobs.get(user)?.controller === controller) this.jobs.delete(user);
		});
		this.jobs.set(user, {
			game,
			controller,
			done
		});
		await ready;
	}
	async close() {
		this.closed = true;
		const pending = [...this.jobs.values()];
		for (const job of pending) job.controller.abort();
		await Promise.all(pending.map((job) => job.done));
	}
};
const loginJobs = new LoginJobs();

export { LoginJobs, loginJobs };