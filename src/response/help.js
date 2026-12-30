import { useMessage } from 'alemonjs'
import { sendCard } from '../game/send.mjs'
import { helpText } from '../game/cards-response.mjs'

export default async () => {
  const [message] = useMessage()
  await sendCard(message, { type: 'text', text: helpText(), buttons: [[['游戏菜单', '/腾游帮助'], ['登录状态', '/登录状态']]] })
}
