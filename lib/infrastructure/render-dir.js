import { storagePaths } from "../runtime/lib/settings.js";

// src/infrastructure/render-dir.mjs
const { renderDir } = storagePaths(new URL("../../data/", import.meta.url));

export { renderDir };