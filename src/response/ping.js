import { useMessage } from 'alemonjs'
import { sendCard } from '../game/send.mjs'
import { pingText } from '../game/cards-response.mjs'

export default async () => {
  const [message] = useMessage()
  await sendCard(message, { type: 'text', text: pingText(), buttons: [] })
}
