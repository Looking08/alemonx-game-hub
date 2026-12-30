import { beginReply } from '../features/account/replies.mjs'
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
  const arg = argOf(route, event, ['对局详情', '对局详细', '对局', '解绑'].includes(key))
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

  const { signal, finish } = beginReply(userKey, key, arg)
  try {
    let card
    try {
      card = await handler(arg, userKey)
    } catch (error) {
      card = queryFailure(error)
    }
    if (signal.aborted) return
    await sendCard(message, { ...card, key, arg, master: event.IsMaster === true, lifecycleSignal: signal })
  } finally {
    finish()
  }
}

// 不把引擎异常中的请求参数或原始接口响应发回群聊。
function queryFailure(error) {
  const raw = String(error?.message || error)
  const text = message => ({ type: 'text', text: message })
  if (/尚未登录|请先扫码|请先登录|重新扫码|重新登录|登录.*(?:失效|过期)|凭证.*(?:失效|过期)/.test(raw))
    return { ...text('请先登录对应的游戏账号。'), loginRequired: true }
  if (/没找到英雄|未找到英雄/.test(raw))
    return errorCard('没有匹配的英雄', '请检查英雄名称。', ['英雄列表', '王者帮助'])
  if (/没有可(查看|查)|最近没有|暂无|没有对局|没有战绩|没有数据/.test(raw))
    return { ...text('暂无可展示的数据。'), empty: true }
  if (/频繁|限流|429/.test(raw)) return { ...text('操作过于频繁，请稍后再试。'), buttons: [] }
  if (/权限不足|无权访问/.test(raw)) return { ...text('当前账号没有查询权限。'), buttons: [] }
  return { ...text(/timeout|超时/i.test(raw) ? '查询超时，请稍后重试。' : '查询失败，请稍后重试。'), failed: true }
}
