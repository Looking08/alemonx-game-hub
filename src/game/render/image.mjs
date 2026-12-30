import fs from 'node:fs'
import { randomUUID } from 'node:crypto'

// CDN 可能以 200 返回 HTML，或没有扩展名。检查格式和结束标记，不根据 URL 猜格式。
const png = Buffer.from('89504e470d0a1a0a', 'hex')
const end = Buffer.from('0000000049454e44ae426082', 'hex')
export function imageMime(bytes) {
  if (!bytes || bytes.length < 14) return ''
  if (bytes.length >= 45 && bytes.subarray(0, 8).equals(png) && bytes.subarray(-12).equals(end)) return 'image/png'
  if (bytes.readUInt16BE(0) === 0xffd8 && bytes[2] === 0xff && bytes.readUInt16BE(bytes.length - 2) === 0xffd9)
    return 'image/jpeg'
  if (
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP' &&
    bytes.readUInt32LE(4) + 8 === bytes.length
  )
    return 'image/webp'
  if (/^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6)) && bytes.at(-1) === 0x3b) return 'image/gif'
  if (bytes.length >= 24 && bytes.toString('ascii', 4, 12) === 'ftypavif') return 'image/avif'
  return ''
}

// 开发进程、构建产物和预热脚本共享目录。仅在图片完整写入后替换，避免读到半张图。
export function writeImage(file, image) {
  const temporary = file + '.' + randomUUID() + '.tmp'
  try {
    fs.writeFileSync(temporary, image, { flag: 'wx' })
    fs.renameSync(temporary, file)
  } catch (error) {
    if (error.code !== 'EEXIST') fs.rmSync(temporary, { force: true })
    throw error
  }
}
