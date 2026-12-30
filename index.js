import { existsSync } from 'node:fs'
import { start } from 'alemonjs'

// 直接运行 node index.js 时可能还没有执行过 yarn build。
// AlemonJS 将 execArgv 传给加载插件的子进程，与 yarn dev 使用同一加载器。
if (existsSync(new URL('./lib/index.js', import.meta.url))) {
  start('lib/index.js')
} else {
  process.execArgv.push('--import', 'tsx')
  start('src/index.ts')
}
