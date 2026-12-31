import { setting } from '../runtime/lib/settings.mjs'
import manifest from '../package.json' with { type: 'json' }
import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBackgroundRunner, createResult, ResultCode, getConfig, useMessage } from 'alemonjs'
import { createTestApp } from 'alemonjs/testing'
import { GROUP_AT_MESSAGE_CREATE, C2C_MESSAGE_CREATE } from '../node_modules/@alemonjs/qq-bot/lib/sends.js'

const root = mkdtempSync(join(tmpdir(), 'alemonjs-wegame-delivery-'))
process.env.ALEMONJS_WEGAME_STORE = join(root, 'store')
process.env.ALEMONJS_WEGAME_RENDER_DIR = join(root, 'render')
const { default: plugin } = await import('../lib/index.js')
const { loginQrCard, loginResultCard } = await import('../lib/game/cards.js')
const { cardActions } = await import('../lib/game/buttons.js')
const { handlers, parseDetailKey } = await import('../lib/game/commands.js')
const { LOGIN_ALIAS } = await import('../lib/game/hub.js')
const { sendCard, pushCard } = await import('../lib/game/send.js')
const { openRenderer, closeRenderer } = await import('../lib/game/render/shot.js')
after(async () => {
  await closeRenderer()
  getConfig().dispose()
  rmSync(root, { recursive: true, force: true })
})

test('所有快捷指令可路由，战绩局号跟随实际行数，详情保留游戏和局号', () => {
  const model = { sections: [{ kind: 'rows', rows: Array(12) }] }
  for (const key of Object.keys(handlers)) {
    const rows = cardActions({ key, model })
    assert.ok(rows.length && rows.length <= 5)
    const seen = new Set()
    for (const row of rows) {
      assert.ok(row.length && row.length <= 5)
      assert.ok(row.map(([label]) => label).join('').length <= 8, key)
      for (const [label, command] of row) {
        assert.match(command, /^\/[^/＃#!！\s]/)
        assert.ok(label.length <= 8 && !seen.has(command))
        seen.add(command)
        const name = command.slice(1).split(' ')[0]
        assert.ok(handlers[name] || LOGIN_ALIAS[name] || parseDetailKey(name), command)
        assert.doesNotMatch(command, /解绑/)
      }
    }
  }
  const commands = card =>
    cardActions(card)
      .flat()
      .map(([, command]) => command)
  for (const name of ['王者', '和平', '瓦']) {
    const key = name + '战绩'
    for (let count = 1; count <= 13; count++) {
      const actions = commands({ key, model: { sections: [{ kind: 'rows', rows: Array(count) }] } })
      assert.deepEqual(
        actions.filter(cmd => cmd.includes('详细')),
        Array.from({ length: Math.min(count, 12) }, (_, i) => '/' + name + '详细' + (i + 1))
      )
    }
    assert.ok(!commands({ key }).includes('/' + name + '详细1'))
    const last = commands({ key: name + '详细3', match: { index: 2, total: 2 } })
    assert.ok(last.includes('/' + name + '详细1'))
    assert.ok(!last.includes('/' + name + '详细3'))
    assert.ok(!commands({ key: name + '详细12' }).includes('/' + name + '详细13'))
    assert.ok(commands({ key, loginRequired: true }).includes('/' + (name === '王者' ? '营地' : name) + '登录 QQ'))
  }
  assert.ok(commands({ key: '对局详情', arg: '瓦 2' }).includes('/瓦同场 2'))
  assert.ok(commands({ key: '瓦详细', arg: '3' }).includes('/瓦同场 3'))
})

const usage = { available: true, upload: true, scope: 'conversation' }
const restricted = {
  combinations: { image: { buttonGroup: false }, markdown: { buttonGroup: true }, text: { buttonGroup: false } },
  usages: { message: usage, markdown: { available: true, upload: true, scope: 'bot', compatibleWith: ['message'] } }
}
const ok = data => [createResult(ResultCode.Ok, 'test', data)]

test('QQ 群聊和私聊最终请求同条包含图片和键盘，明确拒绝时回退，超时不重发', async t => {
  const app = createTestApp()
  await app.mount(plugin, undefined, manifest.name)
  t.after(async () => {
    await app.unmount(manifest.name)
    await app.dispose()
  })
  let mode
  const requests = []
  const upload = async () => ({ file_info: 'image' })
  const post = async (_, body) => {
    requests.push(body)
    return { id: 'receipt' }
  }
  const client = {
    postRichMediaByGroup: upload,
    postRichMediaByUser: upload,
    groupOpenMessages: post,
    usersOpenMessages: post
  }
  app.actions.on('media.resource.capabilities', () =>
    ok(['markdown', 'quota'].includes(mode) ? restricted : { usages: { message: usage } })
  )
  app.actions.on('media.resource.resolve', ({ payload }) =>
    mode === 'quota'
      ? [{ code: ResultCode.Fail, media: { reason: 'MEDIA_QUOTA_EXCEEDED' } }]
      : ok({
          kind: 'media-resource',
          type: 'image',
          id: 'fixture',
          reference: 'https://example.invalid/menu.png',
          usage: 'markdown',
          owner: { platform: 'qq-bot', botId: payload.target.BotId ?? payload.BotId ?? 'local' }
        })
  )
  app.actions.on('message.send', ({ payload }) => {
    const {
      event,
      params: { format, replyId }
    } = payload
    assert.equal(replyId, event.MessageId)
    if (mode === 'timeout') return [{ code: ResultCode.Fail, message: 'timeout' }]
    if (mode === 'reject' && format.some(p => p.type === 'BT.group')) {
      return [{ code: ResultCode.Fail, media: { stage: 'prepare', reason: 'MESSAGE_COMBINATION_UNSUPPORTED' } }]
    }
    const route = event.name.startsWith('private.') ? C2C_MESSAGE_CREATE : GROUP_AT_MESSAGE_CREATE
    return route(client, event, format, { replyId })
  })
  app.actions.on('message.send.target', ({ payload }) => {
    const { target, params } = payload
    assert.equal(target.BotId, 'local')
    return target.scope === 'group'
      ? GROUP_AT_MESSAGE_CREATE(client, { ChannelId: target.targetId }, params.format)
      : C2C_MESSAGE_CREATE(client, { UserId: target.targetId }, params.format)
  })
  for (const factory of ['groupMessage', 'privateMessage']) {
    for (mode of ['native', 'reject', 'markdown', 'quota', 'timeout']) {
      await app.clock.advance(1100)
      const event = app.events[factory]({
        platform: 'qq-bot',
        botId: 'local',
        userId: 'u',
        groupId: 'g',
        text: '/腾游帮助'
      })
      const result = await app.dispatch(event)
      assert.deepEqual(result.errors, [])
      assert.equal(result.actions.filter(a => a.name === 'message.send').length, mode === 'reject' ? 2 : 1)
      if (mode === 'timeout') {
        assert.equal(requests.length, 0)
        continue
      }
      assert.equal(requests.length, 1, factory + mode)
      const body = requests.pop()
      if (mode === 'markdown') {
        assert.equal(body.msg_type, 2)
        assert.match(body.markdown.content, /example\.invalid/)
      } else {
        assert.equal(body.msg_type, 7)
        assert.equal(body.media.file_info, 'image')
      }
      if (mode === 'reject' || mode === 'quota') {
        assert.equal(body.keyboard, undefined)
        assert.match(body.content, /\/王者帮助/)
      } else {
        const sent = body.keyboard.content.rows.map(row => row.buttons.map(button => button.action.data))
        assert.deepEqual(sent, cardActions({ key: '腾游帮助' }).map(row => row.map(([, cmd]) => cmd)))
      }
    }
    mode = 'native'
    if (setting('TEST_CHROME')) {
      await app.clock.advance(1100)
      const materialEvent = app.events[factory]({
        platform: 'qq-bot', botId: 'local', userId: 'owner', groupId: 'g',
        text: factory === 'groupMessage' ? '/腾游素材 王者' : '/腾游检查素材 王者'
      }, { IsMaster: true })
      const reply = await app.dispatch(materialEvent)
      assert.deepEqual(reply.errors, [])
      assert.equal(requests.length, 1)
      const body = requests.pop()
      if (factory === 'groupMessage') assert.equal(body.media?.file_info, 'image')
      else {
        assert.equal(body.media, undefined)
        assert.match(body.content || body.markdown?.content, /王者荣耀.*未安装/)
      }
      const buttons = body.keyboard.content.rows.flatMap(row => row.buttons.map(b => b.action.data))
      if (factory === 'groupMessage') {
        assert.ok(buttons.includes('/腾游安装素材 王者'))
        assert.ok(buttons.includes('/腾游卸载素材 王者'))
        const actions = body.keyboard.content.rows.flatMap(row => row.buttons.map(b => b.action))
        assert.equal(actions.find(b => b.data === '/腾游卸载素材 王者').enter, false)
        assert.equal(actions.find(b => b.data === '/腾游检查素材 王者').enter, true)
      } else assert.deepEqual(buttons, ['/腾游安装素材 王者', '/腾游素材 王者'])
    }
    const group = factory === 'groupMessage'
    const event = app.events[factory]({ platform: 'qq-bot', botId: 'local', userId: 'u', groupId: 'g' })
    const result = await app.runHandler(async () => {
      const target = { scope: group ? 'group' : 'c2c', targetId: group ? 'g' : 'u', BotId: 'local', Platform: 'qq-bot' }
      const card = await handlers['王者帮助']()
      await createBackgroundRunner(() => pushCard(target, { ...card, key: '王者帮助' }))()
    }, event)
    assert.deepEqual(result.errors, [])
    assert.equal(requests.length, 1)
    const pushed = requests.pop()
    assert.equal(pushed.media.file_info, 'image')
    assert.equal(pushed.keyboard.content.rows[0].buttons[0].action.data, '/王者战绩')
  }
})

test(
  'QQ 二维码仅用会话附件，上传期间取消后不再发送，二维码不写缓存',
  {
    skip: !setting('TEST_CHROME')
  },
  async t => {
    const app = createTestApp({ timeoutMs: 80000 })
    t.after(() => app.dispose())
    openRenderer()
    const requests = []
    const post = async (_, body) => {
      requests.push(body)
      return { id: 'receipt' }
    }
    const client = { groupOpenMessages: post, usersOpenMessages: post }
    let native = false
    let cancel
    let controller
    const resource = {
      kind: 'media-resource',
      type: 'image',
      id: 'qr',
      usage: 'message',
      reference: 'private-qr',
      owner: { platform: 'qq-bot', botId: 'local' }
    }
    app.actions.on('media.resource.capabilities', () => ok(native ? { usages: { message: usage } } : restricted))
    app.actions.on('media.resource.upload', ({ payload }) => {
      assert.equal(payload.params.usage, 'message')
      assert.equal(Buffer.from(payload.params.source.data, 'base64').subarray(8, 12).toString(), 'WEBP')
      if (cancel) controller.abort()
      return ok(resource)
    })
    app.actions.on('media.resource.resolve', ({ payload }) => {
      assert.equal(payload.params.usage, 'message')
      return ok(resource)
    })
    app.actions.on('message.send', ({ payload }) => {
      const route = payload.event.name.startsWith('private.') ? C2C_MESSAGE_CREATE : GROUP_AT_MESSAGE_CREATE
      return route(client, payload.event, payload.params.format)
    })
    const cachedImages = () => readdirSync(root, { recursive: true }).filter(file => /\.(?:png|webp|jpg)$/.test(file)).sort()
    const beforeQr = cachedImages()
    for (cancel of [true, false]) {
      controller = new AbortController()
      const event = app.events.groupMessage({ platform: 'qq-bot', botId: 'local', userId: 'u', groupId: 'g' })
      const result = await app.runHandler(async e => {
        const [message] = useMessage(e)
        const qr =
          'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>')
        const card = await loginQrCard('kog', qr, '测试')
        assert.equal(await sendCard(message, card, controller.signal), !cancel)
      }, event)
      assert.deepEqual(result.errors, [])
      assert.equal(controller.signal.aborted, cancel)
      if (cancel) assert.ok(!app.calls.some(a => ['message.send', 'media.resource.resolve'].includes(a.name)))
    }
    assert.equal(requests.length, 1)
    assert.equal(requests[0].media.file_info, 'private-qr')
    assert.match(requests[0].content, /100 秒/)
    assert.match(requests[0].content, /\/营地登录 QQ/)
    native = true
    for (const factory of ['groupMessage', 'privateMessage']) {
      const event = app.events[factory]({ platform: 'qq-bot', botId: 'local', userId: 'u', groupId: 'g' })
      const qr = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>')
      const card = await loginQrCard('kog', qr, '测试')
      const result = await app.runHandler(async e => {
        const [message] = useMessage(e)
        assert.equal(await sendCard(message, card), true)
      }, event)
      assert.deepEqual(result.errors, [])
      const sent = requests.pop()
      assert.equal(sent.media.file_info, 'private-qr')
      assert.equal(sent.content.trim(), card.text)
      assert.deepEqual(sent.keyboard.content.rows[0].buttons.map(b => b.action.data), ['/营地登录 QQ', '/登录状态'])
      assert.equal(requests.length, 1)
    }
    assert.deepEqual(cachedImages(), beforeQr)
  }
)

test('后台群聊和私聊上传期间换码、额度耗尽、原生和 Markdown 键盘', async t => {
  const app = createTestApp()
  t.after(() => app.dispose())
  const requests = []
  const post = async (id, body) => {
    requests.push({ id, body })
    return { id: 'sent' }
  }
  const client = { groupOpenMessages: post, usersOpenMessages: post }
  const card = await handlers['王者帮助']()
  let mode, controller, target
  app.actions.on('media.resource.capabilities', () =>
    ok(mode === 'native' ? { usages: { message: usage } } : restricted)
  )
  app.actions.on('media.resource.upload', async ({ payload }) => {
    assert.equal(payload.target.targetId, target.targetId)
    assert.equal(payload.target.scope, target.scope)
    assert.equal(payload.BotId, 'local')
    const kind = payload.params.usage
    await Promise.resolve()
    if (mode === 'cancel') controller.abort()
    if (mode === 'quota' && kind === 'markdown')
      return [{ code: ResultCode.Fail, media: { reason: 'MEDIA_QUOTA_EXCEEDED' } }]
    return ok({
      kind: 'media-resource',
      type: 'image',
      id: 'login',
      usage: kind,
      reference: kind === 'message' ? 'login-file' : 'https://example.invalid/login.png',
      owner: { platform: 'qq-bot', botId: 'local' }
    })
  })
  app.actions.on('media.resource.resolve', ({ payload }) => ok(payload.params.image))
  app.actions.on('message.send.target', ({ payload }) => {
    const { target, params } = payload
    return target.scope === 'group'
      ? GROUP_AT_MESSAGE_CREATE(client, { ChannelId: target.targetId }, params.format)
      : C2C_MESSAGE_CREATE(client, { UserId: target.targetId }, params.format)
  })
  for (const scope of ['group', 'c2c']) {
    target = { Platform: 'qq-bot', BotId: 'local', scope, targetId: scope === 'group' ? 'g' : 'u' }
    const event = app.events[scope === 'group' ? 'groupMessage' : 'privateMessage']({
      platform: 'qq-bot',
      botId: 'local',
      userId: 'u',
      groupId: 'g'
    })
    for (mode of ['cancel', 'markdown', 'quota', 'native']) {
      controller = new AbortController()
      const result = await app.runHandler(async () => {
        await createBackgroundRunner(() =>
          pushCard(target, { ...card, game: 'kog', loginState: 'success' }, controller.signal)
        )()
      }, event)
      assert.deepEqual(result.errors, [])
      assert.equal(controller.signal.aborted, mode === 'cancel')
      assert.equal(requests.length, mode === 'cancel' ? 0 : 1, scope + mode)
      if (mode === 'cancel') continue
      const { id, body } = requests.pop()
      assert.equal(id, target.targetId)
      if (mode === 'markdown') assert.match(body.markdown.content, /login\.png/)
      else assert.equal(body.media.file_info, 'login-file')
      if (mode === 'quota') assert.match(body.content, /\/王者战绩/)
      else assert.deepEqual(body.keyboard.content.rows[0].buttons.map(b => b.action.data),
        ['/王者主页', '/王者战绩', '/登录状态'])
    }
  }
})

test('登录反馈用文本，已扫码无按钮，成功保留账号与提醒，群聊和私聊均不上传图片', async t => {
  const app = createTestApp()
  t.after(() => app.dispose())
  const requests = []
  const post = async (_, body) => {
    requests.push(body)
    return { id: 'sent' }
  }
  const client = { groupOpenMessages: post, usersOpenMessages: post }
  app.actions.on('message.send.target', ({ payload: { target, params } }) =>
    target.scope === 'group' ? GROUP_AT_MESSAGE_CREATE(client, { ChannelId: 'g' }, params.format)
      : C2C_MESSAGE_CREATE(client, { UserId: 'u' }, params.format))
  for (const scope of ['group', 'c2c']) {
    const target = { Platform: 'qq-bot', BotId: 'local', scope, targetId: scope === 'group' ? 'g' : 'u' }
    const event = app.events[scope === 'group' ? 'groupMessage' : 'privateMessage']({
      platform: 'qq-bot', botId: 'local', userId: 'u', groupId: 'g'
    })
    for (const state of ['scanned', 'success', 'expired', 'timeout', 'canceled', 'error']) {
      const card = loginResultCard('val', state, '昵称', { channel: 'qq', warning: '提醒' })
      const result = await app.runHandler(async () => {
        await createBackgroundRunner(() => pushCard(target, card, new AbortController().signal))()
      }, event)
      assert.deepEqual(result.errors, [])
      assert.equal(requests.length, 1)
      const body = requests.pop()
      assert.equal(body.media, undefined)
      assert.equal((body.content || body.markdown?.content).trim(), card.text)
      if (state === 'scanned') assert.equal(body.keyboard, undefined)
      else {
        const buttons = body.keyboard.content.rows.flatMap(row => row.buttons.map(b => b.action.data))
        if (state === 'success') {
          assert.match(card.text, /昵称\n提醒/)
          assert.deepEqual(buttons, ['/瓦面板', '/瓦战绩', '/登录状态'])
        } else assert.deepEqual(buttons, ['/瓦登录 QQ', '/瓦登录 微信'])
      }
    }
  }
  assert.ok(!app.calls.some(a => a.name === 'media.resource.upload'))
})

test('仅保留当前场景的操作，英雄名安全回填，提示不附加默认导航', () => {
  const commands = card => cardActions(card).flat().map(([, cmd]) => cmd)
  assert.deepEqual(commands({ text: '提示' }), [])
  assert.deepEqual(commands({ key: '王者主页', buttons: [] }), [])
  assert.deepEqual(commands({ key: '英雄皮肤', hero: '李白' }), ['/英雄战力 李白', '/英雄列表', '/王者帮助'])
  assert.ok(commands({ key: '英雄战力', hero: '李白' }).includes('/英雄皮肤 李白'))
  assert.ok(!commands({ key: '英雄战力', hero: '李白\n/解绑 王者' }).join().includes('解绑'))
  assert.deepEqual(commands({ key: '瓦战绩', loginRequired: true }), ['/瓦登录 微信', '/瓦登录 QQ'])
  assert.deepEqual(commands({ key: '对局' }), ['/王者详细1', '/和平详细1', '/瓦详细1'])
})

test('纯图不附带摘要，图片不可用时才发兜底正文，二维码失败不进入轮询', async t => {
  const app = createTestApp()
  t.after(() => app.dispose())
  const sent = []
  app.actions.on('message.send', ({payload}) => {
    sent.push(payload.params.format)
    return ok({ id: 'sent' })
  })
  const event = app.events.privateMessage({ platform: 'onebot', botId: 'local', userId: 'u' })
  const result = await app.runHandler(async e => {
    const [message] = useMessage(e)
    const image = (await handlers['王者帮助']()).image
    const card = { type: 'image', image, fallbackText: '仅回退时出现', buttons: [] }
    await sendCard(message, card)
    await sendCard(message, { ...card, image: null })
    const qr = await loginQrCard('kog', '', '测试')
    assert.equal(await sendCard(message, { ...qr, model: undefined }), false)
    await sendCard(message, { type: 'text', text: '用法：/王者帮助', buttons: [[['帮助','/王者帮助']]] })
  }, event)
  assert.deepEqual(result.errors, [])
  assert.deepEqual(sent.map(nodes => nodes.map(n => n.type)), [['Image'], ['Text'], ['Text'], ['Text']])
  assert.equal(sent[1][0].value, '仅回退时出现')
  assert.match(sent[2][0].value, /二维码发送失败.*\n\/营地登录 微信/)
  assert.doesNotMatch(sent[2][0].value, /100 秒|扫一扫/)
  assert.equal(sent[3][0].value, '用法：/王者帮助')
})

test('游戏帮助覆盖主要入口、主人素材入口，详情重试保留游戏和局号', () => {
  const commands = card => cardActions(card).flat().map(([, cmd]) => cmd)
  for (const [key, expected] of [
    ['王者帮助', ['英雄列表', '英雄战力', '英雄皮肤', '王者主页', '王者战绩']],
    ['和平帮助', ['和平战绩', '和平周报', '角色卡', '王牌印记', '枪械熟练度']],
    ['瓦帮助', ['瓦英雄', '瓦地图', '瓦面板', '瓦战绩', '瓦特工', '瓦枪械', '瓦同场']]
  ]) {
    const rows = cardActions({ key })
    for (const cmd of expected) assert.ok(commands({ key }).includes('/' + cmd), cmd)
    assert.equal(rows.flat().filter(([,cmd]) => cmd.endsWith('登录 QQ') || cmd.endsWith('登录 微信')).length, 2)
  }
  assert.ok(commands({ key: '腾游帮助', master: true }).includes('/腾游素材'))
  assert.ok(!commands({ key: '腾游帮助' }).includes('/腾游素材'))
  for (const arg of ['击杀', '回合', '爆头', '最远']) {
    const options = commands({ key: '瓦枪械', arg }).filter(cmd => cmd.startsWith('/瓦枪械 '))
    assert.equal(options.length, 3)
    assert.ok(!options.includes('/瓦枪械 ' + arg))
  }
  for (const [key,arg] of [['瓦详细3',''], ['无畏详情','3'], ['对局','瓦 3']])
    assert.equal(commands({ key, arg, failed: true })[0], '/瓦详细3')
})

test('OneBot 精确去重，不吞掉有相同前缀的独立操作', async () => {
  const { Format } = await import('alemonjs')
  const { addActions } = await import('../lib/game/buttons.js')
  const row = [['总览','/腾游素材'], ['王者','/腾游素材 王者']]
  const result = addActions(Format.create(), [row], true, '用法：/腾游素材 王者').value
  assert.equal(result.length, 1)
  assert.equal(result[0].value, '用法：/腾游素材 王者\n/腾游素材')
})
