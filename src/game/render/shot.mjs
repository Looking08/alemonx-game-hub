import fs from 'node:fs'
import path from 'node:path'
import { imageMime, writeImage } from './image.mjs'
export { writeImage } from './image.mjs'
import { createHash } from 'node:crypto'
import { Playwright } from 'jsxp'
import { renderDir } from '../../infrastructure/render-dir.mjs'

const CACHE_DIR = path.join(renderDir, 'cache')
const SCALE = 2
const MAX_CACHE = 300
const IDLE_MS = 5 * 60_000
const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
].filter(Boolean)

// 使用独立的 JSXP 实例，预热、出图、空闲回收和停机共用同一队列。
const launch = {
  executablePath: CHROME_CANDIDATES.find(bin => fs.existsSync(bin)),
  timeout: 30_000,
  args: ['--disable-dev-shm-usage', '--hide-scrollbars', '--disable-background-networking']
}
let renderer = new Playwright(launch)
let idleTimer = null
let closed = false

// 队列只等待当前实例。启动/截图卡住、请求取消时立即隔离，迟到的启动结果只关闭旧实例。
async function withBrowser(run, timeout = 40000, signal) {
  signal?.throwIfAborted()
  const active = renderer
  let timer, cancel
  const task = (async () => {
    if (!(await active.isStart())) throw new Error('JSXP 启动失败，请检查 CHROME_BIN')
    if (active !== renderer) {
      await active.close()
      return
    }
    signal?.throwIfAborted()
    return run(active)
  })()
  try {
    const deadline = new Promise((_, reject) => {
      const stop = reason => {
        if (active !== renderer) return
        renderer = new Playwright(launch)
        reject(reason)
        void active.close().catch(() => {})
      }
      timer = setTimeout(() => stop(new Error('JSXP 渲染超时')), timeout)
      cancel = () => stop(signal.reason)
      signal?.addEventListener('abort', cancel, { once: true })
    })
    return await Promise.race([task, deadline])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

async function dropBrowser() {
  clearTimeout(idleTimer)
  await renderer.close()
}

function touchIdle() {
  clearTimeout(idleTimer)
  if (closed) return
  idleTimer = setTimeout(() => {
    const timer = idleTimer
    enqueue(() => {
      if (timer === idleTimer) return dropBrowser()
    })
  }, IDLE_MS)
  idleTimer.unref?.()
}

let lastTrim = 0
function trimCache() {
  if (Date.now() - lastTrim < 60_000) return
  lastTrim = Date.now()
  try {
    const files = fs
      .readdirSync(CACHE_DIR)
      .filter(name => name.endsWith('.png') || name.endsWith('.jpg'))
      .map(name => {
        const file = path.join(CACHE_DIR, name)
        return { file, mtime: fs.statSync(file).mtimeMs }
      })
      .sort((a, b) => a.mtime - b.mtime)
    const extra = files.length - MAX_CACHE
    for (let i = 0; i < extra; i += 1) fs.rmSync(files[i].file, { force: true })
  } catch {
    // 清理失败不影响出图
  }
}

let chain = Promise.resolve()
function enqueue(task) {
  const run = chain.then(task, task)
  chain = run.catch(() => {})
  return run
}

function renderFrame(html, options, timeout, signal) {
  return withBrowser(active => active.render(html, options), timeout, signal)
}

// 普通图片用 JPEG，菜单和二维码用无损 PNG。登录二维码禁止落盘。
export function renderHtmlToPng(
  html,
  { width, height, format = 'jpeg', quality = 88, cache = true, signal, timeout = 40000 } = {}
) {
  if (closed) return Promise.reject(new Error('渲染器已停止'))
  return enqueue(async () => {
    signal?.throwIfAborted()
    let file
    if (cache) {
      const key = createHash('sha256')
        .update(`jsxp:${width}x${height}@${SCALE}:${format}:${quality}:${html}`)
        .digest('hex')
      file = path.join(CACHE_DIR, key + (format === 'png' ? '.png' : '.jpg'))
      try {
        const hit = fs.readFileSync(file)
        // 旧版本可能在写入过程中被中断。缺少文件尾标记时重新渲染。
        if (imageMime(hit) === 'image/' + format) return hit
      } catch {
        /* 未命中 */
      }
    }

    try {
      const image = await renderFrame(
        html,
        {
          selector: 'body',
          screenshot: format === 'png' ? { type: 'png' } : { type: 'jpeg', quality },
          playwright: {
            context: { viewport: { width, height }, deviceScaleFactor: SCALE },
            waitForFonts: true,
            retryOnBrowserError: false
          }
        },
        timeout,
        signal
      )
      signal?.throwIfAborted()
      if (!image?.length) throw new Error('JSXP 渲染出空图')
      if (file) {
        try {
          fs.mkdirSync(CACHE_DIR, { recursive: true })
          writeImage(file, image)
          trimCache()
        } catch (error) {
          console.warn('[render] 缓存写入失败', error.code)
        }
      }
      return image
    } finally {
      touchIdle()
    }
  })
}

/** 进程退出前收尾，避免留下孤儿 Chrome */
export function openRenderer() {
  closed = false
}

export function closeRenderer() {
  closed = true
  clearTimeout(idleTimer)
  return enqueue(dropBrowser)
}

/**
 * 后台把浏览器先拉起来。启动时调一次，用户第一条指令就不用等那 8~19 秒的冷启动。
 * 失败无所谓，真渲染时会再试。
 */
export function warmRenderer() {
  if (closed) return Promise.resolve(null)
  return enqueue(() => withBrowser(active => active.browser))
    .then(browser => {
      touchIdle()
      return browser
    })
    .catch(() => null)
}
