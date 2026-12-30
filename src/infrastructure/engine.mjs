// src/ 与编译后的 lib/ 都从项目根目录加载同一份引擎。
const runtime = new URL('../../runtime/', import.meta.url)
const load = path => import(new URL(path, runtime).href)

export const games = {
  kog: () => load('games/kog.mjs'),
  pubg: () => load('games/pubg.mjs'),
  val: () => load('games/val.mjs')
}

export const store = () => load('lib/store.mjs')
