import { HELP_KEY, LEGACY_HELP_KEY } from './brand.mjs'
// 第一个前缀用于展示和按钮回发，其余只用于兼容旧输入。
export const COMMAND_PREFIXES = Object.freeze(['/', '#', '＃', '!', '！'])

export function commandName(value) {
  const text = String(value ?? '').trim()
  let start = 0
  while (COMMAND_PREFIXES.includes(text[start])) start++
  return text.slice(start).trimStart()
}

// 只格式化已知的指令，避免改写玩家昵称、搜索词、比分和 URL。
export function commandText(value) {
  const text = commandName(value)
  const key = text.split(/\s/, 1)[0]
  const canonical = key === LEGACY_HELP_KEY ? HELP_KEY + text.slice(key.length) : text
  return COMMAND_PREFIXES[0] + canonical
}

/** 从路由里取参数；兼容「指令名 参数」和「指令名参数」两种写法 */
export function argOf(route, event, all = false) {
  const args = route?.rawArgs || []
  if (args.length) return String(all ? args.join(' ') : args[0]).trim()
  const raw = commandName(event?.MessageText)
  const key = commandName(route?.key)
  if (!key || !raw.startsWith(key)) return ''
  return raw.slice(key.length).trim()
}
