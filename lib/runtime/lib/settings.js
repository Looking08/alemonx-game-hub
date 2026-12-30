import path from "node:path";
import { fileURLToPath } from "node:url";

// runtime/lib/settings.mjs
const APP_NAME = "alemonjs-wegame";
const LEGACY_NAME = "game-hub";
const LEGACY_ENV_PREFIX = "GAME_HUB_";
function setting(key, env = process.env) {
	return env["ALEMONJS_WEGAME_" + key] || env["GAME_HUB_" + key];
}
function storagePaths(dataUrl, env = process.env) {
	const root = fileURLToPath(dataUrl);
	const defaultDir = path.join(root, APP_NAME);
	const storeDir = path.resolve(setting("STORE", env) || defaultDir);
	return {
		storeDir,
		renderDir: path.resolve(setting("RENDER_DIR", env) || path.join(storeDir, "render")),
		legacyDir: storeDir === defaultDir ? path.join(root, LEGACY_NAME) : null
	};
}

export { APP_NAME, LEGACY_ENV_PREFIX, LEGACY_NAME, setting, storagePaths };