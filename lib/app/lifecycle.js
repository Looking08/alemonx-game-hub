import { closeMaterials, openMaterials } from "../features/materials/store.js";
import { store } from "../infrastructure/engine.js";
import { closeRenderer, openRenderer, warmRenderer } from "../game/render/shot.js";
import { invalidateReplies } from "../features/account/replies.js";
import { loginJobs } from "../features/account/jobs.js";

// src/app/lifecycle.ts
let timer;
let warming;
const lifecycle = {
	async onCreated() {
		(await store()).prepareStore();
		openMaterials();
		openRenderer();
		loginJobs.open();
		clearTimeout(timer);
		timer = setTimeout(() => {
			warming = warmRenderer();
		}, 2e3);
		timer.unref();
	},
	async onDispose() {
		invalidateReplies();
		clearTimeout(timer);
		const stopping = Promise.all([
			closeMaterials(),
			loginJobs.close(),
			warming,
			closeRenderer()
		]);
		warming = void 0;
		await stopping;
	}
};

export { lifecycle };