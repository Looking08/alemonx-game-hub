// node src/game/menu/render.mjs [help|kog|pubg|val]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { closeRenderer, renderHtmlToPng, writeImage } from '../render/shot.mjs'
import { canvasOf, level1Html, level2Html } from './html.mjs'
import { GAMES } from './data.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT_DIR = path.join(HERE, 'img')

const only = process.argv[2]
const jobs = [{ name: 'help', html: level1Html() }]
for (const game of GAMES) jobs.push({ name: game.id, html: level2Html(game) })

fs.mkdirSync(OUT_DIR, { recursive: true })
try {
  for (const { name, html } of jobs) {
    if (only && name !== only) continue
    const [width, height] = canvasOf(name)
    const image = await renderHtmlToPng(html, { width, height, format: 'png', cache: false })
    writeImage(path.join(OUT_DIR, name + '.png'), image)
    console.log(name, image.readUInt32BE(16), image.readUInt32BE(20), image.length)
  }
} finally {
  await closeRenderer()
}
