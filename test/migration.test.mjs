import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  copyFileSync,
  realpathSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { APP_NAME, LEGACY_ENV_PREFIX, storagePaths } from '../runtime/lib/settings.mjs'
import { migrateStore } from '../runtime/lib/migrate.mjs'

const oldStoreKey = LEGACY_ENV_PREFIX + 'STORE'
delete process.env[oldStoreKey]
delete process.env.ALEMONJS_WEGAME_STORE

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'alemonjs-wegame-migrate-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const data = join(root, 'data')
  const paths = storagePaths(pathToFileURL(data), {})
  const lib = join(root, 'runtime/lib')
  mkdirSync(lib, { recursive: true })
  for (const file of ['settings.mjs', 'migrate.mjs', 'store.mjs']) {
    copyFileSync(new URL('../runtime/lib/' + file, import.meta.url), join(lib, file))
  }
  let run = 0
  const load = () => import(pathToFileURL(join(lib, 'store.mjs')).href + '?run=' + ++run)
  const put = (dir, file, value) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, file), JSON.stringify(value), { mode: 0o600 })
  }
  return { ...paths, data, paths, put, load }
}

test('旧版默认目录整体迁移，账号和会话按原字节保留，解绑后重启不会恢复', async t => {
  const { legacyDir, storeDir, put, load } = fixture(t)
  const accounts = { version: 2, users: { 'qq:1': { kog: { nickname: '甲' } }, 'qq:2': { val: { nickname: '乙' } } } }
  put(legacyDir, 'accounts.json', accounts)
  put(legacyDir, 'sessions.json', { 'qq:1': { game: 'kog' } })
  put(join(legacyDir, 'render'), 'sample.json', {})
  const store = await load()
  store.prepareStore()
  assert.equal(store.storeDir, storeDir)
  assert.ok(!existsSync(legacyDir))
  assert.equal(readFileSync(join(storeDir, 'accounts.json'), 'utf8'), JSON.stringify(accounts))
  assert.ok(existsSync(join(storeDir, 'render/sample.json')))
  assert.equal(store.getSession('qq:1').game, 'kog')
  store.dropAccount('kog', 'qq:1')
  const next = await load()
  assert.equal(next.getAccount('kog', 'qq:1'), null)
  assert.equal(next.getAccount('val', 'qq:2').nickname, '乙')
})

test('双目录按用户和游戏补缺，保留新凭证、旧版 owner、会话和原始备份', async t => {
  const { data, legacyDir, storeDir, put, load } = fixture(t)
  const old = { version: 2, users: { 'qq:1': { val: { id: 1 }, kog: { id: 2 } }, 'qq:2': { pubg: { id: 3 } } } }
  put(legacyDir, 'accounts.json', old)
  put(legacyDir, 'sessions.json', { 'qq:1': { game: 'val' }, 'qq:2': { game: 'pubg' } })
  put(storeDir, 'accounts.json', { version: 2, users: { 'qq:1': { val: { id: 4 } }, owner: { kog: { id: 5 } } } })
  put(storeDir, 'sessions.json', { 'qq:1': { game: 'kog' } })
  const store = await load()
  assert.deepEqual(store.listAccounts('qq:1'), { val: { id: 4 }, kog: { id: 2 } })
  assert.equal(store.getAccount('pubg', 'qq:2').id, 3)
  assert.equal(store.getAccount('kog', 'owner').id, 5)
  assert.equal(store.getSession('qq:1').game, 'kog')
  assert.equal(store.getSession('qq:2').game, 'pubg')
  const backups = readdirSync(data).filter(name => name.startsWith(APP_NAME + '.backup-'))
  assert.equal(backups.length, 1)
  assert.equal(readFileSync(join(data, backups[0], 'accounts.json'), 'utf8'), JSON.stringify(old))
  store.dropAccount('pubg', 'qq:2')
  assert.equal((await load()).getAccount('pubg', 'qq:2'), null)
})

test('新目录只有缓存时兼容旧单人账号和单会话，不绑定给聊天用户', async t => {
  const { legacyDir, storeDir, put, load } = fixture(t)
  put(legacyDir, 'accounts.json', { kog: { id: 1 } })
  put(legacyDir, 'session.json', { game: 'kog' })
  put(join(storeDir, 'render'), 'test.json', {})
  const store = await load()
  assert.equal(store.getAccount('kog', 'owner').id, 1)
  assert.equal(store.getAccount('kog', 'qq:1'), null)
  assert.equal(store.getSession('owner').game, 'kog')
  assert.ok(existsSync(join(storeDir, 'render/test.json')))
})

test('损坏文件或迁移锁阻止写入，旧数据维持原样', t => {
  const { legacyDir, storeDir, paths, put } = fixture(t)
  put(legacyDir, 'accounts.json', { kog: { id: 1 } })
  mkdirSync(storeDir + '.migrating')
  assert.throws(() => migrateStore(paths), { code: 'EEXIST' })
  rmSync(storeDir + '.migrating', { recursive: true })
  put(storeDir, 'accounts.json', { val: { id: 2 } })
  writeFileSync(join(legacyDir, 'sessions.json'), '{')
  assert.throws(() => migrateStore(paths), /sessions.json/)
  assert.equal(readFileSync(join(legacyDir, 'accounts.json'), 'utf8'), '{"kog":{"id":1}}')
  assert.equal(readFileSync(join(storeDir, 'accounts.json'), 'utf8'), '{"val":{"id":2}}')
})

test('新环境变量优先，显式存储位置不会搬迁默认账号库', t => {
  const { data, legacyDir, put } = fixture(t)
  put(legacyDir, 'accounts.json', {})
  const env = { [oldStoreKey]: join(data, 'external') }
  assert.equal(storagePaths(pathToFileURL(data), env).storeDir, env[oldStoreKey])
  env.ALEMONJS_WEGAME_STORE = join(data, 'custom')
  const paths = storagePaths(pathToFileURL(data), env)
  assert.equal(paths.storeDir, env.ALEMONJS_WEGAME_STORE)
  assert.equal(paths.renderDir, join(paths.storeDir, 'render'))
  migrateStore(paths)
  assert.ok(existsSync(join(legacyDir, 'accounts.json')))
})
