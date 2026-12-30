import { storagePaths } from '../../runtime/lib/settings.mjs'

// 源码预热、开发启动和 lib 正式运行共用同一份缓存。
export const { renderDir } = storagePaths(new URL('../../data/', import.meta.url))
