/**
 * 高度核对：把每个卡片模型渲染进 DOM，比对
 *   实际页面 height  vs  真实 page.scrollHeight  vs  footer 底部位置
 * 三者不一致就会出「底部一片空白」或「页脚被裁」。
 *
 *   node scripts/measure-cards.mjs qq:12345
 */
import { setting } from '../runtime/lib/settings.mjs'
import { warmRenderer, closeRenderer } from '../src/game/render/shot.mjs'
import { cardHtml } from '../src/game/render/card.mjs'
import * as cards from '../src/game/cards.mjs'

const userKey = process.argv[2] || setting('USER')
if (!userKey) throw new Error('请传入测试账号，例如 qq:12345，或设置 ALEMONJS_WEGAME_USER')

const CASES = [
  ['valPanelCard', [userKey]],
  ['kogProfileCard', [userKey]],
  ['kogMatchesCard', [userKey]],
  ['pubgWeaponsCard', [userKey]],
  ['pubgProfileCard', [userKey]],
  ['valAgentsCard', ['']],
  ['heroesCard', ['猴']],
  ['valMatchDetailCard', [userKey, '1']],
  ['statusCard', [userKey]]
]

const browser = await warmRenderer()
if (!browser) throw new Error('JSXP 启动失败')

for (const [name, args] of CASES) {
  if (typeof cards[name] !== 'function') {
    console.log(`- ${name} 不存在，跳过`)
    continue
  }
  let payload
  try {
    payload = await cards[name](...args)
  } catch (error) {
    console.log(`- ${name} 取数失败：${error.message}`)
    continue
  }
  if (payload?.type === 'text') {
    console.log(payload.text)
    continue
  }
  const model = payload?.model || payload
  const { html, width, height } = cardHtml(model)

  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(html, { waitUntil: 'load' })
  const info = await page.evaluate(() => {
    const pageEl = document.querySelector('.page')
    const footer = document.querySelector('footer')
    return {
      pageH: pageEl.offsetHeight,
      overflowX: pageEl.scrollWidth - pageEl.clientWidth,
      scrollH: pageEl.scrollHeight,
      footerBottom: Math.round(footer.getBoundingClientRect().bottom)
    }
  })
  await page.close()

  const gap = info.pageH - info.footerBottom
  const overflow = Math.max(info.scrollH - info.pageH, info.overflowX)
  const flag = Math.abs(gap - 28) > 4 || overflow > 0 ? '✗' : '✓'
  console.log(`${flag} ${name.padEnd(20)} 高=${info.pageH} 内容底=${info.footerBottom} 余=${gap} 溢出=${overflow}`)
}

await closeRenderer()
