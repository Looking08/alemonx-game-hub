import { useEvent, useMessage, useRoute } from 'alemonjs'
import { materialSignal } from '../features/materials/store.mjs'
import { materialCard } from '../features/materials/card.mjs'
import { argOf } from '../game/args.mjs'
import { sendCard } from '../game/send.mjs'

export default async () => {
  const [message] = useMessage()
  const [route] = useRoute()
  const [evt] = useEvent()
  const event = evt?.current || {}
  const signal = materialSignal()
  const card = await materialCard(route.key, argOf(route, event, true), event.IsMaster === true)
  if (!signal.aborted) await sendCard(message, { ...card, lifecycleSignal: signal })
}
