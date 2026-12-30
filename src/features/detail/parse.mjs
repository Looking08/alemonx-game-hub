import { commandName } from '../../game/args.mjs'

/**
 * 主写法是 `/瓦详细1`、`/王者详细2`、`/和平详细3`。
 * 末尾数字就是第几局（1 = 最近一局，2 = 倒数第二局）。
 *
 * 路由是按第一个空格切词、拿整词比对的（`tokens[0]` 全等），没有前缀匹配，
 * 所以 router.ts 里把 1~12 每个数字都注册了一遍；这里负责把
 * 「/瓦详细3」还原成 { game: 'val', index: '3' }。
 */
const DETAIL_KEY = /^(.+?)(?:详细|详情)(\d{0,2})$/

/** 前缀 → 游戏 id */
export const DETAIL_WORD = {
  瓦: 'val',
  无畏: 'val',
  无畏契约: 'val',
  掌瓦: 'val',
  王者: 'kog',
  王者荣耀: 'kog',
  和平: 'pubg',
  和平精英: 'pubg'
}

/** 每种写法只保留一个主名字，报错提示和菜单都用它 */
export const DETAIL_NAME = {
  瓦: '瓦详细',
  无畏: '瓦详细',
  无畏契约: '瓦详细',
  掌瓦: '瓦详细',
  王者: '王者详细',
  王者荣耀: '王者详细',
  和平: '和平详细',
  和平精英: '和平详细'
}

/** 「/瓦详细3」→ { game:'val', index:'3' }；不是这类指令返回 null */
export function parseDetailKey(key) {
  const hit = commandName(key).match(DETAIL_KEY)
  if (!hit || !Object.hasOwn(DETAIL_WORD, hit[1])) return null
  return { game: DETAIL_WORD[hit[1]], index: hit[2] }
}

/** 兼容老写法：「/对局详情 瓦 2」→ { game:'val', index:'2' } */
const LEGACY_GAME = [
  [/^(王者|王者荣耀|kog|wz)$/i, 'kog'],
  [/^(和平|和平精英|pubg|hp)$/i, 'pubg'],
  [/^(瓦|无畏|无畏契约|掌瓦|val|valorant)$/i, 'val']
]

export function parseDetailArgs(arg) {
  const tokens = String(arg || '')
    .trim()
    .split(/[\s,，]+/)
    .filter(Boolean)
  let game = ''
  let index = ''

  for (const token of tokens) {
    // 尾部的数字既是「第几局」，也要从游戏名里剥掉（用户常打成「瓦1」）
    const tail = token.match(/(\d+)$/)
    const num = tail ? tail[1] : ''
    const word = num ? token.slice(0, token.length - num.length) : token

    if (!word) {
      if (!index) index = num
      continue
    }

    const hit = LEGACY_GAME.find(([re]) => re.test(word))
    if (hit && !game) {
      game = hit[1]
      if (num && !index) index = num
    } else if (num && !index) {
      index = num
    }
  }

  return { game, index }
}
