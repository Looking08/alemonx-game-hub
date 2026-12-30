import { parseDetailArgs, parseDetailKey } from '../detail/parse.mjs'
import { gameIdOf } from '../../game/menu.mjs'
import { GAMES } from '../../game/menu/data.mjs'

// 只保存正在处理的回复，不保存角色、令牌或消息对象。
const pending = new Set()
const privateCommands = new Map(GAMES.flatMap(game => game.privateQueries.map(q => [q.cmd, game.id])))
privateCommands.set('瓦地图', 'val') // 已登录时展示个人地图数据
privateCommands.set('王者对局详情', 'kog')
privateCommands.set('和平战绩详情', 'pubg')
privateCommands.set('瓦对局详情', 'val')

export function beginReply(user, key, arg) {
  const game = key === '登录状态' || (key === '解绑' && !gameIdOf(arg)) ? '*'
    : ['对局详情', '对局详细', '对局'].includes(key) ? parseDetailArgs(arg).game
    : privateCommands.get(key) || parseDetailKey(key)?.game
  const reply = { user, game, controller: new AbortController() }
  pending.add(reply)
  return { signal: reply.controller.signal, finish: () => pending.delete(reply) }
}

export function invalidateReplies(user, game) {
  for (const reply of pending) {
    if (user !== undefined && (reply.user !== user || (reply.game !== '*' && reply.game !== game))) continue
    pending.delete(reply)
    reply.controller.abort()
  }
}
