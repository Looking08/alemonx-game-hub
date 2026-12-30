import { HELP_COMMAND } from "./brand.js";
import { cardHtml } from "./render/card.js";
import { renderHtmlToPng } from "./render/shot.js";
import { addActions, cardActions } from "./buttons.js";
import { Format, MessageDirect, ResultCode, getCurrentEvent, useMedia } from "alemonjs";

// src/game/send.mjs
const retryPlain = /* @__PURE__ */ new Set([
	"MESSAGE_COMBINATION_UNSUPPORTED",
	"MEDIA_QUOTA_EXCEEDED",
	"MEDIA_USAGE_UNSUPPORTED",
	"MEDIA_TOO_LARGE"
]);
function rejected(result) {
	return result?.media?.stage === "prepare" || result?.media?.rejectedBeforeDelivery === true || result?.message === "媒体上传失败";
}
async function prepareQQ(buffer, context, qr, signal) {
	const [media] = useMedia(context);
	const caps = (await media.capabilities().catch(() => null))?.data;
	if (signal?.aborted) return {};
	const rules = caps?.combinations;
	const restricted = rules?.image?.buttonGroup === false || rules?.buttonGroup?.asText;
	const md = caps?.usages?.markdown;
	const canEmbed = !qr && !rules?.buttonGroup?.asText && rules?.markdown?.buttonGroup && md?.available && md.compatibleWith?.includes("message");
	const upload = async (usage) => {
		const result = await media.upload({
			type: "image",
			usage,
			data: buffer.toString("base64")
		}).catch(() => null);
		return result?.code === ResultCode.Ok ? result.data : void 0;
	};
	if (restricted && canEmbed) {
		const source = signal ? await upload("markdown") : media.create({ data: buffer.toString("base64") });
		if (signal?.aborted) return {};
		if (source) {
			const [picture] = Format.create().addImage(buffer).value;
			const markdown = Format.createMarkdown().addImage(source, picture.options);
			return {
				image: buffer,
				markdown: Format.create().addMarkdown(markdown)
			};
		}
	}
	return {
		image: qr || signal ? await upload("message") : buffer,
		plain: !!restricted
	};
}
async function deliver(send, payload, signal, context) {
	const card = await payload || {};
	const uploadSignal = signal;
	signal ??= card.lifecycleSignal;
	if (signal?.aborted) return false;
	const { model, text } = card;
	const rows = cardActions(card);
	const platform = context?.Platform;
	let image = card.image;
	let plain = platform === "onebot";
	let markdown;
	const qr = card.loginState === "qr";
	try {
		if (model) {
			const { html, width, height } = cardHtml(model);
			image = await renderHtmlToPng(html, {
				width,
				height,
				format: model.png ? "png" : "jpeg",
				cache: !qr,
				signal
			});
		}
		if (signal?.aborted) return false;
		if (!Buffer.isBuffer(image) || !image.length) image = void 0;
		if (image && platform === "qq-bot") {
			const prepared = await prepareQQ(image, context, qr, uploadSignal);
			if (signal?.aborted) return false;
			image = prepared.image;
			plain = prepared.plain;
			markdown = prepared.markdown;
		}
	} catch (error) {
		image = void 0;
		if (!signal?.aborted) console.warn("[card] 图片准备失败", error?.name);
	}
	async function submit(format, asText, strategy) {
		if (signal?.aborted) return;
		const receipts = await send(addActions(format, rows, asText), strategy);
		return receipts?.length === 1 ? receipts[0] : void 0;
	}
	try {
		if (image) {
			let result = markdown ? await submit(markdown, false, "strict") : await submit(Format.create().addImage(image), plain, platform === "qq-bot" ? "strict" : void 0);
			if (!rejected(result) || result.code === ResultCode.Ok) return result?.code === ResultCode.Ok;
			if (!plain && retryPlain.has(result.media?.reason)) {
				result = await submit(Format.create().addImage(image), true);
				if (!rejected(result) || result.code === ResultCode.Ok) return result?.code === ResultCode.Ok;
			}
		}
		const fallback = qr ? `二维码发送失败，请重新发送「${card.retry || "/腾游帮助"}」。` : text || model?.title || "（空结果）";
		const result = await submit(Format.create().addText(fallback), plain || qr);
		if (!plain && !qr && result?.code !== ResultCode.Ok && rejected(result)) await submit(Format.create().addText(fallback), true);
	} catch (error) {
		console.warn("[card] 发送失败，未重复发送", error?.name);
	}
	return false;
}
function sendCard(message, payload, signal) {
	const event = getCurrentEvent();
	return deliver((format, strategy) => message.send({
		format,
		strategy,
		replyId: event?.MessageId
	}), payload, signal, event);
}
async function pushCard(target, payload, signal) {
	if (!target?.targetId || signal?.aborted) return;
	const direct = MessageDirect.create();
	const { scope, targetId, BotId, Platform } = target;
	await deliver((format) => {
		if (Platform === "qq-bot") return direct.sendToTarget({
			target: {
				scope,
				targetId,
				BotId
			},
			format
		});
		return scope === "group" ? direct.sendToChannel({
			SpaceId: targetId,
			BotId,
			format
		}) : direct.sendToUser({
			OpenID: targetId,
			BotId,
			format
		});
	}, payload, signal, {
		Platform,
		BotId,
		Target: {
			scope,
			targetId,
			BotId
		}
	});
}

export { pushCard, sendCard };