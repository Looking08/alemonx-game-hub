import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function directory(dir) {
  const stat = fs.lstatSync(dir, { throwIfNoEntry: false })
  if (!stat) return false
  if (!stat.isDirectory()) throw new Error('账号迁移要求数据目录为真实目录，请通过 ALEMONJS_WEGAME_STORE 指定已有目录')
  return true
}

// 迁移绝不能把读取异常当成空账号库，也不把 JSON 解析异常中的凭证打印到日志。
function read(dir, name) {
  const file = path.join(dir, name)
  const stat = fs.lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return undefined
  if (!stat.isFile()) throw new Error('无法迁移非普通文件 ' + name)
  const raw = fs.readFileSync(file, 'utf8')
  try {
    const value = JSON.parse(raw)
    if (isRecord(value)) return value
  } catch {}
  throw new Error('无法迁移无效的 ' + name + '，请检查数据文件')
}

function accounts(dir) {
  const data = read(dir, 'accounts.json')
  if (!data) return {}
  if (data.version === 2 && isRecord(data.users) && Object.values(data.users).every(isRecord)) return data.users
  if (Object.hasOwn(data, 'users') || (data.version !== undefined && data.version !== 1))
    throw new Error('无法迁移未知版本的账号文件')
  const games = Object.entries(data).filter(([key, value]) => !key.startsWith('_') && isRecord(value))
  return games.length ? { owner: Object.fromEntries(games) } : {}
}

function sessions(dir) {
  const all = read(dir, 'sessions.json')
  if (all) return all
  const single = read(dir, 'session.json')
  return single ? { owner: { ...single, userKey: 'owner' } } : {}
}

function write(dir, name, value) {
  const temp = path.join(dir, name + '.' + randomUUID() + '.tmp')
  try {
    fs.writeFileSync(temp, JSON.stringify(value, null, 2), { flag: 'wx', mode: 0o600 })
    fs.renameSync(temp, path.join(dir, name))
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

// 只在默认路径升级。锁内重查，避免并发启动时在迁移完成前写入新账号。
export function migrateStore({ storeDir, legacyDir }) {
  if (!legacyDir || !directory(legacyDir)) return
  const lock = storeDir + '.migrating'
  fs.mkdirSync(lock, { mode: 0o700 })
  try {
    if (!directory(legacyDir)) return
    if (!directory(storeDir)) {
      accounts(legacyDir)
      sessions(legacyDir)
      fs.renameSync(legacyDir, storeDir)
      return
    }

    // 新目录可能已因预热缓存而存在。预先校验双方，再按用户、游戏补缺，重试不会覆盖新凭证。
    const oldUsers = accounts(legacyDir)
    const users = accounts(storeDir)
    const oldSessions = sessions(legacyDir)
    const current = sessions(storeDir)
    const merged = new Map(Object.entries(users))
    for (const [key, games] of Object.entries(oldUsers)) {
      merged.set(key, { ...games, ...merged.get(key) })
    }
    if (Object.keys(oldUsers).length)
      write(storeDir, 'accounts.json', { version: 2, users: Object.fromEntries(merged) })
    if (Object.keys(oldSessions).length) write(storeDir, 'sessions.json', { ...oldSessions, ...current })
    // 全部落盘后再归档，保留原始文件和冲突项。以后解绑的账号不会在重启时再次导入。
    fs.renameSync(legacyDir, storeDir + '.backup-' + randomUUID())
  } finally {
    fs.rmdirSync(lock)
  }
}
