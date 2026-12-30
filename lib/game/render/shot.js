import { imageMime, writeImage } from "./image.js";
import { renderDir } from "../../infrastructure/render-dir.js";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { Playwright } from "jsxp";

// src/game/render/shot.mjs
const CACHE_DIR = path.join(renderDir, "cache");
const SCALE = 2;
const MAX_CACHE = 300;
const IDLE_MS = 3e5;
const launch = {
	executablePath: [
		process.env.CHROME_BIN,
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
		"/Applications/Chromium.app/Contents/MacOS/Chromium",
		"/usr/bin/google-chrome",
		"/usr/bin/chromium"
	].filter(Boolean).find((bin) => fs.existsSync(bin)),
	timeout: 3e4,
	args: [
		"--disable-dev-shm-usage",
		"--hide-scrollbars",
		"--disable-background-networking"
	]
};
let renderer = new Playwright(launch);
let idleTimer = null;
let closed = false;
async function withBrowser(run, timeout = 4e4, signal) {
	signal?.throwIfAborted();
	const active = renderer;
	let timer, cancel;
	const task = (async () => {
		if (!await active.isStart()) throw new Error("JSXP 启动失败，请检查 CHROME_BIN");
		if (active !== renderer) {
			await active.close();
			return;
		}
		signal?.throwIfAborted();
		return run(active);
	})();
	try {
		const deadline = new Promise((_, reject) => {
			const stop = (reason) => {
				if (active !== renderer) return;
				renderer = new Playwright(launch);
				reject(reason);
				active.close().catch(() => {});
			};
			timer = setTimeout(() => stop(/* @__PURE__ */ new Error("JSXP 渲染超时")), timeout);
			cancel = () => stop(signal.reason);
			signal?.addEventListener("abort", cancel, { once: true });
		});
		return await Promise.race([task, deadline]);
	} finally {
		clearTimeout(timer);
		signal?.removeEventListener("abort", cancel);
	}
}
async function dropBrowser() {
	clearTimeout(idleTimer);
	await renderer.close();
}
function touchIdle() {
	clearTimeout(idleTimer);
	if (closed) return;
	idleTimer = setTimeout(() => {
		const timer = idleTimer;
		enqueue(() => {
			if (timer === idleTimer) return dropBrowser();
		});
	}, IDLE_MS);
	idleTimer.unref?.();
}
let lastTrim = 0;
function trimCache() {
	if (Date.now() - lastTrim < 6e4) return;
	lastTrim = Date.now();
	try {
		const files = fs.readdirSync(CACHE_DIR).filter((name) => name.endsWith(".png") || name.endsWith(".jpg")).map((name) => {
			const file = path.join(CACHE_DIR, name);
			return {
				file,
				mtime: fs.statSync(file).mtimeMs
			};
		}).sort((a, b) => a.mtime - b.mtime);
		const extra = files.length - MAX_CACHE;
		for (let i = 0; i < extra; i += 1) fs.rmSync(files[i].file, { force: true });
	} catch {}
}
let chain = Promise.resolve();
function enqueue(task) {
	const run = chain.then(task, task);
	chain = run.catch(() => {});
	return run;
}
function renderFrame(html, options, timeout, signal) {
	return withBrowser((active) => active.render(html, options), timeout, signal);
}
function renderHtmlToPng(html, { width, height, format = "jpeg", quality = 88, cache = true, signal, timeout = 4e4 } = {}) {
	if (closed) return Promise.reject(/* @__PURE__ */ new Error("渲染器已停止"));
	return enqueue(async () => {
		signal?.throwIfAborted();
		let file;
		if (cache) {
			const key = createHash("sha256").update(`jsxp:${width}x${height}@${SCALE}:${format}:${quality}:${html}`).digest("hex");
			file = path.join(CACHE_DIR, key + (format === "png" ? ".png" : ".jpg"));
			try {
				const hit = fs.readFileSync(file);
				if (imageMime(hit) === "image/" + format) return hit;
			} catch {}
		}
		try {
			const image = await renderFrame(html, {
				selector: "body",
				screenshot: format === "png" ? { type: "png" } : {
					type: "jpeg",
					quality
				},
				playwright: {
					context: {
						viewport: {
							width,
							height
						},
						deviceScaleFactor: SCALE
					},
					waitForFonts: true,
					retryOnBrowserError: false
				}
			}, timeout, signal);
			signal?.throwIfAborted();
			if (!image?.length) throw new Error("JSXP 渲染出空图");
			if (file) try {
				fs.mkdirSync(CACHE_DIR, { recursive: true });
				writeImage(file, image);
				trimCache();
			} catch (error) {
				console.warn("[render] 缓存写入失败", error.code);
			}
			return image;
		} finally {
			touchIdle();
		}
	});
}
/** 进程退出前收尾，避免留下孤儿 Chrome */
function openRenderer() {
	closed = false;
}
function closeRenderer() {
	closed = true;
	clearTimeout(idleTimer);
	return enqueue(dropBrowser);
}
/**
* 后台把浏览器先拉起来。启动时调一次，用户第一条指令就不用等那 8~19 秒的冷启动。
* 失败无所谓，真渲染时会再试。
*/
function warmRenderer() {
	if (closed) return Promise.resolve(null);
	return enqueue(() => withBrowser((active) => active.browser)).then((browser) => {
		touchIdle();
		return browser;
	}).catch(() => null);
}

export { closeRenderer, openRenderer, renderHtmlToPng, warmRenderer, writeImage };