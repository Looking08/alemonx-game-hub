import { DISPLAY_NAME } from "./brand.js";

// src/game/cards-response.mjs
function helpText() {
	return `${DISPLAY_NAME} · 指令导航\n/王者帮助　/和平帮助　/瓦帮助\n/腾游素材（主人管理）\n/ping 检测在线　/状态 运行信息　/hello 问候`;
}
function pingText() {
	return `pong，已运行 ${Math.floor(process.uptime())} 秒`;
}
function helloText(name) {
	return `你好，${name}！`;
}
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;
function statusText(platform = "onebot") {
	const mem = process.memoryUsage();
	return [
		`${DISPLAY_NAME}运行状态`,
		`进程：node ${process.version}`,
		`已运行：${Math.floor(process.uptime())} 秒`,
		`内存：${mb(mem.rss)} · 堆内存 ${mb(mem.heapUsed)}`,
		`平台：${platform} · 端口 ${process.env.serverPort || 17119}`,
		`PID：${process.pid}`
	].join("\n");
}

export { helloText, helpText, pingText, statusText };