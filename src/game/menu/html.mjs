import { DISPLAY_NAME, HELP_COMMAND } from '../brand.mjs'
import { commandText } from '../args.mjs'
import { COMMON, GAMES, TIPS } from './data.mjs'
import { iconSvg } from '../render/icons.mjs'
import { scene, esc, frame } from '../render/themes.mjs'
import { CANVAS_W, VIEWPORT_H } from '../render/layout.mjs'

export function canvasOf() {
  return [CANVAS_W, VIEWPORT_H]
}

const styles = `
.menu .hero{min-height:253px}
.menu .copy h1{font-size:63px!important}
.hub main{gap:18px}
.poster{position:relative;overflow:hidden;isolation:isolate;border-radius:20px;display:grid;align-content:center;gap:13px;min-height:225px;padding:23px 28px;color:white;box-shadow:0 5px 15px #0c225523}
.poster:after{background:linear-gradient(90deg,var(--shadow),color-mix(in srgb,var(--shadow) 85%,transparent) 35%,transparent 70%),linear-gradient(0deg,#060e20cc,transparent 60%)}
.poster h3{font-size:40px;line-height:1.2;font-family:var(--display);display:flex;align-items:center;gap:16px}
.poster h3 span{font:600 18px "PingFang SC",sans-serif;color:#fff;opacity:.86}
.poster .stamp{position:absolute;right:17px;top:16px;color:#fff;background:#050b1ea6;border:1px solid #fff5;border-radius:8px;padding:4px 11px;font:bold 18px monospace}
.poster .links{display:flex;gap:10px;align-items:center}
.links b,.links i{border-radius:7px;font:700 22px/1.5 "PingFang SC",sans-serif;padding:3px 12px}
.links b{color:#162136;background:var(--key)}
.val .links b{color:white;background:#de3046}
.links i{color:white;background:#0e1627aa;border:1px solid #ffffff66;font-size:20px}
.commands{display:grid;gap:3px;font-weight:600;text-shadow:0 1px 6px #000;font-size:19px}
.commands span{margin-right:14px;color:var(--key);font-weight:800}
.commands p{display:flex;align-items:center;gap:13px;flex-wrap:wrap}
.commands em{font-style:normal}
.common-tools{display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;padding:18px 22px;color:var(--accent);font-weight:700;font-size:22px}
.hub .tips{display:grid;gap:5px;color:var(--sub);font-size:19px;margin:0 6px}
.menu .login{display:grid;grid-template-columns:auto 1fr 1fr;align-items:center;padding:19px 22px;gap:14px}
.login strong{display:flex;align-items:center;gap:10px;font-size:24px}
.login svg{width:29px;color:var(--accent)}
.login b{display:flex;align-items:center;justify-content:center;gap:11px;background:var(--tint);padding:10px 4px;border-radius:7px;font-size:23px}
.login b:before{content:'';width:13px;height:13px;border-radius:50%;background:#16c887}
.login .qq:before{background:#319eff}
.entries{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.item{padding:18px 20px;display:flex;flex-direction:column;gap:7px;justify-content:center}
.item:last-child:nth-child(odd){grid-column:1/-1;flex-direction:row;justify-content:start;align-items:center;gap:25px}
.item b{font-size:25px;color:var(--accent);display:flex;align-items:center;gap:12px;line-height:1.35;flex:none}
.item b svg{width:31px;height:31px}
.item p{color:var(--sub);font-size:20px}
.item.special{background:var(--tint);border-color:var(--accent)}
.item.special b{font-size:29px}
.menu .hint{color:var(--sub);font-size:20px;line-height:1.65}
.kog .item b{color:#824c15}
.pubg .item{border:0;border-left:5px solid #73806a}
.pubg .special{border-color:var(--key);background:var(--key)}
.pubg .special b,.pubg .special p{color:#1d271f}
.val .item b{color:#fff}
.val .item svg{color:var(--key)}
.val .special{background:#ce3046;border:0}
.val .special :is(p,svg){color:white}
`

export function level1Html() {
  const list = (label, items) =>
    items.length ? `<p><span>${label}</span>${items.map(q => `<em>${esc(commandText(q.cmd))}</em>`).join('')}</p>` : ''
  const posters = GAMES.map(
    (g, i) => `<section class="poster ${g.id}">
    ${scene(g.id)}
    <div class="stamp">0${i + 1}</div>
    <h3>${g.name}<span>${g.source}</span></h3>
    <div class="links"><b>${esc(commandText(g.help))}</b><i>${esc(commandText(g.login[0]))}</i></div>
    <div class="commands">${list('免登录', g.publicQueries)}${list('登录后', g.privateQueries)}</div>
    </section>`
  ).join('')
  const tools = `<div class="common-tools panel"><span>${COMMON.title}</span>${COMMON.items.map(q => `<span>${esc(commandText(q.cmd))}</span>`).join('')}</div>
  <div class="tips">${TIPS.map(t => `<div>${t}</div>`).join('')}</div>`
  return frame(
    { title: DISPLAY_NAME, eyebrow: '指令导航', icon: 'gamepad', footer: '微信 / QQ 双通道登录' },
    posters + tools,
    styles,
    'menu hub'
  )
}

const icons = {
  英雄列表: 'folder',
  英雄皮肤: 'crown',
  英雄战力: 'chart',
  王者主页: 'crown',
  王者战绩: 'chart',
  角色卡: 'parachute',
  和平战绩: 'chart',
  枪械熟练度: 'crosshair',
  王牌印记: 'crown',
  和平周报: 'folder',
  瓦英雄: 'gamepad',
  瓦地图: 'folder',
  瓦面板: 'chart',
  瓦战绩: 'pulse',
  瓦枪械: 'crosshair',
  瓦同场: 'eye',
  瓦特工: 'gamepad'
}

function group(title, items, hint = '') {
  if (!items.length) return ''
  return `<section><h2>${title}<small>${hint}</small></h2><div class="entries">${items
    .map(
      q =>
        `<div class="item panel ${q.hero ? 'special' : ''}"><b>${iconSvg(icons[q.cmd] || 'crosshair')}${esc(commandText(q.sample || q.cmd))}</b><p>${esc(q.desc)}</p></div>`
    )
    .join('')}</div></section>`
}

export function level2Html(game) {
  const login = `<div class="login panel"><strong>${iconSvg('key')}扫码登录</strong>${game.channels.map(c => `<b class="${c.key}">${esc(commandText(c.cmd))}</b>`).join('')}</div>`
  const queries =
    group('公开查询', game.publicQueries, '无需登录') +
    group(
      '我的战绩',
      game.privateQueries.filter(q => !q.hero),
      '登录后可查'
    )
  const details = group(
    '对局详情',
    game.privateQueries.filter(q => q.hero),
    '最近 1–12 局'
  )
  const tips = `<div class="hint">发送「${esc(commandText(game.detailWord + '2'))}」查看倒数第二局，末尾数字可替换。<br>默认微信扫码，QQ 登录请在指令后加 QQ。</div>`
  return frame(
    { theme: game.id, title: game.name, eyebrow: game.source + ' · 指令手册', footer: `${HELP_COMMAND}　 /登录状态` },
    login + queries + details + tips,
    styles,
    'menu'
  )
}
