// src/game/text.mjs
/** 把结构化结果拼成适合聊天里看的纯文本（QQ 不保证等宽，所以不用表格对齐） */
function line(...parts) {
	return parts.filter((x) => x !== void 0 && x !== null && x !== "").join(" · ");
}
function list(items, mapper, limit = 10) {
	return items.slice(0, limit).map((item, i) => `${i + 1}. ${mapper(item)}`).join("\n");
}
function title(text, sub) {
	return sub ? `【${text}】${sub}` : `【${text}】`;
}
/** 统一的结果发送：有图就带图，没图就纯文本 */
function blocks(text, image) {
	return {
		text,
		image
	};
}

export { blocks, line, list, title };