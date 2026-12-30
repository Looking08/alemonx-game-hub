import { HELP_KEY } from './brand.mjs'
import { useEvent, useMessage, useRoute } from 'alemonjs'
import { argOf } from './args.mjs'
import { userKeyOf } from './hub.mjs'
import { errorCard } from './cards.mjs'
import { sendCard } from './send.mjs'
import { resolveHandler } from './commands.mjs'

// 兼容已有自测和预览脚本。
export { handlers, resolveHandler, DETAIL_WORD, DETAIL_NAME, parseDetailKey } from './commands.mjs'

export default async () => {
  const [message] = useMessage()
  const [route] = useRoute()
  const [evt] = useEvent()
  const event = evt?.current || {}

  const key = String(route?.key || '').trim()
  const arg = argOf(route, event, ['对局详情', '对局详细', '对局'].includes(key))
  const userKey = userKeyOf(event)
  if (!userKey) {
    await sendCard(message, { text: '无法确认消息发送者，请重新发送指令。' })
    return
  }

  // 连写指令（瓦详细1 / 王者详细2）不在 ROUTES 里，用正则现算一个 handler
  const handler = resolveHandler(key, arg)

  if (!handler) {
    await sendCard(message, errorCard('未识别的指令', key || '(空)', [HELP_KEY, '瓦详细1', '王者详细1', '和平详细1']))
    return
  }

  try {
    const result = await handler(arg, userKey)

    await sendCard(message, { ...result, key, arg })
  } catch (error) {
    const raw = error?.message || String(error)
    // 未登录是最常见的失败，直接给能照做的登录指令
    if (raw.includes('尚未登录') || raw.includes('请先扫码') || raw.includes('请先登录')) {
      await sendCard(message, {
        ...errorCard('尚未登录', raw, ['营地登录', '和平登录', '瓦登录', '瓦登录 QQ']),
        key,
        arg,
        loginRequired: true
      })
      return
    }
    // 对局详情在「隐藏战绩 / 本周没打」时是空数据，不是真出错，别报红
    if (/没有可(查看|查)|最近没有对局|暂无可展示/.test(raw)) {
      await sendCard(message, {
        ...errorCard('暂无对局', raw, ['王者详细1', '和平详细1', '瓦详细1']),
        key,
        arg,
        failed: true
      })
      return
    }
    await sendCard(message, { ...errorCard('查询失败', raw), key, arg, failed: true })
  }
}
