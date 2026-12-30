import fs from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { setting, storagePaths } from '../../../runtime/lib/settings.mjs'
import { imageMime, writeImage } from '../../game/render/image.mjs'

const root = path.join(storagePaths(new URL('../../../data/', import.meta.url)).storeDir, 'materials')
export const names = { kog: '王者荣耀', pubg: '和平精英', val: '无畏契约' }
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const official = {
  kog: /^https:\/\/game\.gtimg\.cn\/images\/yxzj\/img201606\/heroimg\/(\d+)\/\1\.jpg$/,
  pubg: /^https:\/\/imgcdn\.gp\.qq\.com\/images\/baike\/gun\/(\d+)\.png$/,
  val: /^https:\/\/cmsassets\.rgpub\.io\/sanity\/images\/[a-zA-Z0-9/?=&._-]+$/
}

function parsePack(game, { version, files }) {
  const entries = Object.entries(files)
  let size = 0
  if (Array.isArray(files) || !Number.isSafeInteger(version) || version < 1 || !entries.length || entries.length > 2000) throw Error('清单异常')
  for (const [id, item] of entries) {
    const match = official[game].exec(item.url)
    if (typeof item.url !== 'string' || !match || (game === 'val' ? !/^(map|agent)-[a-f0-9-]{36}$/.test(id) : match[1] !== id)
      || !Number.isSafeInteger(item.size) || item.size < 1 || item.size > 5 * 1024 * 1024
      || typeof item.sha !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha)) throw Error('素材信息异常')
    size += item.size
  }
  if (size > 100 * 1024 * 1024) throw Error('素材包过大')
  return { version, files, digest: hash(JSON.stringify({ version, files })) }
}

export const packs = Object.fromEntries(Object.keys(names).map(game => {
  const url = new URL('../../../runtime/data/materials/' + game + '.json', import.meta.url)
  try {
    return [game, parsePack(game, JSON.parse(fs.readFileSync(url, 'utf8')))]
  } catch {
    console.warn('[素材] 缺少有效清单', game)
    return [game, { version: 0, files: {} }]
  }
}))
const pending = new Map()
let lifetime = new AbortController()

export function openMaterials() {
  if (lifetime.signal.aborted) lifetime = new AbortController()
}

export async function closeMaterials() {
  lifetime.abort()
  await Promise.allSettled(Array.from(pending.values(), job => job.task))
  indexes.clear()
}

export const materialSignal = () => lifetime.signal

const pointer = game => path.join(root, game + '.json')
const valid = (bytes, item) => bytes?.length === item.size && imageMime(bytes) && hash(bytes) === item.sha

function current(game) {
  try {
    const { dir, digest, version } = JSON.parse(fs.readFileSync(pointer(game), 'utf8'))
    if (!new RegExp('^' + game + '-[a-zA-Z0-9]{6}$').test(dir) || !Number.isSafeInteger(version)) return {}
    return { dir: path.join(root, dir), digest, version }
  } catch (error) {
    return error.code === 'ENOENT' ? null : {}
  }
}

// 活动包保留自己的清单，插件升级或远端离线时仍能读取、检查和修复旧版本。
const indexes = new Map()
const damaged = new Map()
function installed(game, active, refresh = false) {
  if (!active?.dir) return
  if (refresh) indexes.delete(game)
  const cached = indexes.get(game)
  if (cached?.dir === active.dir && cached.pack.digest === active.digest && cached.pack.version === active.version) return cached.pack
  try {
    const pack = parsePack(game, JSON.parse(fs.readFileSync(path.join(active.dir, 'manifest.json'), 'utf8')))
    if (pack.digest !== active.digest || pack.version !== active.version) return
    indexes.set(game, { dir: active.dir, pack })
    return pack
  } catch {
    return
  }
}

async function readBounded(response, limit) {
  if (!response.ok) {
    await response.body?.cancel()
    throw Error('下载失败')
  }
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > limit) throw Error('大小异常')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

async function latest(game, local, signal) {
  const base = setting('MATERIAL_INDEX')
  if (!base) return local
  if (!base.startsWith('https://')) throw Error('清单地址异常')
  const response = await fetch(base.replace(/\/+$/, '') + '/' + game + '.json', { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
  const remote = parsePack(game, JSON.parse((await readBounded(response, 1024 * 1024)).toString()))
  if (remote.version === local.version && remote.digest !== local.digest) throw Error('同版本内容冲突')
  return remote.version > local.version ? remote : local
}

export function status(game) {
  const active = current(game)
  const local = installed(game, active, true)
  const pack = local?.version >= packs[game].version ? local : packs[game]
  const files = Object.values(pack.files)
  const state = pending.has(game) ? '处理中' : !active ? '未安装'
    : !local || damaged.get(game) === active.dir ? '需修复'
    : active.digest !== pack.digest ? '可更新' : '已安装'
  return { state, target: pack.version, version: active?.version, count: files.length, bytes: files.reduce((n, f) => n + f.size, 0) }
}

// 仅识别引擎既有的公共图片地址，玩家头像、二维码等不进入素材库。
function identify(url) {
  const hero = official.kog.exec(url)
  if (hero) return ['kog', hero[1]]
  const gun = official.pubg.exec(url)
  if (gun) return ['pubg', gun[1]]
  const local = /^local:.*[\\/](agent|map)-([a-f0-9-]+)\.jpg$/i.exec(url)
  if (local) return ['val', local[1] + '-' + local[2]]
  const remote = /^https:\/\/media\.valorant-api\.com\/(agent|map)s\/([a-f0-9-]+)\/(displayiconsmall|displayicon|splash|listviewicon)\.png$/i.exec(url)
  if (remote) return ['val', remote[1] + '-' + remote[2]]
}

// 发布包没有旧瓦图时，优先用已知 UUID 对应的 Riot 官网资源。
export function valSource(url) {
  const [game, id] = identify(url) || []
  return game === 'val' ? packs.val.files[id]?.url : undefined
}

export function materialImage(url) {
  const [game, id] = identify(url) || []
  if (!game) return
  const active = current(game)
  const item = installed(game, active)?.files[id]
  if (!item) return
  const { dir } = active
  try {
    const bytes = fs.readFileSync(path.join(dir, id))
    if (valid(bytes, item)) return bytes
  } catch {
    // 卸载、文件损坏或不可读时继续走原有图片链路。
  }
  damaged.set(game, dir)
}

async function download(game, id, item, signal) {
  const mirror = setting('MATERIAL_MIRROR')
  const urls = [item.url]
  if (mirror?.startsWith('https://')) urls.push(mirror.replace(/\/+$/, '') + '/' + game + '/' + id)
  else urls.push(item.url)
  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) })
      const bytes = await readBounded(res, item.size)
      if (valid(bytes, item)) return bytes
    } catch {
      signal.throwIfAborted()
    }
  }
  throw Error('下载或校验失败')
}

async function run(game, action, shutdown) {
  shutdown.throwIfAborted()
  const old = current(game)
  if (action === '卸载') {
    if (!old) return '未安装'
    fs.unlinkSync(pointer(game))
    damaged.delete(game)
    indexes.delete(game)
    if (old.dir) await rm(old.dir, { recursive: true, force: true })
    return '已卸载'
  }
  if (!old && action !== '安装') return '未安装'
  const local = installed(game, old, true)
  if (action === '安装' && old) return local ? '已安装，请更新或修复' : '清单异常，请修复'
  if (action === '检查' && !local) return '清单异常，请修复'
  let pack = local || packs[game]
  if (action === '安装' || action === '更新' || (action === '修复' && !local && old?.version > pack.version)) {
    const bundled = packs[game]
    if (local && local.version === bundled.version && local.digest !== bundled.digest) throw Error('同版本内容冲突')
    pack = await latest(game, pack.version > bundled.version ? pack : bundled, shutdown)
  }
  if (!pack.version || old?.version > pack.version) throw Error('清单不可用')
  if (!local && old?.version === pack.version && /^[a-f0-9]{64}$/.test(old.digest) && old.digest !== pack.digest)
    throw Error('同版本内容冲突')
  const files = Object.entries(pack.files)
  const check = action === '检查'
  await mkdir(root, { recursive: true })
  // 同版本检查通过时不重写整包。只有版本变化或发现损坏才创建暂存目录。
  let stage
  const unchanged = local?.digest === pack.digest
  let committed = false
  let missing = 0
  let cursor = 0
  const controller = new AbortController()
  const signal = AbortSignal.any([shutdown, controller.signal, AbortSignal.timeout(180000)])
  async function worker() {
    while (cursor < files.length) {
      signal.throwIfAborted()
      const [id, item] = files[cursor++]
      let bytes = old?.dir && await readFile(path.join(old.dir, id)).catch(() => null)
      if (!valid(bytes, item)) {
        missing++
        if (old?.dir && unchanged) damaged.set(game, old.dir)
        if (!stage) continue
        bytes = await download(game, id, item, signal)
      }
      if (stage) await writeFile(path.join(stage, id), bytes, { flag: 'wx' })
    }
  }
  async function scan() {
    cursor = 0
    missing = 0
    const workers = Array.from({ length: 5 }, worker)
    try {
      await Promise.all(workers)
    } catch (error) {
      controller.abort()
      await Promise.allSettled(workers)
      throw error
    }
    signal.throwIfAborted()
  }
  try {
    if (unchanged) {
      await scan()
      if (!missing) damaged.delete(game)
      if (check) return missing ? missing + ' 张异常，请修复' : files.length + ' 张完整'
      if (!missing) return action === '更新' ? '已是最新版本' : '素材完整'
    }
    stage = await mkdtemp(path.join(root, game + '-'))
    await scan()
    // 所有写入完成后才切换，同步读取期间不会看到半包。
    await writeFile(path.join(stage, 'manifest.json'), JSON.stringify(pack))
    signal.throwIfAborted()
    if (JSON.stringify(current(game)) !== JSON.stringify(old)) throw Error('活动版本已变化')
    const info = { dir: path.basename(stage), digest: pack.digest, version: pack.version }
    writeImage(pointer(game), Buffer.from(JSON.stringify(info)))
    committed = true
    damaged.delete(game)
    indexes.delete(game)
    if (old?.dir) await rm(old.dir, { recursive: true, force: true }).catch(() => console.warn('[素材] 旧版本清理失败', game))
    return '已' + action + ' · ' + missing + ' 张'
  } finally {
    if (stage && !committed) await rm(stage, { recursive: true, force: true })
  }
}

export function manage(game, action) {
  if (!Object.hasOwn(packs, game) || !['安装', '更新', '检查', '修复', '卸载'].includes(action))
    return Promise.reject(Error('未知素材操作'))
  const busy = pending.get(game)
  if (busy) return busy.action === action ? busy.task : Promise.reject(Error('素材包正在使用'))
  const signal = lifetime.signal
  const task = Promise.resolve().then(() => run(game, action, signal)).finally(() => pending.delete(game))
  pending.set(game, { action, task })
  return task
}
