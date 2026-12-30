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
const { loginQrCard } = await import('../lib/game/cards.js')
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
        text: factory === 'groupMessage' ? '/腾游素材 王者' : '#腾游检查素材 王者'
      }, { IsMaster: true })
      const reply = await app.dispatch(materialEvent)
      assert.deepEqual(reply.errors, [])
      assert.equal(requests.length, 1)
      const body = requests.pop()
      assert.equal(body.media?.file_info, 'image')
      const buttons = body.keyboard.content.rows.flatMap(row => row.buttons.map(b => b.action.data))
      assert.ok(buttons.includes('/腾游安装素材 王者'))
      assert.ok(buttons.includes('/腾游卸载素材 王者'))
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
    const client = {
      groupOpenMessages: async (_, body) => {
        requests.push(body)
        return { id: 'receipt' }
      }
    }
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
    app.actions.on('media.resource.capabilities', () => ok(restricted))
    app.actions.on('media.resource.upload', ({ payload }) => {
      assert.equal(payload.params.usage, 'message')
      assert.equal(Buffer.from(payload.params.source.data, 'base64').subarray(1, 4).toString(), 'PNG')
      if (cancel) controller.abort()
      return ok(resource)
    })
    app.actions.on('media.resource.resolve', ({ payload }) => {
      assert.equal(payload.params.usage, 'message')
      return ok(resource)
    })
    app.actions.on('message.send', ({ payload }) =>
      GROUP_AT_MESSAGE_CREATE(client, payload.event, payload.params.format)
    )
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
    assert.match(requests[0].content, /\/王者帮助/)
    assert.ok(!readdirSync(root, { recursive: true }).some(file => file.endsWith('.png')))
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
      else assert.equal(body.keyboard.content.rows[0].buttons[0].action.data, '/王者战绩')
    }
  }
})
