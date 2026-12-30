import { materialImage, valSource } from "../../features/materials/store.js";
import { imageMime, writeImage } from "./image.js";
import { renderDir } from "../../infrastructure/render-dir.js";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

// src/game/render/assets.mjs
/**
* 卡片里的图片：URL → 磁盘缓存 → base64 data URL。
*
* 为什么转 base64 内嵌：JSXP 的 page.setContent 页面是 about:blank，
* 加载 file:// 会被 CORS 拦掉；而直接写远程 URL 又要求截图时网络必须通，
* 一旦某张图挂住，setContent 会一直等到超时才返回。
*
* 代价是 HTML 变大，但缓存命中后只是本地读文件 + 编码，几十毫秒。
* 图片本身在卡片里占的像素很少，输出图（JPEG）体积不受影响。
*/
const ASSET_DIR = path.join(renderDir, "assets");
const TIMEOUT = 6e3;
/** 腾讯 CDN 的「暂时无法查看」占位图固定是这个字节数 */
const PLACEHOLDER_BYTES = 5093;
/** 单张失败后记住一段时间，别每条指令都去重试一个挂掉的图 */
const FAIL_TTL = 6e5;
const failed = /* @__PURE__ */ new Map();
const pending = /* @__PURE__ */ new Map();
function encode(bytes) {
	const mime = imageMime(bytes);
	return mime ? `data:${mime};base64,${bytes.toString("base64")}` : "";
}
function readCached(file) {
	try {
		return fs.readFileSync(file);
	} catch {
		return null;
	}
}
async function download(url) {
	const res = await fetch(url, {
		signal: AbortSignal.timeout(TIMEOUT),
		headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15" }
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const buffer = Buffer.from(await res.arrayBuffer());
	if (!imageMime(buffer)) throw new Error("图片格式无效或不完整");
	if (buffer.length === PLACEHOLDER_BYTES) throw new Error("占位图");
	return buffer;
}
/** 单张：命中缓存直接读，否则下载后落盘。失败返回空串（卡片里不显示这张图） */
function localData(url) {
	if (!url || typeof url !== "string") return "";
	if (url.startsWith("data:")) return url;
	const managed = materialImage(url);
	if (managed) return encode(managed);
	if (url.startsWith("local:")) {
		const src = encode(readCached(url.slice(6)));
		if (src || !valSource(url)) return src;
	}
	const hero = /^https:\/\/game\.gtimg\.cn\/images\/yxzj\/img201606\/heroimg\/(\d+)\/\1\.jpg$/.exec(url);
	if (hero) for (const ext of ["png", "jpg"]) {
		const src = encode(readCached(new URL(`./art/heroes/${hero[1]}.${ext}`, import.meta.url)));
		if (src) return src;
	}
	const key = createHash("sha1").update(url).digest("hex").slice(0, 20);
	const file = path.join(ASSET_DIR, key);
	const cached = readCached(file);
	const hit = cached?.length === PLACEHOLDER_BYTES ? "" : encode(cached);
	if (hit) return hit;
	return {
		url,
		file,
		key
	};
}
function remoteData({ url, file, key }) {
	if (pending.has(key)) return pending.get(key);
	const failedAt = failed.get(key);
	if (failedAt && Date.now() - failedAt < FAIL_TTL) return "";
	const task = loadRemote(url, file, key).finally(() => pending.delete(key));
	pending.set(key, task);
	return task;
}
async function imgData(url) {
	const hit = localData(url);
	return typeof hit === "string" ? hit : remoteData(hit);
}
async function loadRemote(url, file, key) {
	const primary = valSource(url) || url;
	for (let attempt = 0; attempt < 2; attempt += 1) try {
		const buffer = await download(attempt && !url.startsWith("local:") ? url : primary);
		try {
			fs.mkdirSync(ASSET_DIR, { recursive: true });
			writeImage(file, buffer);
		} catch {}
		failed.delete(key);
		return encode(buffer);
	} catch {
		if (attempt === 0) await new Promise((r) => setTimeout(r, 250));
	}
	if (failed.size >= 1e3) failed.delete(failed.keys().next().value);
	failed.set(key, Date.now());
	return "";
}
/** 整批共享等待预算。超时后保留已下载的图片，未完成的请求仍可给下一张卡片预热。 */
async function imgList(urls, { concurrency = 4, timeout = 13e3 } = {}) {
	const list = urls || [];
	const out = new Array(list.length).fill("");
	const jobs = /* @__PURE__ */ new Map();
	list.forEach((url, i) => {
		const hit = localData(url);
		if (typeof hit === "string") out[i] = hit;
		else {
			if (!jobs.has(hit.key)) jobs.set(hit.key, {
				hit,
				indices: []
			});
			jobs.get(hit.key).indices.push(i);
		}
	});
	if (!jobs.size) return out;
	const queue = [...jobs.values()];
	let cursor = 0;
	let done = false;
	let timer;
	const worker = async () => {
		while (!done && cursor < queue.length) {
			const { indices, hit } = queue[cursor++];
			const result = await remoteData(hit);
			if (!done) for (const i of indices) out[i] = result;
		}
	};
	try {
		await Promise.race([Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker)), new Promise((resolve) => {
			timer = setTimeout(resolve, timeout);
		})]);
	} finally {
		done = true;
		clearTimeout(timer);
	}
	return out;
}
/** 缓存了多少张、占多大，给自检用 */
function assetStats() {
	try {
		const files = fs.readdirSync(ASSET_DIR);
		const bytes = files.reduce((sum, name) => sum + (fs.statSync(path.join(ASSET_DIR, name)).size || 0), 0);
		return {
			count: files.length,
			mb: (bytes / 1024 / 1024).toFixed(1)
		};
	} catch {
		return {
			count: 0,
			mb: "0.0"
		};
	}
}

export { assetStats, imgData, imgList };