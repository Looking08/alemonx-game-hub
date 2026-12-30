import path from "node:path";
import { fileURLToPath } from "node:url";

// src/infrastructure/render-dir.mjs
const root = process.env.GAME_HUB_STORE || fileURLToPath(new URL("../../data/game-hub", import.meta.url));
const renderDir = path.resolve(process.env.GAME_HUB_RENDER_DIR || path.join(root, "render"));

export { renderDir };