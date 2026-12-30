import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const APP_NAME = 'alemonjs-wegame'
// 仅用于读取升级前的配置、环境变量和数据目录，不注册旧协议。
export const LEGACY_NAME = 'game-hub'

export const LEGACY_ENV_PREFIX = 'GAME_HUB_'

export function setting(key, env = process.env) {
  return env['ALEMONJS_WEGAME_' + key] || env[LEGACY_ENV_PREFIX + key]
}

export function storagePaths(dataUrl, env = process.env) {
  const root = fileURLToPath(dataUrl)
  const defaultDir = path.join(root, APP_NAME)
  const storeDir = path.resolve(setting('STORE', env) || defaultDir)
  return {
    storeDir,
    renderDir: path.resolve(setting('RENDER_DIR', env) || path.join(storeDir, 'render')),
    legacyDir: storeDir === defaultDir ? path.join(root, LEGACY_NAME) : null
  }
}
