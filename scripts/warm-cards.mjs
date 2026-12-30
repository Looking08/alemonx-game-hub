/**
 * 预热卡片缓存 + 测量渲染耗时。
 *
 * 为什么要预热：Chrome 冷启动一张要接近 20 秒，用户发第一条指令要干等。
 * 预渲染把 html 哈希对应的 PNG 落到 render/cache/，运行时命中就是几毫秒。
 * 公共卡片（英雄列表、瓦地图、瓦英雄、帮助、错误提示）所有人共用同一份缓存。
 */
import { setting } from '../runtime/lib/settings.mjs'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as cards from '../src/game/cards.mjs'
import { cardHtml } from '../src/game/render/card.mjs'
import { renderHtmlToPng, closeRenderer } from '../src/game/render/shot.mjs'
import { helpModel, pingModel, helloModel, statusModel } from '../src/game/cards-response.mjs'

const userKey = process.argv[2] || setting('USER')
const OUT = setting('PREVIEW_DIR') || fileURLToPath(new URL('../preview/warm', import.meta.url))
fs.mkdirSync(OUT, { recursive: true })

const tasks = [
  ['heroes-all', () => cards.heroesCard('')],
  ['heroes-kw', () => cards.heroesCard('猴')],
  ['hero-skins', () => cards.heroSkinsCard('小乔')],
  ['power', () => cards.powerCard('孙悟空')],
  ['val-agents', () => cards.valAgentsCard('')],
  ['val-maps-public', () => cards.valMapsCard('')],
  ['status-guest', () => cards.statusCard('')],
  ...(userKey
    ? [
        ['kog-profile', () => cards.kogProfileCard(userKey)],
        ['kog-matches', () => cards.kogMatchesCard(userKey)],
        ['pubg-profile', () => cards.pubgProfileCard(userKey)],
        ['pubg-recent', () => cards.pubgRecentCard(userKey)],
        ['pubg-weapons', () => cards.pubgWeaponsCard(userKey)],
        ['pubg-honor', () => cards.pubgHonorCard(userKey)],
        ['pubg-weekly', () => cards.pubgWeeklyCard(userKey)],
        ['val-maps', () => cards.valMapsCard(userKey)],
        ['val-panel', () => cards.valPanelCard(userKey, 'panel')],
        ['val-battles', () => cards.valPanelCard(userKey, 'battles')],
        ['val-match', () => cards.valMatchDetailCard(userKey, 1)],
        ['val-peers', () => cards.valPeersCard(userKey, 1)],
        ['val-weapons', () => cards.valWeaponsCard(userKey, '')],
        ['val-agents-perf', () => cards.valAgentsPerfCard(userKey)],
        ['status-user', () => cards.statusCard(userKey)]
      ]
    : []),
  ['unbind-usage', () => cards.unbindCard(userKey || '', '')],
  ['unbind-kog', () => cards.unboundCard('kog')],
  [
    'error-notlogin',
    () => cards.errorCard('尚未登录', '没有找到这个 QQ 名下的王者营地凭证', ['营地登录', '和平登录', '瓦登录'])
  ],
  ['error-fail', () => cards.errorCard('查询失败', '营地接口返回异常：登录态失效')],
  ['login-timeout', () => cards.loginResultCard('kog', 'timeout', '二维码已过期，请重新发送「/营地登录」')],
  ['login-success', () => cards.loginResultCard('kog', 'success', '眸藏泪')],
  ['resp-help', () => ({ model: helpModel() })],
  ['resp-ping', () => ({ model: pingModel() })],
  ['resp-hello', () => ({ model: helloModel('自检') })],
  ['resp-status', () => ({ model: statusModel() })]
]

function scale(text) {
  return text.replace(/\x1b\[[0-9;]*m/g, '')
}

let ok = 0
let fail = 0
const slow = []

for (const [name, make] of tasks) {
  const t0 = Date.now()
  try {
    const payload = await make()
    let model = payload
    if (payload && payload.model) model = payload.model
    if (!model) throw new Error('没有拿到卡片模型')
    const { html, width, height } = cardHtml(model)
    const format = model.png ? 'png' : 'jpeg'
    const png = await renderHtmlToPng(html, { width, height, format })
    const ext = format === 'png' ? 'png' : 'jpg'
    fs.writeFileSync(`${OUT}/${name}.${ext}`, png)
    const ms = Date.now() - t0
    ok += 1
    if (ms > 3000) slow.push(`${name} ${ms}ms`)
    console.log(`✓ ${name.padEnd(14)} 宽 ${width} CSS px  ${(png.length / 1024).toFixed(0)}KB ${format}  ${ms}ms`)
  } catch (error) {
    fail += 1
    const ms = Date.now() - t0
    console.log(`✗ ${name.padEnd(14)} ${ms}ms  ${scale(error?.message || String(error)).slice(0, 90)}`)
  }
}

console.log(`\n完成：${ok} 成功 / ${fail} 失败`)
if (slow.length) console.log('慢的：', slow.join(' | '))

// 长驻浏览器不关掉的话，事件循环不会退出，脚本跑完也会挂着
await closeRenderer()
