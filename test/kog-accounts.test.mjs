import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = mkdtempSync(join(tmpdir(), 'alemonjs-wegame-kog-'))
process.env.ALEMONJS_WEGAME_STORE = root
after(() => rmSync(root, { recursive: true, force: true }))

// 保留实际游戏适配器、上游 API 和账号库，只替换进程内的 HTTP 出口。
const requests = []
globalThis.fetch = async (url, { headers, body }) => {
  const target = JSON.parse(body)
  const path = new URL(url).pathname
  requests.push([path, headers.userid, target.friendUserId || target.targetUserId])
  await new Promise((resolve) => setImmediate(resolve))
  return Response.json({ returnCode: 0, data: { list: [{ gameSeq: '1' }] } })
}

const db = await import('../runtime/lib/store.mjs')
const { authStore } = await import('../runtime/lib/authstore.mjs')
const { logger } = await import('../runtime/lib/shim.mjs')
logger.debug = () => {}
const kog = await import('../runtime/games/kog.mjs')
const account = (id) => ({
  userId: id,
  userKey: 'fixture-key',
  encodeRes: 'fixture-encoded',
  gameRoleId: 'role-' + id,
  token: 'fixture-' + id
})

test('王者主页、战绩、详情按消息用户取凭证，不使用旧账号或其他用户的登录态', async () => {
  db.saveAccount('kog', account('legacy'), 'owner')
  db.saveAccount('kog', account('101'), 'qq:11')
  db.saveAccount('kog', account('202'), 'qq:22')
  await Promise.all([kog.profile(undefined, 'qq:11'), kog.matches(undefined, 'qq:22'), kog.battleDetail('qq:11', '1')])
  assert.deepEqual(requests, [
    ['/game/koh/profile', '101', 'role-101'],
    ['/game/morebattlelist', '202', 'role-202'],
    ['/game/morebattlelist', '101', 'role-101'],
    ['/game/battledetail', '101', 'role-101']
  ])
  assert.equal(db.getAccount('kog'), null)
  assert.deepEqual(authStore.getAuthCandidates('101'), [])
  await assert.rejects(kog.profile(undefined, 'qq:33'), /尚未登录/)
  assert.equal(requests.length, 4)
})

test('失败计数只影响对应账号，重复报告、解绑及重新登录后的迟到回调不回写', () => {
  const user = 'qq:44'
  const other = 'qq:55'
  const candidate = (key) => authStore.getAuthCandidates('301', { requesterBotUserId: key })[0]
  for (const key of [user, other]) db.saveAccount('kog', account('301'), key)
  const first = candidate(user)
  first.record(false)
  first.record(false)
  assert.equal(db.getAccount('kog', user).authFailures, 1)
  candidate(user).record(true)
  assert.equal(db.getAccount('kog', user).authFailures, 0)
  for (let i = 0; i < 3; i++) candidate(user).record(false)
  assert.equal(candidate(user), undefined)
  assert.ok(candidate(other))
  const pending = candidate(other)
  db.dropAccount('kog', other)
  pending.record(false)
  assert.equal(db.getAccount('kog', other), null)
  db.saveAccount('kog', account('302'), user)
  const stale = candidate(user)
  db.saveAccount('kog', account('303'), user)
  stale.record(false)
  assert.equal(db.getAccount('kog', user).authFailures, undefined)
  assert.equal(candidate(user).auth.userId, '303')
})
