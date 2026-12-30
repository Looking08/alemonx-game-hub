import { fileURLToPath } from 'node:url'
import path from 'node:path'

// 源码预热、开发启动和 lib 正式运行使用同一份缓存，重新编译不会清空。
const root = process.env.GAME_HUB_STORE || fileURLToPath(new URL('../../data/game-hub', import.meta.url))
export const renderDir = path.resolve(process.env.GAME_HUB_RENDER_DIR || path.join(root, 'render'))
