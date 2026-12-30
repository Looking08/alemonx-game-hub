import { useEvent, useMessage, useRoute } from 'alemonjs'
import { gameIdOf } from '../game/menu.mjs'
import { materialSignal, names, status } from '../features/materials/store.mjs'
import { materialCard } from '../features/materials/card.mjs'
import { argOf } from '../game/args.mjs'
import { sendCard } from '../game/send.mjs'

export default async () => {
  const [message] = useMessage()
  const [route] = useRoute()
  const [evt] = useEvent()
  const event = evt?.current || {}
  const signal = materialSignal()
  const arg = argOf(route, event, true)
  const master = event.IsMaster === true
  // 仅耗时操作提示一次，并保证进度消息不会晚于结果发送。
  let progress
  let timer
  if (master && /^腾游(安装|更新|修复)素材$/.test(route.key)) {
    timer = setTimeout(() => {
      if (signal.aborted) return
      const game = gameIdOf(arg)
      const target = names[game] || '各游戏'
      const size = game && route.key === '腾游安装素材' ? `（${status(game).count} 张）` : ''
      const text = `正在${route.key.slice(2, 4)}${target}素材${size}，完成后会在这里通知你。`
      progress = sendCard(message, { type: 'text', text, buttons: [], lifecycleSignal: signal })
    }, 1500)
  }
  const card = await materialCard(route.key, arg, master).finally(() => clearTimeout(timer))
  await progress
  if (!signal.aborted) await sendCard(message, { ...card, lifecycleSignal: signal })
}
