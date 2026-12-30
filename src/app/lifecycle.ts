import { openMaterials, closeMaterials } from '../features/materials/store.mjs'
import { store } from '../infrastructure/engine.mjs'
import { openRenderer, closeRenderer, warmRenderer } from '../game/render/shot.mjs'
import { invalidateReplies } from '../features/account/replies.mjs'
import { loginJobs } from '../features/account/jobs'

let timer: NodeJS.Timeout | undefined
let warming: ReturnType<typeof warmRenderer> | undefined

export const lifecycle = {
  async onCreated() {
    const db = await store()
    db.prepareStore()
    openMaterials()
    openRenderer()
    loginJobs.open()
    clearTimeout(timer)
    timer = setTimeout(() => {
      warming = warmRenderer()
    }, 2000)
    timer.unref()
  },
  async onDispose() {
    invalidateReplies()
    clearTimeout(timer)
    const stopping = Promise.all([closeMaterials(), loginJobs.close(), warming, closeRenderer()])
    warming = undefined
    await stopping
  }
}
