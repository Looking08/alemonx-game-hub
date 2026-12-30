import { DISPLAY_NAME, HELP_COMMAND } from '../brand.mjs'
import { imageMime } from './image.mjs'
import { readFileSync } from 'node:fs'
import { iconSvg, GAME_ICONS, iconOfEmoji } from './icons.mjs'

const series = {
  kog: ['王者荣耀', 'HONOR OF KINGS'],
  pubg: ['和平精英', 'GAME FOR PEACE'],
  val: ['无畏契约', 'VALORANT'],
  common: [DISPLAY_NAME, 'TENCENT GAMES']
}
const images = new Map()
export function artwork(id) {
  if (id === 'common' || !Object.hasOwn(series, id)) return ''
  if (!images.has(id)) {
    try {
      const bytes = readFileSync(new URL('./art/' + id + '.webp', import.meta.url))
      if (imageMime(bytes) !== 'image/webp') return ''
      images.set(id, 'data:image/webp;base64,' + bytes.toString('base64'))
    } catch {
      return ''
    }
  }
  return images.get(id)
}

export const esc = value =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
export const themeOf = key => (Object.hasOwn(series, key) ? key : 'common')

// 通用卡片使用矢量手柄，按键、高光及轨道无需从外部加载。
const consoleArt = `<svg class="console" viewBox="0 0 380 230">
  <defs><linearGradient id="shell" x2=".6" y2="1"><stop stop-color="#fff"/><stop offset=".67" stop-color="#d3edff"/><stop offset="1" stop-color="#64a3ff"/></linearGradient></defs>
  <g fill="none" stroke="#a1fbff" stroke-opacity=".38"><circle cx="205" cy="120" r="108"/><circle cx="205" cy="120" r="131" stroke-dasharray="4 7"/><ellipse cx="205" cy="120" rx="180" ry="62" transform="rotate(-24 205 120)"/></g>
  <g transform="translate(82 60) rotate(-15 115 60)">
    <path d="M60 0 Q24 -2 13 47L1 108 Q-6 161 37 143L77 111H154L191 143 Q237 162 227 103L213 42Q204 -2 166 0Z" transform="translate(0 12)" fill="#103aac" stroke="#65b1ff" stroke-width="3"/>
    <path d="M60 0 Q24 -2 13 47L1 108 Q-6 161 37 143L77 111H154L191 143 Q237 162 227 103L213 42Q204 -2 166 0Z" fill="url(#shell)" stroke="#fff" stroke-width="3"/>
    <path stroke="#143c99" stroke-width="15" stroke-linecap="round" d="M38 49h41M59 28v42"/>
    <circle cx="170" cy="30" r="10" fill="#1a56e3"/><circle cx="190" cy="50" r="10" fill="#ff5366"/><circle cx="150" cy="50" r="10" fill="#009ec7"/><circle cx="170" cy="70" r="10" fill="#ffba2f"/>
    <path d="M102 25h23" stroke="#4782e7" stroke-width="6" stroke-linecap="round"/>
    <g stroke="#86b7fe" stroke-width="5" fill="#24498f"><circle cx="88" cy="88" r="16"/><circle cx="140" cy="88" r="16"/></g>
  </g>
  <path fill="#89ffec" d="M64 36l4 13 13 4-13 4-4 13-4-13-13-4 13-4zM344 110l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"/>
</svg>`

export function scene(id) {
  const src = artwork(id)
  return src ? `<img class="scene" src="${src}">` : ''
}

export function cover(model) {
  const id = themeOf(model.theme)
  const [name, brand] = series[id]
  const title = String(model.title || name)
  const icon = model.icon || iconOfEmoji(model.emoji) || GAME_ICONS[id]
  const size = title.length > 12 ? 36 : title.length > 8 ? 44 : 56
  return `<header class="hero">
    ${id === 'common' ? consoleArt : scene(id)}
    <div class="copy"><div class="eyebrow">${iconSvg(icon)}${esc(model.eyebrow || name)}</div>
    <h1 style="font-size:${size}px">${esc(title)}</h1>
    <div class="serial">${brand}</div></div>
  </header>`
}

export function frame(model, content, css = '', type = '') {
  const id = themeOf(model.theme)
  const brand = id === 'common' ? DISPLAY_NAME : `${DISPLAY_NAME} · ${series[id][0]}`
  const note = String(model.footer || '')
  const footer = type.includes('menu') && !note.includes(HELP_COMMAND) ? [note, HELP_COMMAND].filter(Boolean).join('　') : note
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(model.title)}</title><style>${base}${css}</style></head>
 <body><div class="page ${id} ${type} ${model.mode === 'dark' ? 'dark' : ''}">
 ${cover(model)}<main>${content}</main>
 <footer><strong>${esc(model.footerLeft || brand)}</strong><span>${esc(footer)}</span></footer></div></body></html>`
}

const base = `
*{margin:0;padding:0;box-sizing:border-box}
body{width:840px;font:22px/1.45 "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.page{--base:#eaf1fc;--paper:#fff;--ink:#122744;--sub:#526681;--rule:#d1def2;--tint:#dfedff;--accent:#1559ca;--key:#68f5ff;--shadow:#102854;--r:20px;--good:#047760;--bad:#c13240;--gold:#a36905;--display:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif;color:var(--ink);background:var(--base);display:flow-root}
.kog{--base:#f6efe1;--paper:#fffbf2;--ink:#232d47;--sub:#72644e;--rule:#ddc8a2;--tint:#f4e5c5;--accent:#915519;--key:#ffdf98;--shadow:#111b38;--r:12px;--display:"Songti SC","STSong","Noto Serif CJK SC",serif;background:radial-gradient(ellipse at top,#fffdfa,transparent 850px),repeating-linear-gradient(45deg,#aa802c09 0 1px,transparent 1px 13px),var(--base)}
.pubg{--base:#1a231f;--paper:#29332e;--ink:#fffcec;--sub:#c4ccba;--rule:#48544a;--tint:#394333;--accent:#ffcb59;--key:#ffce58;--shadow:#111912;--r:3px;background:linear-gradient(#bde1b60a 1px,transparent 1px),linear-gradient(90deg,#bde1b60a 1px,transparent 1px),var(--base);background-size:36px 36px}
.val{--base:#0d1823;--paper:#192938;--ink:#fff9ee;--sub:#b2c6d6;--rule:#314657;--tint:#203949;--accent:#ff606a;--key:#ff505d;--shadow:#0b1623;--r:0px;background:radial-gradient(ellipse at 110% 300px,#203546,transparent 580px),var(--base)}
.dark:is(.kog,.common){--base:#101d34;--paper:#192c47;--ink:#fafbff;--sub:#c0cddd;--rule:#40516d;--tint:#253c5d;--accent:var(--key);background:var(--base)}
.pubg,.val,.dark{--good:#63e6bf;--bad:#ff7880;--gold:#ffcf72}
.hero{position:relative;isolation:isolate;display:flex;align-items:center;min-height:256px;padding:38px 36px 48px;overflow:hidden;color:white;background:var(--shadow)}
.scene,.hero:after,.poster:after{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.hero:after,.poster:after{content:'';z-index:-1;background:linear-gradient(90deg,var(--shadow) 0%,color-mix(in srgb,var(--shadow) 90%,transparent) 24%,transparent 68%),linear-gradient(0deg,#0004,transparent 34%)}
.common .hero{background:linear-gradient(118deg,#092458,#1350c4 55%,#319af5)}
.common .hero:after{background:repeating-linear-gradient(-55deg,#ffffff06 0 2px,transparent 2px 20px)}
.console{position:absolute;width:380px;right:0;top:50%;transform:translateY(-50%);z-index:-1}
.copy{width:58%;text-shadow:0 2px 6px #0004}
.eyebrow,.serial{display:flex;align-items:center;gap:12px}
.eyebrow{color:var(--key);font-weight:700;letter-spacing:1px;font-size:22px}
.eyebrow svg{width:29px;height:29px;flex:none}
h1{font-family:var(--display);line-height:1.16;letter-spacing:1px;margin:15px 0 7px;padding-bottom:10px;font-weight:900}
.serial{font:bold 15px Arial,sans-serif;letter-spacing:4px;color:#ffffffd6}
.serial:before{content:"";height:3px;width:35px;background:var(--key)}
.kog .hero{box-shadow:inset 0 -5px #ccac70}
.kog .serial:before{height:9px;width:9px;transform:rotate(45deg)}
.pubg .hero{border-bottom:7px solid var(--key)}
.pubg .hero:before{content:'';position:absolute;right:20px;bottom:20px;width:90px;height:19px;background:repeating-linear-gradient(115deg,var(--key) 0 9px,transparent 9px 16px)}
.val .hero{clip-path:polygon(0 0,100% 0,100% 92%,62% 92%,59% 100%,0 100%)}
.val h1{transform:skew(-7deg)}
.val .serial:before{width:52px;height:11px;background:repeating-linear-gradient(115deg,var(--key) 0 9px,transparent 9px 15px)}
main{position:relative;padding:0 28px;display:grid;gap:24px;grid-template-columns:minmax(0,1fr);margin-top:24px}
.common main,.kog main{margin-top:-22px}
.panel{background:var(--paper);border:1px solid var(--rule);border-radius:var(--r)}
.common .panel{box-shadow:0 5px 16px #17447d0b}
.kog .panel{outline:1px solid var(--rule);outline-offset:-6px}
.val .panel,.val .item{clip-path:polygon(0 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%)}
h2{display:flex;align-items:center;gap:12px;line-height:1.35;font-family:var(--display);font-weight:800;font-size:28px;margin:0 0 14px}
h2:before{content:'';width:8px;height:25px;border-radius:3px;background:var(--accent);flex:none}
h2:after{content:'';background:var(--rule);height:1px;flex:1;min-width:16px}
h2 small{order:3;max-width:59%;color:var(--sub);font:500 20px/1.3 "PingFang SC",sans-serif;text-align:right}
.kog h2:before{width:14px;height:14px;transform:rotate(45deg);background:#c29952;outline:1px solid #c29952;outline-offset:3px;border-radius:0;margin:0 5px}
.pubg h2:before{width:26px;height:21px;background:repeating-linear-gradient(-62deg,var(--accent) 0 6px,transparent 6px 10px)}
.val h2:before{width:20px;transform:skew(-24deg);border-radius:0;margin-left:6px}
footer{margin:28px;padding:19px 2px 0;display:flex;align-items:center;justify-content:space-between;gap:20px;border-top:1px solid var(--rule);color:var(--sub);font-size:18px}
footer strong{color:var(--accent);letter-spacing:1px;max-width:50%}
footer span{text-align:right}
`
