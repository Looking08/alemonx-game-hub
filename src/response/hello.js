import { useEvent, useMessage } from 'alemonjs'
import { sendCard } from '../game/send.mjs'
import { helloText } from '../game/cards-response.mjs'

export default async () => {
  const [event] = useEvent()
  const [message] = useMessage()
  const current = event?.current ?? {}
  const name = current.UserName || current.UserId || '你'

  await sendCard(message, { type: 'text', text: helloText(name), buttons: [] })
}
