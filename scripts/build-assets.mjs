import { cpSync, constants } from 'node:fs'

// LvyJS 编译代码后补齐本地封面和四张预渲染菜单，游戏引擎直接从 runtime 加载。
for (const name of ['help', 'kog', 'pubg', 'val']) {
  cpSync(`src/game/menu/img/${name}.webp`, `lib/game/menu/img/${name}.webp`, { mode: constants.COPYFILE_FICLONE })
}
cpSync('src/game/render/art', 'lib/game/render/art', { recursive: true, mode: constants.COPYFILE_FICLONE })
