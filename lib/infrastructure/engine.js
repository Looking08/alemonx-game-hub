// src/infrastructure/engine.mjs
const runtime = new URL("../../runtime/", import.meta.url);
const load = (path) => import(new URL(path, runtime).href);
const games = {
	kog: () => load("games/kog.mjs"),
	pubg: () => load("games/pubg.mjs"),
	val: () => load("games/val.mjs")
};
const store = () => load("lib/store.mjs");

export { games, store };