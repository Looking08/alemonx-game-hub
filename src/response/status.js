import { getCurrentEvent, useMessage } from 'alemonjs'
import { sendCard } from '../game/send.mjs'
import { statusText } from '../game/cards-response.mjs'

export default async () => {
  const [message] = useMessage()
  await sendCard(message, { type: 'text', text: statusText(getCurrentEvent()?.Platform), buttons: [] })
}
