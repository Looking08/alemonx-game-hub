/**
 * 量菜单海报的真实内容高度（检查自适应画幅是否溢出）。
 *   node scripts/measure-menu.mjs
 */
import { warmRenderer, closeRenderer } from '../src/game/render/shot.mjs'
import { level1Html, level2Html, canvasOf } from '../src/game/menu/html.mjs'
import { GAMES } from '../src/game/menu/data.mjs'

const jobs = [{ name: 'help', html: level1Html() }]
for (const game of GAMES) jobs.push({ name: game.id, html: level2Html(game) })

const browser = await warmRenderer()
if (!browser) throw new Error('JSXP 启动失败')

for (const job of jobs) {
  const [width, height] = canvasOf(job.name)
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(job.html, { waitUntil: 'load' })
  const real = await page.evaluate(() => {
    const body = document.body
    const page_ = document.querySelector('.page')
    return {
      height: body.offsetHeight,
      overflow: Math.max(body.scrollWidth - body.clientWidth, page_.scrollHeight - page_.clientHeight)
    }
  })
  console.log(job.name, width, real.height, real.overflow ? '✗ 溢出 ' + real.overflow : '✓')
  if (real.overflow) process.exitCode = 1
  await page.close()
}

await closeRenderer()
