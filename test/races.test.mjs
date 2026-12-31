import { setting } from '../runtime/lib/settings.mjs'
import manifest from '../package.json' with { type: 'json' }
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = mkdtempSync(join(tmpdir(), 'alemonjs-wegame-races-'))
process.env.ALEMONJS_WEGAME_STORE = join(root, 'store')
process.env.ALEMONJS_WEGAME_RENDER_DIR = join(root, 'render')
after(() => rmSync(root, { recursive: true, force: true }))

// fetch 兼容层在导入时保存全局函数。这个独立测试进程只使用本地响应。
globalThis.fetch = async () => Response.json({ returnCode: 0, data: { user: { list: [{ roleId: 5 }] }, list: [] } })
const { games, store, userKeyOf, targetOf } = await import('../lib/game/hub.js')
const { watchLogin } = await import('../lib/features/account/watch.js')
const { loginJobs } = await import('../lib/features/account/jobs.js')
const { unbindCard } = await import('../lib/game/cards.js')
const db = await store()
const user = 'qq:test'

test('和平精英角色查询不能恢复已解绑的账号或覆盖新凭证；并发查询仍能复用角色', async () => {
  const pubg = await games.pubg()
  for (const replace of [false, true]) {
    db.saveAccount('pubg', { userId: 'A', token: 'old' }, user)
    const request = pubg.recent(user)
    if (replace) db.saveAccount('pubg', { userId: 'A', token: 'new' }, user)
    else db.dropAccount('pubg', user)
    await assert.rejects(request, /状态已变化/)
    assert.equal(db.getAccount('pubg', user)?.token, replace ? 'new' : undefined)
  }
  await Promise.all([pubg.recent(user), pubg.recent(user)])
  assert.equal(db.getAccount('pubg', user).roleId, '5')
})

test('等待换票期间解绑、换码或卸载，迟到结果不得写入账号、通知用户或清掉新会话', async () => {
  for (const action of ['other', 'unbind', 'replace', 'dispose']) {
    loginJobs.open()
    const session = { jobId: action, game: 'kog', userKey: user, channel: 'qq' }
    db.saveSession(session)
    const gate = Promise.withResolvers()
    const began = Promise.withResolvers()
    const sent = []
    const engine = {
      async pollLogin(active) {
        began.resolve()
        await gate.promise
        db.saveAccount('kog', { userId: 'late' }, active.userKey)
        return { state: 'success' }
      }
    }
    await loginJobs.start(
      user,
      async (signal) => () =>
        watchLogin({
          game: 'kog',
          session,
          signal,
          engine,
          store: db,
          target: { scope: 'c2c', targetId: 'test' },
          pushCard: async (...args) => {
            sent.push(args)
          }
        }),
      'kog'
    )
    await began.promise
    if (action === 'other') await unbindCard(user, 'pubg')
    if (action === 'unbind') await unbindCard(user, 'kog')
    if (action === 'replace') db.saveSession({ ...session, jobId: 'next' })
    const closing = action === 'dispose' ? loginJobs.close() : undefined
    gate.resolve()
    if (closing) await closing
    else await new Promise((resolve) => setImmediate(resolve))
    assert.equal(sent.length, action === 'other' ? 1 : 0, action)
    assert.equal(!!db.getAccount('kog', user), action === 'other', action)
    assert.equal(db.getSession(user)?.jobId, action === 'replace' ? 'next' : undefined, action)
    db.dropAccount('kog', user)
  }
  loginJobs.open()
})

test('身份缺失不映射到 owner，群聊和私聊按原会话返回', () => {
  assert.deepEqual(targetOf({ Target: {scope: 'group', targetId: 'original'}, UserId: '42' }), {scope: 'group', targetId: 'original'})
  assert.equal(userKeyOf({}), '')
  assert.equal(userKeyOf({ UserId: '  ' }), '')
  assert.deepEqual(targetOf({ name: 'message.create', ChannelId: '99', UserId: '42' }), {
    scope: 'group',
    targetId: '99'
  })
  assert.deepEqual(targetOf({ name: 'private.message.create', GuildId: '99', UserId: '42' }), {
    scope: 'c2c',
    targetId: '42'
  })
})

test('旧版详情指令保留游戏和局号', async () => {
  const { argOf } = await import('../lib/game/args.js')
  const { parseDetailArgs } = await import('../lib/features/detail/parse.js')
  const arg = argOf({ key: '对局详情', rawArgs: ['瓦', '2'] }, {}, true)
  assert.deepEqual(parseDetailArgs(arg), { game: 'val', index: '2' })
})

test('并发预热、渲染与卸载按序执行，卸载后不得拉起新浏览器', { skip: !setting('TEST_CHROME') }, async t => {
  const { BrowserManager } = await import('jsxp')
  const close = t.mock.method(BrowserManager.prototype, 'close')
  const { openRenderer, closeRenderer, warmRenderer, renderHtmlToPng } = await import('../lib/game/render/shot.js')
  const render = () => renderHtmlToPng('<b>alemonjs-wegame</b>', { width: 200, height: 100 })
  const controller = new AbortController()
  const warm = warmRenderer()
  const queued = renderHtmlToPng('old qr', {width: 200, height: 100, signal: controller.signal})
  controller.abort()
  const [browser, bytes] = await Promise.all([warm, render(), closeRenderer(), assert.rejects(queued, {name:'AbortError'})])
  assert.ok(bytes.length)
  assert.ok(close.mock.calls.some(call => call.this === browser))
  assert.equal(await warmRenderer(), null)
  await assert.rejects(render(), /已停止/)
  openRenderer()
  try {
    assert.equal((await warmRenderer()).getEngine(), 'shotium')
    const dir = join(root, 'render', 'cache')
    const files = readdirSync(dir)
    assert.equal(files.length, 1)
    writeFileSync(join(dir, files[0]), bytes.subarray(0, 12))
    const repaired = await render()
    assert.equal(repaired.toString('ascii', 8, 12), 'WEBP')
    assert.equal(repaired.readUInt32LE(4) + 8, repaired.length)
    assert.equal(readdirSync(dir).length, 1)
  } finally {
    await closeRenderer()
  }
})

test('JSXP 卡死时隔离旧实例，迟到结果不写缓存，下一张能正常出图', { skip: !setting('TEST_CHROME') }, async t => {
  const { BrowserManager } = await import('jsxp')
  const { openRenderer, closeRenderer, renderHtmlToPng, warmRenderer } = await import('../lib/game/render/shot.js')
  openRenderer()
  t.after(closeRenderer)
  const pending = Promise.withResolvers()
  const old = await warmRenderer()
  const stuck = t.mock.method(BrowserManager.prototype, 'render', () => pending.promise, { times: 1 })
  const options = {width:200, height:100, format:'png'}
  await assert.rejects(renderHtmlToPng('<b>timeout</b>', {...options, timeout:40}), /渲染超时/)
  stuck.mock.restore()
  pending.resolve(Buffer.from('late'))
  const next = await renderHtmlToPng('<b>timeout</b>', options)
  assert.equal(next.subarray(1,4).toString(),'PNG')
  assert.notEqual(await warmRenderer(), old)
})

test('实际框架派发旧版详情、拒收二维码和登录申请中解绑', { skip: !setting('TEST_CHROME') }, async (t) => {
  const { createTestApp } = await import('alemonjs/testing')
  const { ResultCode } = await import('alemonjs')
  const { default: plugin } = await import('../lib/index.js')
  const app = createTestApp({ timeoutMs: 80000 })
  const original = { ...games }
  const requests = []
  const event = (text, id) =>
    app.events.groupMessage(
      {},
      {
        Platform: 'onebot',
        BotId: 'bot',
        UserId: id,
        ChannelId: 'room',
        GuildId: 'room',
        MessageId: id,
        MessageText: text
      }
    )
  let reject = false
  app.actions.on('message.send', () => [{ code: reject ? ResultCode.Fail : ResultCode.Ok, data: { id: 'test' } }])
  t.after(async () => {
    await app.unmount(manifest.name)
    await app.dispose()
    Object.assign(games, original)
  })
  await app.mount(plugin, undefined, manifest.name)
  games.val = async () => ({
    async matchDetail(key, index) {
      requests.push([key, index])
      return { players: [], totals: {} }
    }
  })
  const detail = await app.dispatch(event('/对局详情 瓦 2', '601'))
  assert.deepEqual(detail.errors, [])
  assert.deepEqual(requests, [['qq:601', '2']])
  const qr = {
    session: { game: 'kog' },
    appName: '测试',
    qr: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>')
  }
  let polls = 0
  const gate = Promise.withResolvers()
  const started = Promise.withResolvers()
  games.kog = async () => ({
    async startLogin({ channel }) {
      if (channel === 'qq') {
        started.resolve()
        await gate.promise
      }
      return qr
    },
    async pollLogin() {
      polls++
      return { state: 'expired' }
    }
  })
  reject = true
  const failure = await app.dispatch(event('/王者登录', '602'))
  assert.deepEqual(failure.errors, [])
  assert.equal(db.getSession('qq:602'), null)
  assert.equal(polls, 0)
  reject = false
  const pending = app.dispatch(event('/王者QQ登录', '603'))
  try {
    await started.promise
    await unbindCard('qq:603', 'kog')
  } finally {
    gate.resolve()
  }
  const result = await pending
  assert.deepEqual(result.errors, [])
  assert.equal(result.messages.length, 0)
  assert.equal(db.getSession('qq:603'), null)
  assert.equal(polls, 0)
})

test('换号只取消本人该游戏和账号总览的待发回复，保留其他查询', async () => {
  const { beginReply } = await import('../lib/features/account/replies.js')
  const canceled = ['登录状态', '瓦地图', '瓦面板', '无畏详情2', '瓦对局详情', '瓦同场', '对局'].map(key => beginReply(user, key, '瓦 2'))
  const retained = [beginReply(user, '和平战绩'), beginReply(user, '瓦英雄'), beginReply('qq:else', '瓦地图')]
  const session = { jobId: 'reply-test', userKey: user, channel: 'qq', game: 'val' }
  db.saveSession(session)
  try {
    await watchLogin({
      engine: { pollLogin: async () => ({ state: 'success' }) }, store: db, game: 'val', session,
      target: {}, signal: new AbortController().signal, pushCard: async () => {}
    })
    assert.ok(canceled.every(reply => reply.signal.aborted))
    assert.ok(retained.every(reply => !reply.signal.aborted))
  } finally {
    for (const reply of [...canceled, ...retained]) reply.finish()
  }
})

test('真实路由拒绝错误登录渠道和损坏二维码，解绑及卸载抑制迟到的查询结果', async t => {
  const { createTestApp } = await import('alemonjs/testing')
  const { ResultCode } = await import('alemonjs')
  const { default: plugin } = await import('../lib/index.js')
  const app = createTestApp()
  await app.mount(plugin, undefined, manifest.name)
  const original = games.kog
  const sent = []
  const event = (text, userId) => app.events.groupMessage({ text, userId, platform: 'onebot', botId: 'local', groupId: 'g' })
  app.actions.on('message.send', ({ payload }) => {
    sent.push(payload.params.format)
    return [{ code: ResultCode.Ok, data: { id: 'ok' } }]
  })
  let calls = 0
  let polls = 0
  let gate, started
  games.kog = async () => ({
    async startLogin() {
      calls++
      return { session: { game: 'kog' }, qr: 'data:image/png;base64,YWJj' }
    },
    async pollLogin() { polls++; return { state: 'expired' } },
    async matches() { started.resolve(); await gate.promise; return { list: [] } }
  })
  t.after(async () => {
    games.kog = original
    await app.dispose()
  })
  for (const [i, text] of ['/王者登录 不明', '/王者QQ登录 微信', '/王者登录'].entries()) {
    const result = await app.dispatch(event(text, 'user' + i))
    assert.deepEqual(result.errors, [])
    assert.equal(sent.length, 1)
    const nodes = sent.pop()
    assert.deepEqual(nodes.map(n => n.type), ['Text'])
    assert.match(nodes[0].value, /\/营地登录 QQ/)
    assert.equal(db.getSession('qq:user' + i), null)
  }
  assert.equal(calls, 1)
  assert.equal(polls, 0)
  const { lifecycle } = await import('../lib/app/lifecycle.js')
  for (const mode of ['unbind', 'dispose']) {
    gate = Promise.withResolvers()
    started = Promise.withResolvers()
    const task = app.dispatch(event('/王者战绩', mode))
    await started.promise
    // 测试宿主要求 dispatch 完成后才能 unmount，先触发插件实际的清理钩子。
    try {
      if (mode === 'unbind') await unbindCard('qq:' + mode, 'kog')
      else await lifecycle.onDispose()
    } finally {
      gate.resolve()
    }
    const reply = await task
    assert.deepEqual(reply.errors, [])
    assert.equal(sent.length, 0, mode)
  }
  await app.unmount(manifest.name)
})
