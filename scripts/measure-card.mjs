/** 量一下卡片里各块的真实位置，验证 layout 常量算的高度和 DOM 是否一致 */
import { warmRenderer, closeRenderer } from '../src/game/render/shot.mjs'
import { cardHtml } from '../src/game/render/card.mjs'

const model = {
  eyebrow: '测试',
  title: '间距',
  accent: '#e0a84e',
  theme: 'pubg',
  stats: [{ label: 'A', value: '1' }],
  sections: [{ kind: 'rows', rows: [{ main: 'x' }] }]
}

const { html, width, height } = cardHtml(model)
const browser = await warmRenderer()
if (!browser) throw new Error('JSXP 启动失败')
const page = await browser.newPage({ viewport: { width, height } })
await page.setContent(html, { waitUntil: 'load' })

const info = await page.evaluate(() => {
  const box = sel => {
    const el = document.querySelector(sel)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { top: Math.round(r.top), bottom: Math.round(r.bottom) }
  }
  const pageEl = document.querySelector('.page')
  return {
    pageBox: pageEl.getBoundingClientRect().height,
    scrollH: pageEl.scrollHeight,
    header: box('header'),
    stats: box('.stats'),
    row: box('.row-card'),
    footer: box('footer'),
    computedHeight: getComputedStyle(pageEl).height
  }
})
console.log(JSON.stringify(info, null, 1))
await closeRenderer()
