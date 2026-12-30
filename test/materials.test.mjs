import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const root = mkdtempSync(join(tmpdir(), 'wegame-materials-'))
process.env.ALEMONJS_WEGAME_STORE = root
process.env.ALEMONJS_WEGAME_MATERIAL_INDEX = 'https://index.invalid'
process.env.ALEMONJS_WEGAME_MATERIAL_MIRROR = 'https://mirror.invalid'
after(() => rmSync(root, { recursive: true, force: true }))
const { packs, manage, materialImage, status } = await import('../lib/features/materials/store.js')
const { materialCard } = await import('../lib/features/materials/card.js')
const { imgData, imgList } = await import('../lib/game/render/assets.js')
const dir = join(root, 'materials')
const pointer = game => JSON.parse(readFileSync(join(dir, game + '.json')))
const bytes = game => readFileSync('src/game/render/art/' + game + '.webp')
const hash = buf => createHash('sha256').update(buf).digest('hex')
const image = bytes('kog')
const updated = bytes('pubg')
const id = '101001'
const url = packs.pubg.files[id].url
const fixture = (version, buf) => ({ version, files: { [id]: { url, size: buf.length, sha: hash(buf) } } })

test('三个独立清单覆盖已有英雄和官网特工，枪械按业务 ID 索引', () => {
  const json = file => JSON.parse(readFileSync('runtime/data/' + file + '.json'))
  for (const { ename } of json('kog-heroes').items) assert.ok(packs.kog.files[ename])
  const { agents, maps } = json('val-assets/manifest')
  for (const uuid of Object.keys(agents)) assert.ok(packs.val.files['agent-' + uuid])
  for (const id of Object.keys(packs.val.files)) assert.ok((id.startsWith('map-') ? maps : agents)[id.split('-').slice(1).join('-')])
  for (const [id, item] of Object.entries(packs.pubg.files)) assert.ok(item.url.endsWith('/' + id + '.png'))
})

test('管理权限、参数与按钮范围，不允许无参数卸载', async () => {
  assert.match((await materialCard('腾游安装素材', '全部', false)).text, /仅机器人主人/)
  for (const arg of ['', '王者 全部', '../', 'constructor']) assert.match((await materialCard('腾游卸载素材', arg, true)).text, /请指定/)
  const card = await materialCard('腾游素材', '和平精英', true)
  assert.ok(card.buttons.flat().some(([, cmd]) => cmd === '/腾游卸载素材 和平'))
  assert.ok(card.buttons.flat().every(([, cmd]) => cmd.startsWith('/腾游')))
})

test('并发复用、拒绝冲突、增量更新、失败回退、镜像修复、卸载隔离', async t => {
  let remote = fixture(2, image)
  let payload = image
  let calls = 0
  t.mock.method(globalThis, 'fetch', async request => {
    if (request.startsWith('https://index.invalid/')) return Response.json(remote)
    calls++
    return new Response(request.startsWith('https://mirror.invalid/') ? payload : 'bad')
  })
  const first = manage('pubg', '安装')
  assert.equal(first, manage('pubg', '安装'))
  await assert.rejects(manage('pubg', '卸载'), /正在使用/)
  assert.match(await first, /已安装/)
  assert.equal(calls, 2)
  assert.deepEqual(materialImage(url), image)
  assert.equal(await imgData(url), 'data:image/webp;base64,' + image.toString('base64'))
  const old = pointer('pubg')
  assert.match(await manage('pubg', '更新'), /最新/)
  assert.equal(calls, 2)
  remote = fixture(3, updated)
  await assert.rejects(manage('pubg', '更新'), /校验失败/)
  assert.deepEqual(pointer('pubg'), old)
  assert.deepEqual(materialImage(url), image)
  payload = updated
  await manage('pubg', '更新')
  assert.equal(status('pubg').version, 3)
  assert.deepEqual(materialImage(url), updated)
  writeFileSync(join(dir, pointer('pubg').dir, id), image)
  assert.equal(materialImage(url), undefined)
  assert.match(await manage('pubg', '检查'), /1 张异常/)
  assert.equal(status('pubg').state, '需修复')
  assert.match(await manage('pubg', '修复'), /已修复/)
  assert.equal(status('pubg').state, '已安装')
  assert.match(await manage('pubg', '检查'), /完整/)
  assert.deepEqual(materialImage(url), updated)
  writeFileSync(join(dir, pointer('pubg').dir, 'manifest.json'), '{}')
  assert.match(await manage('pubg', '检查'), /清单异常/)
  assert.match(await manage('pubg', '修复'), /已修复/)
  assert.deepEqual(materialImage(url), updated)
  assert.equal(readdirSync(dir).length, 2)
  writeFileSync(join(dir, 'kog.json'), '{}')
  await manage('pubg', '卸载')
  assert.deepEqual(readdirSync(dir), ['kog.json'])
  rmSync(join(dir, 'kog.json'))
  assert.equal(status('pubg').state, '未安装')
  assert.equal(materialImage(url), undefined)
})

test('插件卸载等待下载中止和临时目录清理，重载可继续管理', async t => {
  const { openMaterials, closeMaterials } = await import('../lib/features/materials/store.js')
  const started = Promise.withResolvers()
  t.mock.method(globalThis, 'fetch', async (request, { signal }) => {
    if (request.startsWith('https://index.invalid/')) return Response.json(fixture(2, image))
    started.resolve()
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
  })
  const task = manage('pubg', '安装')
  await started.promise
  await closeMaterials()
  await assert.rejects(task, { name: 'AbortError' })
  assert.ok(!readdirSync(dir).some(name => name.startsWith('pubg')))
  openMaterials()
  assert.equal(await manage('pubg', '检查'), '未安装')
})

test('批量操作开始即保留所有目标，单包失败不影响其它包，卸载互相隔离', async t => {
  const gate = Promise.withResolvers()
  const images = {}
  const manifests = {}
  for (const [game, pack] of Object.entries(packs)) {
    const [key, file] = Object.entries(pack.files)[0]
    images[file.url] = bytes(game)
    manifests[game] = { version: 2, files: { [key]: { url: file.url, size: bytes(game).length, sha: hash(bytes(game)) } } }
  }
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.startsWith('https://index.invalid/')) {
      const game = url.split('/').pop().split('.')[0]
      if (game === 'kog') await gate.promise
      if (game === 'pubg') throw Error('offline')
      return Response.json(manifests[game])
    }
    return new Response(images[url])
  })
  const all = materialCard('腾游安装素材', '全部', true)
  await assert.rejects(manage('val', '卸载'), /正在使用/)
  gate.resolve()
  const result = await all
  assert.equal(result.type, 'text')
  assert.equal(result.model, undefined)
  assert.match(result.text, /和平精英.*安装失败/)
  assert.equal(status('pubg').state, '未安装')
  assert.equal(status('kog').state, '已安装')
  const val = pointer('val')
  await manage('kog', '卸载')
  assert.deepEqual(pointer('val'), val)
  assert.equal(await manage('val', '检查'), '1 张完整')
  await manage('val', '卸载')
  assert.deepEqual(readdirSync(dir), [])
})

test('未装包的瓦优先访问 Riot，慢请求不阻塞后续离线图片，重复 URL 只拉一次', async t => {
  const key = Object.keys(packs.val.files)[0]
  const remote = 'https://media.valorant-api.com/agents/' + key.slice(6) + '/displayicon.png'
  const gate = Promise.withResolvers()
  const calls = []
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url)
    if (url.endsWith('/slow')) await gate.promise
    return new Response(image)
  })
  const icons = await imgList([remote, remote, remote], { concurrency: 1 })
  assert.ok(icons.every(icon => icon.startsWith('data:image/webp')))
  assert.deepEqual(calls, [packs.val.files[key].url])
  const slow = 'https://example.invalid/slow'
  const out = await imgList([slow, 'local:src/game/render/art/kog.webp', remote], { concurrency: 1, timeout: 20 })
  gate.resolve()
  await imgData(slow)
  assert.deepEqual(out.map(Boolean), [false, true, true])
})

test('耗时安装先发一次进度，等待发送结束再发结果，快速检查只回复一次', { timeout: 12000 }, async t => {
  const { createTestApp } = await import('alemonjs/testing')
  const { ResultCode } = await import('alemonjs')
  const { default: plugin } = await import('../lib/index.js')
  const app = createTestApp({ timeoutMs: 10000 })
  await app.mount(plugin, undefined, 'alemonjs-wegame')
  const download = Promise.withResolvers()
  const progress = Promise.withResolvers()
  const sent = Promise.withResolvers()
  const replies = []
  t.after(async () => {
    download.resolve()
    sent.resolve()
    await app.dispose()
  })
  t.mock.method(globalThis, 'fetch', async request => {
    if (request.startsWith('https://index.invalid/')) return Response.json(fixture(2, image))
    await download.promise
    return new Response(image)
  })
  app.actions.on('message.send', async ({ payload }) => {
    const nodes = payload.params.format
    replies.push(nodes)
    if (replies.length === 1) {
      progress.resolve()
      await sent.promise
    }
    return [{ code: ResultCode.Ok, data: { id: 'receipt' } }]
  })
  const event = text => app.events.groupMessage({ platform: 'onebot', botId: 'local', userId: 'owner', groupId: 'g', text }, { IsMaster: true })
  const task = app.dispatch(event('/腾游安装素材 和平'))
  await progress.promise
  download.resolve()
  await manage('pubg', '安装')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(replies.length, 1)
  assert.equal(replies[0].length, 1)
  assert.match(replies[0][0].value, /^正在安装和平精英素材/)
  assert.doesNotMatch(replies[0][0].value, /\/腾游/)
  sent.resolve()
  assert.deepEqual((await task).errors, [])
  assert.equal(replies.length, 2)
  assert.match(replies[1][0].value, /已安装.*1 张/)
  assert.match(replies[1][0].value, /\/腾游检查素材 和平/)
  await app.clock.advance(1100)
  assert.deepEqual((await app.dispatch(event('/腾游检查素材 和平'))).errors, [])
  assert.equal(replies.length, 3)
  assert.match(replies[2][0].value, /1 张完整/)
  await app.unmount('alemonjs-wegame')
})
