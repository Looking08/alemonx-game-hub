type Job = { game: string; controller: AbortController; done: Promise<void> }

// 引擎 pollLogin 成功时会自行落库。同一用户的新任务要等旧请求结束，
// 其他用户不受影响。取消后禁止旧任务继续推送、清理新会话。
export class LoginJobs {
  private jobs = new Map<string, Job>()
  private closed = false

  open() {
    this.closed = false
  }

  cancel(user: string, game: string) {
    const job = this.jobs.get(user)
    if (job?.game === game) job.controller.abort()
  }

  async start(user: string, prepare: (signal: AbortSignal) => Promise<(() => Promise<void>) | undefined>, game = '') {
    if (this.closed) return
    const previous = this.jobs.get(user)
    previous?.controller.abort()
    const controller = new AbortController()
    const { signal } = controller
    const ready = Promise.resolve(previous?.done).then(() => {
      if (!signal.aborted) return prepare(signal)
    })
    const done = ready
      .then(
        async (watch) => {
          if (watch && !signal.aborted) await watch()
        },
        () => {
          // prepare 的错误由下方 await ready 传回指令处理器。
        }
      )
      .catch((error) => {
        if (!signal.aborted) console.error('[game-login] 轮询异常', error)
      })
      .finally(() => {
        if (this.jobs.get(user)?.controller === controller) this.jobs.delete(user)
      })
    this.jobs.set(user, { game, controller, done })
    await ready
  }

  async close() {
    this.closed = true
    const pending = [...this.jobs.values()]
    for (const job of pending) job.controller.abort()
    await Promise.all(pending.map((job) => job.done))
  }
}

export const loginJobs = new LoginJobs()
