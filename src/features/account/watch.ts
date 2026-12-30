import { setTimeout as delay } from 'node:timers/promises'
import { loginResultCard } from './cards.mjs'

type Session = { jobId: string; userKey: string; channel: 'qq' | 'wx' }
type PollResult = {
  state: string
  scanned?: boolean
  message?: string
  warning?: string
  account?: { nickname?: string; userId?: string }
}
type Target = { scope: 'group' | 'c2c'; targetId: string; Platform?: string; BotId?: string }
interface LoginTask {
  engine: { pollLogin(session: Session): Promise<PollResult> }
  store: {
    getSession(userKey: string): { jobId?: string } | null
    clearSession(userKey: string): void
  }
  game: 'kog' | 'pubg' | 'val'
  session: Session
  target: Target
  signal: AbortSignal
  pushCard(target: Target, card: ReturnType<typeof loginResultCard>, signal: AbortSignal): Promise<void>
}

/** 二维码有效期 3 分钟，这里留 100 秒给用户扫，超时就结束 */
const WATCH_MS = 100_000
const INTERVAL_MS = 1_200

/**
 * 后台轮询引擎的 pollLogin，结果通过主动消息推回原会话。
 * session 里必须带 userKey —— pollLogin 靠它决定凭证存给谁。
 */
export async function watchLogin({ engine, store, game, session, target, signal, pushCard }: LoginTask) {
  const { userKey, channel } = session
  const deadline = Date.now() + WATCH_MS
  let announced = false

  const current = () => !signal.aborted && store.getSession(userKey)?.jobId === session.jobId
  // 现有三个适配器都在换票完成、调用 saveAccount 时读取 session.userKey。
  // 在该同步写入点再次核对任务，防止等待网络期间发生解绑、换码或卸载。
  const guarded = {
    ...session,
    get userKey() {
      if (!current()) throw new Error('扫码会话已失效')
      return userKey
    }
  }
  try {
    while (Date.now() < deadline) {
      if (!current()) return
      const result = await engine.pollLogin(guarded).catch((error): PollResult => ({
        state: 'error',
        message: error?.message || String(error)
      }))

      if (!current()) return
      if (result.state === 'success') {
        store.clearSession(userKey)
        const who = result.account?.nickname || result.account?.userId || ''
        await pushCard(target, loginResultCard(game, 'success', who, { channel, warning: result.warning }), signal)
        return
      }

      if (result.state === 'expired' || result.state === 'canceled' || result.state === 'error') {
        store.clearSession(userKey)
        await pushCard(target, loginResultCard(game, result.state, result.message, { channel }), signal)
        return
      }

      if (result.scanned && !announced) {
        announced = true
        try {
          await pushCard(target, loginResultCard(game, 'scanned', '', { channel }), signal)
        } catch (error) {
          if (!signal.aborted) console.warn('[game-login] 扫码提示发送失败，继续等待确认', error)
        }
      }

      if (!current()) return
      try {
        await delay(INTERVAL_MS, undefined, { signal })
      } catch (error) {
        if (!signal.aborted) throw error
        return
      }
    }

    if (!current()) return
    store.clearSession(userKey)
    await pushCard(target, loginResultCard(game, 'timeout', '', { channel }), signal)
  } finally {
    if (store.getSession(userKey)?.jobId === session.jobId) store.clearSession(userKey)
  }
}
