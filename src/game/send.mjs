import { HELP_COMMAND } from './brand.mjs'
import { Format, getCurrentEvent, MessageDirect, ResultCode, useMedia } from 'alemonjs'
import { cardHtml } from './render/card.mjs'
import { renderHtmlToPng } from './render/shot.mjs'
import { addActions, cardActions } from './buttons.mjs'

const retryPlain = new Set([
  'MESSAGE_COMBINATION_UNSUPPORTED',
  'MEDIA_QUOTA_EXCEEDED',
  'MEDIA_USAGE_UNSUPPORTED',
  'MEDIA_TOO_LARGE'
])

function rejected(result) {
  return (
    result?.media?.stage === 'prepare' ||
    result?.media?.rejectedBeforeDelivery === true ||
    result?.message === '媒体上传失败'
  )
}

// 后台任务没有当前消息。用原会话的目标和 BotId 查询能力，不保留玩家的整份事件。
async function prepareQQ(buffer, context, qr, signal) {
  const [media] = useMedia(context)
  const caps = (await media.capabilities().catch(() => null))?.data
  if (signal?.aborted) return {}
  const rules = caps?.combinations
  const restricted = rules?.image?.buttonGroup === false || rules?.buttonGroup?.asText
  const md = caps?.usages?.markdown
  const canEmbed =
    !qr &&
    !rules?.buttonGroup?.asText &&
    rules?.markdown?.buttonGroup &&
    md?.available &&
    md.compatibleWith?.includes('message')

  // 可取消的登录任务先完成上传，再复核任务。二维码始终只用会话附件。
  const upload = async usage => {
    const result = await media.upload({ type: 'image', usage, data: buffer.toString('base64') }).catch(() => null)
    return result?.code === ResultCode.Ok ? result.data : undefined
  }
  if (restricted && canEmbed) {
    const source = signal ? await upload('markdown') : media.create({ data: buffer.toString('base64') })
    if (signal?.aborted) return {}
    if (source) {
      const [picture] = Format.create().addImage(buffer).value
      const markdown = Format.createMarkdown().addImage(source, picture.options)
      return { image: buffer, markdown: Format.create().addMarkdown(markdown) }
    }
  }
  const image = qr || signal ? await upload('message') : buffer
  return { image, plain: !!restricted }
}

// 当前回复和后台结果使用同一条消息。超时、未知回执不能重发，以免用户收到重复卡片。
async function deliver(send, payload, signal, context) {
  const card = (await payload) || {}
  // 生命周期只取消渲染与发送，登录任务的 signal 才需要提前上传附件。
  const uploadSignal = signal
  signal ??= card.lifecycleSignal
  if (signal?.aborted) return false
  // 原有游戏模型的 text 也供 Expose 使用，只有图文气泡才把正文附在图片上。
  const { model, text } = card
  const type = card.type ?? (model || card.image ? 'image' : 'text')
  const caption = type === 'image-text' ? text : ''
  const fallback = card.fallbackText || text || model?.title || '暂无内容'
  const rows = cardActions(card)
  const platform = context?.Platform
  let image = type === 'text' ? undefined : card.image
  let plain = platform === 'onebot'
  let markdown
  const qr = card.loginState === 'qr'
  try {
    if (model && type !== 'text') {
      const { html, width, height } = cardHtml(model)
      image = await renderHtmlToPng(html, { width, height, format: model.png ? 'png' : 'jpeg', cache: !qr, signal })
    }
    if (signal?.aborted) return false
    if (!Buffer.isBuffer(image) || !image.length) image = undefined
    if (image && platform === 'qq-bot') {
      const prepared = await prepareQQ(image, context, qr, uploadSignal)
      if (signal?.aborted) return false
      image = prepared.image
      plain = prepared.plain
      markdown = prepared.markdown
    }
  } catch (error) {
    image = undefined
    if (!signal?.aborted) console.warn('[card] 图片准备失败', error?.name)
  }

  async function submit(format, asText, strategy, body = '', actions = rows) {
    if (signal?.aborted) return
    const receipts = await send(addActions(format, actions, asText, body), strategy)
    return receipts?.length === 1 ? receipts[0] : undefined
  }

  try {
    if (image) {
      let result = markdown
        ? await submit(markdown, false, 'strict', caption)
        : await submit(Format.create().addImage(image), plain, platform === 'qq-bot' ? 'strict' : undefined, caption)
      if (!rejected(result) || result.code === ResultCode.Ok) return result?.code === ResultCode.Ok
      if (!plain && retryPlain.has(result.media?.reason)) {
        result = await submit(Format.create().addImage(image), true, undefined, caption)
        if (!rejected(result) || result.code === ResultCode.Ok) return result?.code === ResultCode.Ok
      }
    }
    // 图片没发出去时，扫码任务必须结束，即使提示文字已送达。
    const actions = qr ? [[['重新获取', card.retry || HELP_COMMAND]]] : rows
    let result = await submit(Format.create(), plain, undefined, fallback, actions)
    if (!plain && actions.length && result?.code !== ResultCode.Ok && rejected(result)) {
      result = await submit(Format.create(), true, undefined, fallback, actions)
    }
    return type === 'text' && result?.code === ResultCode.Ok
  } catch (error) {
    console.warn('[card] 发送失败，未重复发送', error?.name)
  }
  return false
}

export function sendCard(message, payload, signal) {
  const event = getCurrentEvent()
  return deliver(
    (format, strategy) => message.send({ format, strategy, replyId: event?.MessageId }),
    payload,
    signal,
    event
  )
}

export async function pushCard(target, payload, signal) {
  if (!target?.targetId || signal?.aborted) return
  const direct = MessageDirect.create()
  const { scope, targetId, BotId, Platform } = target
  await deliver(
    format => {
      if (Platform === 'qq-bot') return direct.sendToTarget({ target: { scope, targetId, BotId }, format })
      return scope === 'group'
        ? direct.sendToChannel({ SpaceId: targetId, BotId, format })
        : direct.sendToUser({ OpenID: targetId, BotId, format })
    },
    payload,
    signal,
    { Platform, BotId, Target: { scope, targetId, BotId } }
  )
}
