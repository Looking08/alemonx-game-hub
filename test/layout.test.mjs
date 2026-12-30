import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

test('源码和编译产物共用根目录引擎，默认账号目录独立于构建目录', async () => {
  // 此文件由 node --test 放在独立进程中，只检查路径，不读写实际用户数据。
  const { LEGACY_ENV_PREFIX } = await import('../runtime/lib/settings.mjs')
  delete process.env[LEGACY_ENV_PREFIX + 'STORE']
  delete process.env.ALEMONJS_WEGAME_STORE
  const source = await import('../src/infrastructure/engine.mjs')
  const built = await import('../lib/infrastructure/engine.js')
  const store = await import('../runtime/lib/store.mjs')
  assert.equal(await source.store(), store)
  assert.equal(await built.store(), store)
  assert.equal(resolve(store.storeDir), fileURLToPath(new URL('../data/alemonjs-wegame', import.meta.url)))
  for (const game of ['kog', 'pubg', 'val']) {
    const engine = await import(`../runtime/games/${game}.mjs`)
    assert.equal(await source.games[game](), engine)
    assert.equal(await built.games[game](), engine)
  }
})
