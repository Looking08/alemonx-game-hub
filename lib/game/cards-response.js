import { DISPLAY_NAME, HELP_COMMAND } from "./brand.js";

// src/game/cards-response.mjs
/**
* 四个通用指令的卡片模型。
*
* 单独抽出来是为了「预热脚本」和「运行时」用同一份 model —— 缓存的 key 是渲染后的
* HTML 哈希，两边只要有一处措辞不一样就命中不了。
*/
function helpModel() {
	return {
		eyebrow: `${DISPLAY_NAME} · 指令`,
		title: "指令总览",
		subtitle: "推荐用 / 开头，兼容 #、! 和无前缀指令",
		accent: "#5b7cfa",
		icon: "gamepad",
		sections: [
			{
				title: "游戏",
				kind: "rows",
				indexed: false,
				rows: [
					{
						main: HELP_COMMAND,
						sub: "支持的三个游戏（图片菜单）",
						right: ""
					},
					{
						main: "/王者帮助 · /和平帮助 · /瓦帮助",
						sub: "单个游戏的完整指令",
						right: ""
					},
					{
						main: "/营地登录 · /和平登录 · /瓦登录",
						sub: "微信扫码，结果发回原会话",
						right: ""
					}
				]
			},
			{
				title: "机器人",
				kind: "rows",
				indexed: false,
				rows: [
					{
						main: "/ping",
						sub: "测试是否在线",
						right: ""
					},
					{
						main: "/hello",
						sub: "打个招呼",
						right: ""
					},
					{
						main: "/状态",
						sub: "进程与内存",
						right: ""
					}
				]
			},
			{
				title: "账号",
				kind: "rows",
				indexed: false,
				rows: [{
					main: "/登录状态",
					sub: "三个游戏登了哪些",
					right: ""
				}, {
					main: "/解绑 王者",
					sub: "删掉自己名下的凭证",
					right: ""
				}]
			}
		],
		footer: HELP_COMMAND
	};
}
function helpText() {
	return `发「${HELP_COMMAND}」查看${DISPLAY_NAME}指令，发「/状态」看运行情况。`;
}
function uptimeText() {
	return `已稳定运行 ${Math.floor(process.uptime())} 秒`;
}
function pingModel(platform = "onebot") {
	return {
		eyebrow: `${DISPLAY_NAME} · PING`,
		title: "pong",
		subtitle: uptimeText(),
		accent: "#5b7cfa",
		icon: "pulse",
		stats: [
			{
				label: "进程",
				value: `node ${process.version.replace(/^v/, "")}`
			},
			{
				label: "PID",
				value: String(process.pid)
			},
			{
				label: "平台",
				value: platform
			}
		],
		footer: HELP_COMMAND
	};
}
function pingText() {
	return `pong，已运行 ${Math.floor(process.uptime())} 秒`;
}
function helloModel(name) {
	return {
		eyebrow: DISPLAY_NAME,
		title: `hello, ${name}`,
		subtitle: `发「${HELP_COMMAND}」查看游戏指令`,
		accent: "#5b7cfa",
		icon: "chat",
		footer: HELP_COMMAND
	};
}
function helloText(name) {
	return `hello, ${name}\n发「${HELP_COMMAND}」查看${DISPLAY_NAME}指令。`;
}
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;
function statusModel(platform = "onebot") {
	const mem = process.memoryUsage();
	return {
		eyebrow: `${DISPLAY_NAME} · 运行状态`,
		title: "运行正常",
		subtitle: uptimeText(),
		accent: "#5b7cfa",
		icon: "chart",
		stats: [
			{
				label: "Node",
				value: process.version.replace(/^v/, "")
			},
			{
				label: "内存 RSS",
				value: mb(mem.rss)
			},
			{
				label: "堆内存",
				value: mb(mem.heapUsed)
			},
			{
				label: "PID",
				value: String(process.pid)
			},
			{
				label: "平台",
				value: platform
			},
			{
				label: "端口",
				value: String(process.env.serverPort || "17119")
			}
		],
		footer: HELP_COMMAND
	};
}
function statusText() {
	const mem = process.memoryUsage();
	return [
		`${DISPLAY_NAME}运行状态`,
		`进程：node ${process.version}`,
		`已运行：${Math.floor(process.uptime())} 秒`,
		`内存：${mb(mem.rss)}`,
		`PID：${process.pid}`
	].join("\n");
}

export { helloModel, helloText, helpModel, helpText, pingModel, pingText, statusModel, statusText };