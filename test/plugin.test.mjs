import { setting } from '../runtime/lib/settings.mjs'
import manifest from '../package.json' with { type: 'json' }
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createTestApp } from 'alemonjs/testing'
import { Expose, ResultCode } from 'alemonjs'

const root = mkdtempSync(join(tmpdir(), 'alemonjs-wegame-test-'))
process.env.ALEMONJS_WEGAME_STORE = join(root, 'store')
process.env.ALEMONJS_WEGAME_RENDER_DIR = join(root, 'render')
after(() => rmSync(root, { recursive: true, force: true }))

const { default: plugin } = await import('../lib/index.js')
const { games, store, LOGIN_ALIAS, loginCommandOf, userKeyOf, targetOf } = await import('../lib/game/hub.js')
const { handlers, resolveHandler, parseDetailKey } = await import('../lib/game/query.js')
const { LoginJobs } = await import('../lib/features/account/jobs.js')
const { watchLogin } = await import('../lib/features/account/watch.js')
const { statusCard } = await import('../lib/game/cards.js')
const db = await store()

test('原引擎和指令别名均可加载', async () => {
  for (const name of ['kog', 'pubg', 'val']) {
    const engine = await games[name]()
    assert.equal(engine.meta.id, name)
    assert.equal(typeof engine.startLogin, 'function')
    assert.equal(typeof engine.pollLogin, 'function')
  }
  assert.equal(Object.keys(LOGIN_ALIAS).length, 20)
  for (const key of Object.keys(LOGIN_ALIAS)) {
    const { game, channel } = loginCommandOf(key)
    assert.ok(games[game])
    assert.equal(channel, key.includes('QQ') ? 'qq' : key.includes('微信') ? 'wx' : '')
  }
  assert.equal(Object.keys(handlers).length, 31)
  for (const [game, prefixes] of Object.entries({
    kog: ['王者', '王者荣耀'],
    pubg: ['和平', '和平精英'],
    val: ['瓦', '无畏', '无畏契约', '掌瓦']
  })) {
    for (const prefix of prefixes)
      for (const word of ['详情', '详细'])
        for (let i = 0; i <= 12; i++) {
          const key = prefix + word + (i || '')
          assert.deepEqual(parseDetailKey(key), { game, index: String(i || '') })
          assert.equal(typeof resolveHandler(key), 'function')
        }
  }
  assert.equal(resolveHandler('瓦详细ABC'), null)
  assert.equal(userKeyOf({ current: { UserId: '42' } }), 'qq:42')
  assert.deepEqual(targetOf({ GuildId: '99', UserId: '42' }), { scope: 'group', targetId: '99' })
  assert.deepEqual(targetOf({ UserId: '42' }), { scope: 'c2c', targetId: '42' })
})

test('从机器人根目录启动时，其他插件可通过 main 调用腾讯游戏', async t => {
  const app = createTestApp()
  t.after(async () => {
    await app.unmount()
    await app.dispose()
  })
  await app.mount(plugin)
  const event = app.events.privateMessage({ platform: 'onebot', botId: 'local', userId: '42', text: '/腾游帮助' })
  const result = await app.invoke(event, () => Expose.create().call('alemonjs-wegame', 'main', 'get_help', {}), 'caller')
  assert.deepEqual(result.errors, [])
  assert.ok(result.value.ok, result.value.error?.message)
  assert.match(result.value.data.text, /腾讯游戏.*\/腾游帮助/)
})

test('真实 AlemonJS 路由、菜单图片、跨插件状态与本人解绑', async (t) => {
  const app = createTestApp()
  app.actions.on('message.send', () => [{ code: ResultCode.Ok, data: { id: 'receipt' } }])
  t.after(async () => {
    await app.unmount(manifest.name)
    await app.dispose()
  })
  await app.mount(plugin, undefined, manifest.name)
  const event = (text, id, privateChat = false) =>
    (privateChat ? app.events.privateMessage : app.events.groupMessage)(
      {},
      { Platform: 'onebot', BotId: 'bot', UserId: id, ChannelId: 'room', MessageId: text, MessageText: text }
    )
  for (const prefix of ['#', '＃', '!', '！', '／', '+', '*', '¥', '￥', '']) {
    const result = await app.dispatch(event(prefix + '腾游帮助', 'legacy-' + prefix))
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.messages, [])
  }
  for (const [idx, text] of [
    '/腾游帮助', '/游戏帮助', '/游戏帮助 王者', '/腾游帮助 王者',
    '/王者帮助',
    '/和平帮助',
    '/瓦帮助',
    '其他插件'
  ].entries()) {
    const result = await app.dispatch(event(text, String(idx + 1), idx % 2 === 1))
    if (text !== '其他插件') {
      const outgoing = app.calls.at(-1).request.payload.params.format
      const commands = outgoing.find(node => node.type === 'Text')?.value || ''
      assert.match(commands, /\/腾游帮助/, text)
      assert.doesNotMatch(commands, /游戏中心|游戏帮助/, text)
      if (text.endsWith(' 王者')) assert.match(commands, /\/王者战绩/, text)
    }
    assert.deepEqual(result.errors, [])
    assert.deepEqual(
      result.messages.flatMap((m) => m.nodes.map((n) => n.type)),
      text === '其他插件' ? [] : ['Image', 'Text'],
      text
    )
  }
  const [provider] = plugin.callback.register().expose.getConfigs()
  assert.equal(manifest.name, 'alemonjs-wegame')
  assert.equal(provider.name, 'alemonjs-wegame')
  assert.equal(provider.displayName, '腾讯游戏')
  assert.equal(provider.entryCommand, '/腾游帮助')
  assert.equal(Object.keys(provider.actions).length, 22)
  assert.equal(provider.actions.unbind.effect, 'write')
  for (const key of ['owner', 'qq:42', 'qq:43'])
    db.saveAccount('kog', { nickname: key, token: 'never-send', channel: 'qq' }, key)
  const call = async (action, input = {}) => {
    const result = await app.invoke(
      event(action, '42'),
      () => Expose.create().call('alemonjs-wegame', manifest.name, action, input),
      'caller'
    )
    assert.deepEqual(result.errors, [])
    assert.ok(result.value.ok, result.value.error?.message)
    return result.value.data
  }
  const help = await call('get_help')
  assert.match(help.text, /腾讯游戏/)
  assert.match(help.text, /\/腾游帮助/)
  assert.doesNotMatch(help.text, /游戏中心|游戏帮助/)
  const status = await call('get_status')
  assert.equal(status.logged, 1)
  assert.equal(status.games[0].nickname, 'qq:42')
  assert.ok(!JSON.stringify(status).includes('never-send'))
  assert.match((await statusCard('qq:42')).text, /1 \/ 3/)
  const { unbindCard } = await import('../lib/game/cards.js')
  const select = await unbindCard('qq:42', '')
  assert.deepEqual(select.buttons, [[['王者', '/解绑 王者', false]]])
  const invalid = await app.dispatch(event('/解绑 王者 和平', '42'))
  assert.deepEqual(invalid.errors, [])
  const selection = app.calls.at(-1).request.payload.params.format
  assert.equal(selection[0].type, 'Text')
  assert.match(selection[0].value, /一次选择一个游戏/)
  assert.equal((await call('get_status')).logged, 1)
  await call('unbind', { game: 'kog' })
  assert.equal((await call('get_status')).logged, 0)
  assert.ok(db.getAccount('kog', 'qq:43'))
  assert.ok(db.getAccount('kog', 'owner'))
})

test('同账号等待上轮完成，跨账号独立，卸载中断轮询且允许重新挂载', async () => {
  const jobs = new LoginJobs()
  const gate = Promise.withResolvers()
  const order = []
  await jobs.start('A', async (signal) => async () => {
    await gate.promise
    assert.ok(signal.aborted)
    order.push('旧')
  })
  const next = jobs.start('A', async () => {
    order.push('新')
  })
  await jobs.start('B', async (signal) => async () => {
    order.push('并发')
    await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))
    order.push('停止')
  })
  assert.deepEqual(order, ['并发'])
  gate.resolve()
  await next
  await jobs.close()
  await jobs.start('A', async () => assert.fail())
  jobs.open()
  await jobs.start('A', async () => {
    order.push('重载')
  })
  await jobs.close()
  assert.deepEqual(order, ['并发', '旧', '新', '停止', '重载'])
})

test('扫码成功推送，过期任务不得清理或通知新会话', async () => {
  const ctx = { userKey: 'qq:88', target: { scope: 'group', targetId: '9' }, channel: 'qq' }
  const session = { userKey: ctx.userKey, channel: ctx.channel, game: 'kog', jobId: 'first' }
  const push = []
  const watch = (pollLogin) =>
    watchLogin({
      engine: { pollLogin },
      store: db,
      game: 'kog',
      session,
      target: ctx.target,
      signal: new AbortController().signal,
      pushCard: async (target, card) => {
        push.push([target, card.text])
      }
    })
  db.saveSession(session)
  await watch(async () => {
    db.saveSession({ ...session, jobId: 'second' })
    return { state: 'expired' }
  })
  assert.equal(db.getSession(ctx.userKey).jobId, 'second')
  assert.deepEqual(push, [])
  db.saveSession(session)
  await watch(async () => ({ state: 'success', account: { nickname: '玩家' } }))
  assert.equal(db.getSession(ctx.userKey), null)
  assert.equal(push.length, 1)
  assert.deepEqual(push[0][0], ctx.target)
  assert.match(push[0][1], /成功/)
})

test('三游戏双通道登录，二维码回复和独立后台推送', { skip: !setting('TEST_CHROME') }, async (t) => {
  const app = createTestApp({ timeoutMs: 80000 })
  const original = { ...games }
  t.after(async () => {
    await app.unmount(manifest.name)
    await app.dispose()
    Object.assign(games, original)
  })
  for (const action of ['message.send', 'message.send.channel', 'message.send.user']) {
    app.actions.on(action, () => [{ code: ResultCode.Ok, data: { id: 'receipt' } }])
  }
  await app.mount(plugin, undefined, manifest.name)
  const cases = [
    ['kog', '/王者登录', 'wx'],
    ['kog', '/王者QQ登录', 'qq'],
    ['pubg', '/和平登录 微信', 'wx'],
    ['pubg', '/和平登录 QQ', 'qq'],
    ['val', '/瓦登录', 'wx'],
    ['val', '/掌瓦QQ登录', 'qq']
  ]
  for (const [i, [game, text, channel]] of cases.entries()) {
    const user = String(i + 350)
    const key = 'qq:' + user
    const recorded = []
    const qr =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><rect width="90" height="90" fill="grey"/></svg>'
      )
    games[game] = async () => ({
      async startLogin({ channel }) {
        recorded.push(channel)
        return { session: { game }, qr, appName: game }
      },
      async pollLogin(session) {
        recorded.push(session.userKey)
        const account = db.saveAccount(game, { channel, nickname: '测试' }, session.userKey)
        return { state: 'success', account }
      }
    })
    const count = app.calls.length
    const privateChat = i % 2 === 1
    const event = (privateChat ? app.events.privateMessage : app.events.groupMessage)(
      {},
      {
        Platform: 'onebot',
        UserId: user,
        ChannelId: '66',
        GuildId: privateChat ? '' : '66',
        BotId: '1',
        MessageId: String(i + 1),
        MessageText: text
      }
    )
    const result = await app.dispatch(event)
    assert.deepEqual(result.errors, [])
    assert.equal(result.messages[0]?.nodes[0]?.type, 'Image')
    const end = Date.now() + 30000
    while (app.calls.length < count + 2 && Date.now() < end) {
      await new Promise((resolve) => setTimeout(resolve, 30))
    }
    assert.deepEqual(recorded, [channel, key])
    assert.equal(db.getAccount(game, key).channel, channel)
    assert.equal(db.getSession(key), null)
    const actions = app.calls.slice(count)
    assert.deepEqual(
      actions.map((a) => a.name),
      ['message.send', privateChat ? 'message.send.user' : 'message.send.channel']
    )
    const { payload } = actions[1].request
    assert.equal(privateChat ? payload.UserId : payload.ChannelId, privateChat ? user : '66')
    assert.deepEqual(payload.params.format.map(node => node.type), ['Text'])
    assert.match(payload.params.format[0].value, /登录成功/)
    assert.match(payload.params.format[0].value, /\/登录状态/)
    assert.match(actions[0].request.payload.params.format[1].value, /100 秒/)
  }
})

test('全部查询及三种连写详情返回卡片或菜单，并传递正确的用户和局号', async (t) => {
  const owner = 'qq:101'
  const calls = []
  const original = { ...games }
  t.after(() => Object.assign(games, original))
  for (const id of Object.keys(games)) {
    games[id] = async () =>
      new Proxy(
        {},
        {
          get(_, method) {
            if (method === 'then') return undefined
            return async (...args) => {
              calls.push([id, method, ...args])
              return {
                count: 0,
                items: [],
                teams: [],
                players: [],
                myPlayers: [],
                enemyPlayers: [],
                badges: [],
                members: [],
                totals: {},
                hero: { name: '测试' },
                skins: [],
                profile: {},
                stats: {},
                battles: [],
                weapons: [],
                agents: [],
                matches: [],
                list: []
              }
            }
          }
        }
      )
  }
  const { cardHtml } = await import('../lib/game/render/card.js')
  for (const key of [...Object.keys(handlers), '瓦详细12', '王者详情3', '和平详细1']) {
    const arg = key === '解绑' ? '' : key === '对局' ? '瓦 1' : '1'
    const card = await resolveHandler(key, arg)(arg, owner)
    assert.ok(card.image || (card.model && card.text) || (card.type === 'text' && card.text), key)
    assert.doesNotMatch(card.text, /游戏中心|游戏帮助|alemonjs-wegame/i, key)
    if (card.model) {
      const footer = cardHtml(card.model).html.match(/<footer>(.*?)<\/footer>/s)?.[1] || ''
      assert.match(footer, /腾讯游戏/, key)
      assert.doesNotMatch(footer, /\/腾游帮助/, key)
    }
  }
  assert.deepEqual(calls.slice(-3), [
    ['val', 'matchDetail', owner, '12'],
    ['kog', 'battleDetail', owner, '3'],
    ['pubg', 'battleDetail', owner, '1']
  ])
  if (!setting('TEST_CHROME')) return
  // 使用同一组引擎替身，继续走路由、JSXP 和真实消息构造，避免只检查到卡片模型。
  const app = createTestApp({ timeoutMs: 80000 })
  await app.mount(plugin, undefined, manifest.name)
  t.after(async () => {
    await app.unmount(manifest.name)
    await app.dispose()
  })
  app.actions.on('media.resource.capabilities', () => [{
    code: ResultCode.Ok, data: { usages: { message: { available: true, upload: true, scope: 'conversation' } } }
  }])
  app.actions.on('message.send', () => [{code: ResultCode.Ok, data: {id:'sent'}}])
  const commands = [...Object.keys(handlers), '瓦详细12', '王者详情3', '和平详细1', 'help', 'ping', '状态', 'hello']
  for (const [index, key] of commands.entries()) {
    await app.clock.advance(1100)
    const factory = index % 2 ? 'privateMessage' : 'groupMessage'
    const text = '/' + key + (key === '对局' ? ' 瓦 1' : '')
    const event = app.events[factory]({ platform:'qq-bot', botId:'local', userId:'101', groupId:'g', text })
    const result = await app.dispatch(event)
    assert.deepEqual(result.errors, [], key)
    assert.equal(result.messages.length, 1, key)
    const plain = ['ping', 'hello', '状态'].includes(key)
    const image = ['腾游帮助','游戏帮助','王者帮助','和平帮助','瓦帮助','登录状态','对局','王者主页','王者对局详情','角色卡','和平战绩详情','瓦面板','瓦对局详情','瓦同场','瓦详细12','王者详情3','和平详细1'].includes(key)
    const expected = plain ? ['Text'] : [image ? 'Image' : 'Text', 'BT.group']
    assert.deepEqual(result.messages[0].nodes.map(n => n.type), expected, key)
  }
  // 通过真实派发核对前缀剥离、别名、多个参数和发送到引擎的局号。
  for (const prefix of ['/']) {
    for (const factory of ['groupMessage', 'privateMessage']) {
      for (const [command, index] of [['无畏契约详情2', '2'], ['瓦详细 3', '3'], ['对局详情 瓦 4', '4']]) {
        await app.clock.advance(1100)
        const text = prefix + command
        const before = calls.length
        const event = app.events[factory]({ platform:'qq-bot', botId:'local', userId:'101', groupId:'g', text })
        const result = await app.dispatch(event)
        assert.deepEqual(result.errors, [], text)
        assert.deepEqual(calls.slice(before), [['val','matchDetail',owner,index]], text)
        assert.equal(result.messages.length, 1, text)
        assert.deepEqual(result.messages[0].nodes.map(n => n.type), ['Image','BT.group'], text)
      }
    }
  }
})

test('Expose 按调用方应用名授权，卸载后旧提供者不可用', async t => {
  const app = createTestApp()
  t.after(() => app.dispose())
  await app.mount(plugin, undefined, manifest.name)
  const event = app.events.privateMessage({ platform: 'onebot', botId: 'local', userId: '203', text: '/腾游帮助' })
  const query = async caller => {
    const result = await app.invoke(event, () => Expose.create().call('alemonjs-wegame', manifest.name, 'get_status', {}), caller)
    assert.deepEqual(result.errors, [])
    return result.value
  }
  const { currentUser } = await import('../lib/expose/shared.js')
  const anonymous = await app.invoke(event, () => {
    assert.throws(() => currentUser({}), /无插件身份/)
  }, 'consumer')
  assert.deepEqual(anonymous.errors, [])
  const { LEGACY_NAME } = await import('../runtime/lib/settings.mjs')
  app.configure({ [LEGACY_NAME]: { expose: { enabled: false } } })
  assert.equal((await query('consumer')).error.code, 'FORBIDDEN')
  app.configure({
    [LEGACY_NAME]: { expose: { allowed_callers: ['consumer'] } },
    'alemonjs-wegame': { expose: { enabled: true } }
  })
  assert.equal((await query('other')).error.code, 'FORBIDDEN')
  assert.equal((await query('consumer')).ok, true)
  app.configure({ 'alemonjs-wegame': { expose: { allowed_callers: ['consumer'] } } })
  assert.equal((await query('consumer')).ok, true)
  assert.equal((await query(manifest.name)).error.code, 'FORBIDDEN')
  app.configure({ 'alemonjs-wegame': { expose: { allowed_callers: [] } } })
  assert.equal((await query('consumer')).error.code, 'FORBIDDEN')
  app.configure({})
  await app.unmount(manifest.name)
  assert.equal((await query('consumer')).ok, false)
  await app.mount(plugin, undefined, manifest.name)
  assert.equal((await query('consumer')).ok, true)
  await app.unmount(manifest.name)
})
