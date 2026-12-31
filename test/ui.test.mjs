import { setting } from '../runtime/lib/settings.mjs'
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const root = mkdtempSync(join(tmpdir(), 'alemonjs-wegame-ui-'))
process.env.ALEMONJS_WEGAME_RENDER_DIR = root
process.env.ALEMONJS_WEGAME_STORE = join(root, 'store')
after(() => rmSync(root, { recursive: true, force: true }))
const { imgData, imgList } = await import('../lib/game/render/assets.js')
const { cardHtml } = await import('../lib/game/render/card.js')
const { cardActions } = await import('../lib/game/buttons.js')
const { games } = await import('../lib/game/hub.js')
const { heroesCard, pubgBattleDetailCard } = await import('../lib/game/cards.js')
const { warmRenderer, closeRenderer, renderHtmlToPng } = await import('../lib/game/render/shot.js')
const chrome = { skip: !setting('TEST_CHROME') }

test('同一素材并发下载合并，损坏缓存可修复，超时返回的列表不被迟到结果修改', async t => {
  const bytes = readFileSync('src/game/render/art/val.webp')
  const url = 'https://example.invalid/avatar.jpg'
  const wait = Promise.withResolvers()
  let calls = 0
  t.mock.method(globalThis, 'fetch', async u => {
    calls++
    if (u !== url) await wait.promise
    return new Response(calls === 2 ? '<html>error</html>' : bytes)
  })
  const list = await imgList([url, url, url])
  assert.equal(calls, 1)
  assert.ok(list.every(x => x.startsWith('data:image/webp;base64,')))
  const dir = join(root, 'assets')
  writeFileSync(join(dir, readdirSync(dir)[0]), bytes.subarray(0, 100))
  assert.ok((await imgData(url)) === list[0])
  assert.equal(calls, 3)
  const late = imgData(url + '2')
  const partial = await imgList([url, url + '2'], { timeout: 15 })
  wait.resolve()
  assert.ok(await late)
  assert.deepEqual(partial.map(Boolean), [true, false])
  assert.equal(calls, 4)
})

test('战绩按钮与显示行数一致，详情翻页不越界', () => {
  for (const name of ['王者', '和平', '瓦']) {
    for (const n of [0, 1, 9, 12]) {
      const model = { sections: [{ kind: 'rows', rows: Array(n) }] }
      const rows = cardActions({ key: name + '战绩', model })
      assert.ok(rows.length <= 5 && rows.every(row => row.length > 0 && row.length <= 5))
      const detail = rows
        .flat()
        .map(b => b[1])
        .filter(cmd => cmd.startsWith('/' + name + '详细'))
      assert.deepEqual(
        detail,
        Array.from({ length: n }, (_, i) => '/' + name + '详细' + (i + 1))
      )
    }
    for (const index of [1, 2, 3]) {
      const labels = cardActions({ key: name + '详细' + index, match: { index, total: 3 } })
        .flat()
        .map(b => b[0])
      assert.equal(labels.includes('上一局'), index > 1)
      assert.equal(labels.includes('下一局'), index < 3)
    }
  }
})

test('四张菜单、六种内容区块及完整英雄图鉴没有坏图和溢出', chrome, async t => {
  const { GAMES } = await import('../lib/game/menu/data.js')
  const { level1Html, level2Html } = await import('../lib/game/menu/html.js')
  const { menuImage } = await import('../lib/game/menu.js')
  assert.equal((await warmRenderer()).getEngine(), 'shotium')
  // DOM 验收独立运行，实际卡片走默认渲染器。
  const { Playwright } = await import('jsxp')
  const inspector = new Playwright()
  t.after(() => inspector.close())
  await inspector.start()
  const browser = inspector.browser
  t.after(closeRenderer)
  const page = await browser.newPage({ viewport: { width: 840, height: 600 } })
  const check = async (name, html) => {
    await page.setContent(html)
    const issues = await page.evaluate(async () => {
      await document.fonts.ready
      const failures = []
      for (const img of document.images) if (!img.naturalWidth) failures.push('坏图 ' + img.className)
      for (const e of document.querySelectorAll(
        'body,.page,header,footer,h1,h2,.poster,.item,.stat,.row-card,.main,.right,.tile,.chip,.banner,.banner-cap,.fig,.qr,.note'
      )) {
        if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)
          failures.push(e.className || e.tagName)
      }
      return failures
    })
    assert.deepEqual(issues, [], name)
  }
  for (const [name, html] of [['help', level1Html()], ...GAMES.map(g => [g.id, level2Html(g)])]) {
    await check(name, html)
    const game = GAMES.find(g => g.id === name)
    if (game) {
      const content = await page.locator('main').innerText()
      for (const command of [...game.channels, ...game.publicQueries, ...game.privateQueries]) {
        assert.ok(content.includes('/' + (command.sample || command.cmd)), command.cmd)
      }
    }
    const bytes = menuImage(name)
    assert.equal(bytes.readUInt16LE(26) & 0x3fff, 1680)
    // 构建机和运行端的字体不同，预渲染 WebP 的高度不必和本机排版逐像素相同。
    assert.ok((bytes.readUInt16LE(28) & 0x3fff) > 1200, name)
    assert.ok(bytes.equals(readFileSync('src/game/menu/img/' + name + '.webp')), name)
  }
  const long = '跨服玩家' + 'LongName0123456789'.repeat(6)
  const icon = await imgData('local:src/game/render/art/pubg.webp')
  for (const theme of ['common', 'kog', 'pubg', 'val']) {
    const model = {
      theme,
      title: long,
      subtitle: long,
      tags: [long],
      note: long,
      footer: long,
      footerLeft: long,
      stats: Array.from({ length: 4 }, () => ({ value: long, label: long, note: long })),
      sections: [
        { kind: 'rows', title: long, hint: long, rows: [{ icon, main: long, pill: long, sub: long, right: long }] },
        { kind: 'chips', chips: [long], note: '分组说明' },
        { kind: 'figure', src: icon, big: long, lines: [long] },
        { kind: 'banner', src: icon, caption: { main: long, sub: long } },
        { kind: 'image', image: { src: icon, width: 320, height: 320 } },
        { kind: 'grid', items: [{ label: '🌙' + long }, { label: long, src: icon }] }
      ]
    }
    await check(theme, cardHtml(model).html)
    assert.equal(await page.textContent('section .note'), '分组说明')
  }
  const manifest = JSON.parse(readFileSync('runtime/data/val-assets/manifest.json'))
  for (const entry of [...Object.values(manifest.agents), ...Object.values(manifest.maps)]) {
    const icon = await imgData('local:runtime/data/val-assets/' + entry.file)
    assert.ok(icon, entry.file)
    assert.ok(
      await page.evaluate(async url => {
        const img = new Image()
        img.src = url
        await img.decode()
        return img.naturalWidth > 0
      }, icon),
      entry.file
    )
  }
  const items = JSON.parse(readFileSync('runtime/data/kog-heroes.json')).items.map(({ ename, cname }) => ({
    name: cname,
    avatar: `https://game.gtimg.cn/images/yxzj/img201606/heroimg/${ename}/${ename}.jpg`
  }))
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('不应请求网络')
  })
  t.mock.method(games, 'kog', async () => ({ heroes: async () => ({ items, count: items.length }) }))
  const { html, width, height } = cardHtml((await heroesCard()).model)
  await check('英雄图鉴', html)
  assert.equal(await page.locator('.tile img').count(), items.length)
  const png = await renderHtmlToPng(html, { width, height, cache: false })
  assert.ok(Math.abs((png.readUInt16LE(28) & 0x3fff) - 2 * (await page.evaluate(() => document.body.offsetHeight))) <= 2)
  t.mock.method(games, 'pubg', async () => ({
    battleDetail: async () => ({ members: [], divName: '超级王牌', resultDesc: long })
  }))
  await check('无背景图', cardHtml((await pubgBattleDetailCard()).model).html)
  assert.equal(await page.textContent('.banner-cap b'), '超级王牌')
  await page.close()
})

test('浏览器启动挂起和渲染中取消都释放队列，旧任务不会写入缓存', chrome, async t => {
  const { BrowserManager } = await import('jsxp')
  const { openRenderer } = await import('../lib/game/render/shot.js')
  openRenderer()
  t.after(closeRenderer)
  const pending = Promise.withResolvers()
  const opts = { width: 200, height: 100, timeout: 40 }
  const mock = t.mock.method(BrowserManager.prototype, 'isStart', () => pending.promise, { times: 1 })
  await assert.rejects(renderHtmlToPng('late', opts), /渲染超时/)
  mock.mock.restore()
  pending.resolve(true)
  const started = Promise.withResolvers()
  const delayed = Promise.withResolvers()
  const controller = new AbortController()
  const render = t.mock.method(
    BrowserManager.prototype,
    'render',
    () => {
      started.resolve()
      return delayed.promise
    },
    { times: 1 }
  )
  const old = renderHtmlToPng('cancelled', { ...opts, timeout: 30000, signal: controller.signal })
  await started.promise
  controller.abort()
  await assert.rejects(old, { name: 'AbortError' })
  render.mock.restore()
  delayed.resolve(Buffer.from('late'))
  assert.ok((await renderHtmlToPng('new', { width: 200, height: 100 })).length)
  assert.equal(readdirSync(join(root, 'cache')).length, 1)
})

test('菜单、帮助、登录与错误提示优先展示单个 /，兼容前缀仅用于输入', async () => {
  const { GAMES } = await import('../lib/game/menu/data.js')
  const { level1Html } = await import('../lib/game/menu/html.js')
  const { level1Text, gameHelpText } = await import('../lib/game/menu.js')
  const { loginResultCard, loginQrCard, errorCard } = await import('../lib/game/cards.js')
  const { helpText } = await import('../lib/game/cards-response.js')
  const overview = level1Html()
  const text = level1Text()
  for (const game of GAMES) {
    const detail = gameHelpText(game.id)
    assert.ok(text.includes('/' + game.help))
    for (const q of [...game.publicQueries, ...game.privateQueries]) {
      assert.ok(overview.includes('<em>/' + q.cmd + '</em>'), q.cmd)
      assert.ok(detail.includes('/' + (q.sample || q.cmd)), q.cmd)
    }
    for (const channel of game.channels) {
      assert.ok(text.includes('/' + channel.cmd))
      assert.ok(detail.includes('/' + channel.cmd))
      const retry = loginResultCard(game.id, 'expired', '', { channel: channel.key })
      assert.equal(retry.type, 'text')
      assert.equal(retry.buttons[0][0][1], '/' + channel.cmd)
      assert.ok(!retry.text.includes('/' + channel.cmd))
      const qr = await loginQrCard(game.id, '', '', { channel: channel.key })
      assert.equal(qr.retry, '/' + channel.cmd)
      assert.equal(qr.type, 'image-text')
      assert.match(qr.text, /100 秒/)
      assert.doesNotMatch(cardHtml(qr.model).html, /100 秒|扫一扫|请勿转发|确认登录|腾游帮助/)
      assert.ok(qr.buttons[0][0][1] !== qr.retry)
      const scanned = loginResultCard(game.id, 'scanned', '', { channel: channel.key })
      assert.deepEqual(cardActions(scanned), [])
      assert.match(scanned.text, /确认登录/)
      assert.doesNotMatch(scanned.text, /重新登录/)
    }
    const success = loginResultCard(game.id, 'success', '昵称 #1')
    assert.equal(success.type, 'text')
    assert.ok(cardActions(success).flat().some(([,cmd]) => cmd === '/登录状态'))
  }
  assert.match(helpText(), /\/王者帮助/)
  const error = errorCard('提示', '请重试', ['#王者帮助', '/瓦登录 QQ', '和平帮助'])
  assert.deepEqual(error.buttons.flat().map(([,cmd]) => cmd), ['/王者帮助', '/瓦登录 QQ'])
})

test('同一指令使用六种输入方式时，查询与登录别名解析一致，回发按钮保留单个斜杠', async () => {
  const { handlers, resolveHandler } = await import('../lib/game/commands.js')
  const { LOGIN_ALIAS, loginCommandOf } = await import('../lib/game/hub.js')
  const { commandText, argOf } = await import('../lib/game/args.js')
  for (const prefix of ['/', '#', '＃', '!', '！', '']) {
    for (const [key, handler] of Object.entries(handlers)) {
      assert.equal(resolveHandler(prefix + key), handler)
      assert.deepEqual(cardActions({ key: prefix + key }), cardActions({ key }))
    }
    for (const key of Object.keys(LOGIN_ALIAS)) {
      assert.deepEqual(loginCommandOf(prefix + key), loginCommandOf(key))
    }
    assert.equal(commandText(prefix + '瓦登录 QQ'), '/瓦登录 QQ')
    assert.equal(argOf({ key: '英雄列表' }, { MessageText: prefix + '英雄列表 #1' }), '#1')
    assert.equal(argOf({ key: '对局' }, { MessageText: prefix + '对局 瓦 2' }, true), '瓦 2')
  }
  assert.equal(loginCommandOf('constructor'), null)
  assert.equal(resolveHandler('/constructor详情1'), null)
})

test('腾讯游戏使用 /腾游帮助，旧入口仍能打开同一菜单，出站内容统一使用新名称', async () => {
  const { resolveHandler } = await import('../lib/game/commands.js')
  const { level1Html, level2Html } = await import('../lib/game/menu/html.js')
  const { GAMES } = await import('../lib/game/menu/data.js')
  assert.ok(level1Html().includes('腾讯游戏'))
  for (const game of [null, ...GAMES]) {
    const arg = game?.name || ''
    const html = game ? level2Html(game) : level1Html()
    const current = resolveHandler('/腾游帮助')(arg)
    assert.ok(current.image?.length)
    assert.ok(html.includes('/腾游帮助'))
    assert.ok(html.includes('腾讯游戏'))
    assert.ok(current.text.includes('/腾游帮助'))
    assert.doesNotMatch(html + current.text, /游戏中心|游戏帮助|ALEMONJS WEGAME/)
    for (const prefix of ['/', '#', '＃', '!', '！', '']) {
      for (const name of ['腾游帮助', '游戏帮助']) {
        const key = prefix + name
        assert.equal(resolveHandler(key), resolveHandler('腾游帮助'))
        const actions = cardActions({ key, arg })
        assert.deepEqual(actions, cardActions({ key: '腾游帮助', arg }))
        const buttons = actions.flat()
        assert.ok(buttons.every(([, cmd]) => cmd !== '/游戏帮助'))
        assert.deepEqual(buttons.filter(([, cmd]) => cmd === '/腾游帮助'), [['腾游帮助', '/腾游帮助']])
        if (game) {
          assert.deepEqual(actions, cardActions({ key: game.help }))
          assert.ok(actions.flat().some(([, cmd]) => cmd === '/腾游帮助'))
        }
      }
    }
  }
})

test('通用文字回复使用腾讯游戏，旧指令只在指令位置转换', async () => {
  const general = await import('../lib/game/cards-response.js')
  const { commandText } = await import('../lib/game/args.js')
  const { errorCard } = await import('../lib/game/cards.js')
  const error = errorCard('查询失败', '请稍后再试', ['游戏帮助', '#游戏帮助 王者'])
  assert.equal(error.type, 'text')
  assert.equal(error.model, undefined)
  for (const text of [general.helpText(), general.helloText('昵称'), general.pingText(), general.statusText(), error.text]) {
    assert.doesNotMatch(text, /游戏中心|游戏帮助|alemonjs-wegame/i)
  }
  assert.match(general.statusText(), /^腾讯游戏运行状态/)
  assert.deepEqual(error.buttons.flat().map(([,cmd]) => cmd), ['/腾游帮助', '/腾游帮助 王者'])
  assert.equal(commandText('英雄列表 游戏帮助'), '/英雄列表 游戏帮助')
  assert.equal(general.helloText('游戏帮助'), '你好，游戏帮助！')
})
