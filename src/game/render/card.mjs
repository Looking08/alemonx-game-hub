import { artwork, esc, frame } from './themes.mjs'
import { CANVAS_W, VIEWPORT_H, columnsFor, gridColumns } from './layout.mjs'
import { iconSvg } from './icons.mjs'
import { cardStyles } from './card-styles.mjs'

const tone = value => (['win', 'lose', 'gold', 'accent', 'flat'].includes(value) ? value : '')
const size = (v, def) => (Number(v) > 0 ? Math.min(1000, Number(v)) : def)

function chips(items, hot = false) {
  return items?.length
    ? `<div class="chips ${hot ? 'hot' : ''}">${items.map(v => `<span class="chip">${esc(v)}</span>`).join('')}</div>`
    : ''
}

function metrics(stats) {
  if (!stats?.length) return ''
  return `<div class="stats" style="grid-template-columns:repeat(${columnsFor(stats.length)},minmax(0,1fr))">${stats
    .map(s => {
      const long = Array.from(String(s.value)).reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0) > 10
      return `<div class="stat"><div class="value ${long ? 'long' : ''} ${tone(s.tone)}">${esc(s.value)}</div><div class="label">${esc(s.label)}</div>${s.note ? `<div class="desc">${esc(s.note)}</div>` : ''}</div>`
    })
    .join('')}</div>`
}

// 兼容现有模型中的强调标签和状态图标，不允许其他 HTML 进入卡片。
const badges = new Set([
  '<span class="ico win">' + iconSvg('check') + '</span>',
  '<span class="ico lose">' + iconSvg('prohibit') + '</span>'
])
function rich(value) {
  const raw = String(value ?? '')
  if (badges.has(raw)) return raw
  return raw
    .split(/(<b>|<\/b>|<span class="k">|<\/span>)/)
    .map((part, i) => (i % 2 ? part : esc(part).replace(/&amp;(amp|gt|lt|quot);/g, '&$1;')))
    .join('')
}

function rows(s) {
  return `<div class="panel rows">${(s.rows || [])
    .map((r, i) => {
      const index = s.indexed === false ? '' : `<div class="idx">${String(i + 1).padStart(2, '0')}</div>`
      const avatar =
        r.game && artwork(r.game)
          ? `<img class="account" src="${artwork(r.game)}">`
          : r.icon
            ? `<div class="icon ${r.iconFit === 'contain' ? 'contain' : ''} ${['light', 'dark'].includes(r.iconPlate) ? r.iconPlate : ''}"><img src="${esc(r.icon)}"></div>`
            : ''
      const mark = r.pill || (r.me ? '我' : '')
      return `<div class="row-card ${r.me ? 'me' : ''}">${index}${avatar}<div class="body">
     <div class="main"><span class="main-text">${esc(r.main)}</span>${mark ? `<span class="pill ${tone(r.tone)}">${esc(mark)}</span>` : ''}</div>
     ${r.sub ? `<div class="sub">${esc(r.sub)}</div>` : ''}</div>${r.right ? `<div class="right">${rich(r.right)}</div>` : ''}</div>`
    })
    .join('')}</div>`
}

function block(s) {
  switch (s.kind) {
    case 'rows':
      return rows(s)
    case 'chips':
      return chips(s.chips, s.hot)
    case 'image':
      return `<div class="qr panel"><img width="${size(s.image.width, 360)}" height="${size(s.image.height, 360)}" src="${esc(s.image.src)}"></div>`
    case 'banner':
      return `<div class="banner" style="min-height:${s.src ? size(s.height, 190) : 0}px">${s.src ? `<img src="${esc(s.src)}">` : ''}${s.caption ? `<div class="banner-cap"><b>${esc(s.caption.main)}</b><span>${esc(s.caption.sub)}</span></div>` : ''}</div>`
    case 'figure':
      return `<div class="fig panel">
 ${s.src ? `<div class="pic" style="width:${size(s.size, 180)}px;height:${size(s.size, 180)}px"><img src="${esc(s.src)}"></div>` : ''}
 <div class="info">${s.big ? `<div class="big ${tone(s.tone)}">${esc(s.big)}</div>` : ''}
 ${(s.lines || []).map(v => `<div class="line">${rich(v)}</div>`).join('')}${chips(s.tags)}</div></div>`
    case 'grid':
      return `<div class="grid" style="grid-template-columns:repeat(${gridColumns(s)},minmax(0,1fr))">${(s.items || [])
        .map(
          item =>
            `<div class="tile"><div class="ph" style="aspect-ratio:1/${size(s.aspect, 1)}">${item.src ? `<img src="${esc(item.src)}">` : esc(Array.from(String(item.label || '?'))[0])}</div>
 <div class="cap">${esc(item.label)}${item.suffix ? `<i>${esc(item.suffix)}</i>` : ''}</div>
 ${item.sub ? `<div class="cap-sub">${esc(item.sub)}</div>` : ''}</div>`
        )
        .join('')}</div>`
    default:
      return ''
  }
}

export function cardHtml(model) {
  const lead =
    model.subtitle || model.tags?.length
      ? `<div class="summary panel">${esc(model.subtitle)}${chips(model.tags)}</div>`
      : ''
  const sections = (model.sections || []).filter(Boolean)
  const body = sections
    .map(s => {
      const heading =
        s.title || s.hint ? `<h2>${esc(s.title)}${s.hint ? `<small>${esc(s.hint)}</small>` : ''}</h2>` : ''
      const sectionNote = s.note ? `<aside class="note">${esc(s.note)}</aside>` : ''
      return `<section>${heading}${block(s)}${sectionNote}</section>`
    })
    .join('')
  const note = model.note ? `<aside class="note">${esc(model.note)}</aside>` : ''
  const kind = sections.some(s => s.kind === 'image') ? 'scan' : model.icon === 'warn' ? 'warn' : ''
  return {
    html: frame(model, lead + metrics(model.stats) + body + note, cardStyles, kind),
    width: CANVAS_W,
    height: VIEWPORT_H
  }
}
