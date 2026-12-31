import { commands as materialCommands } from './features/materials/card.mjs'
import { Router } from 'alemonjs'
import { LOGIN_ALIAS } from './game/hub.mjs'
import { COMMAND_PREFIXES } from './game/args.mjs'
import { handlers, DETAIL_WORD } from './game/commands.mjs'

// 只监听这两类事件，群聊 / 私聊
const router = Router.create({
  events: ['message.create', 'private.message.create']
})

// 对外展示 / 指令，兼容旧前缀和无前缀输入
const appGroup = router.group({
  routeText: {
    prefixes: [...COMMAND_PREFIXES],
    stripPrefix: true,
    allowBare: false
  }
})

appGroup.use('help', () => import('./response/help.js'))
appGroup.use('ping', () => import('./response/ping.js'))
appGroup.use('hello', () => import('./response/hello.js'))
appGroup.use('状态', () => import('./response/status.js'))

for (const name of materialCommands) {
  appGroup.use(name, () => import('./response/materials.mjs'))
}
for (const name of Object.keys(LOGIN_ALIAS)) {
  appGroup.use(name, () => import('./game/login.mjs'))
}
for (const name of Object.keys(handlers)) {
  appGroup.use(name, () => import('./game/query.mjs'))
}

/* ---- 对局详情：瓦详细1 / 王者详细1 / 和平详细1 ----
   路由是按第一个空格切词、拿 tokens[0] 整词比对的，没有前缀匹配，
   所以「游戏名 + 详细 + 局号」的每一种组合都得单独注册。
   局号 1~12 够用（一天打不满 12 局），不写数字就是第 1 局。 */
const DETAIL_PREFIXES = Object.keys(DETAIL_WORD)
const DETAIL_WORDS = ['详细', '详情']
const DETAIL_INDEXES = ['', ...Array.from({ length: 12 }, (_, i) => String(i + 1))]

for (const prefix of DETAIL_PREFIXES) {
  for (const word of DETAIL_WORDS) {
    for (const index of DETAIL_INDEXES) {
      appGroup.use(`${prefix}${word}${index}`, () => import('./game/query.mjs'))
    }
  }
}

export default router.define
