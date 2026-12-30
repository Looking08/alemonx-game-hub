import { games } from '../../game/hub.mjs'
import { imgData, imgList } from '../../game/render/assets.mjs'
import { ACCENT, ICON, fit, esc, pct, dec, toneOf, PILL_TEXT, fmtPercent } from '../../presentation/format.mjs'

/* ---------------- 无畏契约 ---------------- */

export async function valAgentsCard(keyword) {
  const val = await games.val()
  const { count, items } = await val.agents()
  const kw = String(keyword || '').trim()
  const hit = kw ? items.filter((item) => item.name.includes(kw) || (item.role || '').includes(kw)) : items

  if (!hit.length) {
    return {
      model: {
        eyebrow: '无畏契约 · 特工',
        title: `没有匹配「${kw}」的特工`,
        accent: ACCENT.val,
        theme: 'val',
        icon: ICON.val,
        note: '发「/瓦英雄」看全部特工。',
        footer: '/瓦英雄'
      },
      text: `没有匹配「${kw}」的特工。`
    }
  }

  // valorant-api 的图标国内基本连不上，所以头像用掌瓦 CDN 的 agent_id 大图（离线快照里没有就退化成文字瓷砖）
  const icons = await imgList(hit.map((item) => item.icon || ''))

  return {
    model: {
      eyebrow: '无畏契约 · 特工',
      title: kw ? `匹配「${kw}」` : `全部 ${count} 位特工`,
      subtitle: kw ? `命中 ${hit.length} 位` : '发「/瓦特工」看你的特工熟练度',
      accent: ACCENT.val,
      theme: 'val',
      icon: ICON.val,
      sections: [
        {
          title: '特工图鉴',
          kind: 'grid',
          columns: 5,
          aspect: 1,
          items: hit.map((item, i) => ({ src: icons[i], label: item.name, sub: item.role || '' }))
        }
      ],
      footer: '/瓦英雄'
    },
    text: `【无畏特工】共 ${hit.length} 位：${hit.map((item) => item.name).join('、')}`
  }
}

/**
 * 瓦地图：登录了就用「我的地图数据」（带 minimap 图 + 胜率 / K/D），
 * 没登录就退回公开名单 —— 公开源在国内拿不到地图图，别硬凑一堆空瓷砖。
 */
export async function valMapsCard(userKey) {
  const val = await games.val()

  try {
    const data = await val.mapsPerf(userKey)
    if (data.count) {
      const icons = await imgList(data.items.map((item) => item.icon))
      return {
        model: {
          eyebrow: '无畏契约 · 地图数据',
          title: `本赛季打过 ${data.count} 张图`,
          subtitle: [data.nickname, data.seasonName].filter(Boolean).join(' · '),
          accent: ACCENT.val,
          theme: 'val',
          icon: ICON.val,
          sections: [
            {
              title: '地图熟练度',
              hint: '按场次排序',
              kind: 'grid',
              columns: 4,
              aspect: 1,
              items: data.items.map((item, i) => ({
                src: icons[i],
                label: item.name,
                sub: `胜率 ${pct(item.winRate, 1)} · KD ${dec(item.kd, 2)}`
              }))
            }
          ],
          footer: '/瓦地图'
        },
        text: `【无畏地图数据】${data.items.map((item) => `${item.name} ${item.winRate}%`).join('、')}`
      }
    }
  } catch {
    // 没登录 / 接口异常都走下面的公开名单
  }

  const { count, items } = await val.maps()
  const names = items.map((item) => item.name).filter(Boolean)
  const distinct = names.filter((name, i) => names.indexOf(name) === i)
  // 地图原画是预先生成的本地图，可以放心做成网格
  // 「斗牛 / 靶场 / 基础训练」是靶场类地图，不算正式地图，公开名单里剔掉
  const JUNK_MAP = /斗牛|靶场|基础训练|训练场/
  const seen = new Set()
  const picked = []
  for (const item of items) {
    if (!item.name || seen.has(item.name) || JUNK_MAP.test(item.name)) continue
    seen.add(item.name)
    picked.push(item)
  }
  // 并发出图；没烘到本地的那几张会拿远程 splash，超时就当没图，不拖累整张卡
  const icons = await imgList(picked.map((item) => item.icon))
  const tiles = picked.map((item, i) => ({ src: icons[i], label: item.name }))

  if (tiles.length) {
    return {
      model: {
        eyebrow: '无畏契约 · 地图',
        title: `全部 ${tiles.length} 张地图`,
        subtitle: '登录后发「/瓦地图」看每张图的胜率与 KD',
        accent: ACCENT.val,
        theme: 'val',
        icon: ICON.val,
        sections: [{ title: '地图一览', kind: 'grid', columns: 4, aspect: 0.5625, items: tiles }],
        footer: '/瓦地图'
      },
      text: `【无畏地图】共 ${count} 张：${distinct.join('、')}`
    }
  }

  return {
    model: {
      eyebrow: '无畏契约 · 地图',
      title: `全部 ${distinct.length} 张地图`,
      subtitle: '登录后发「/瓦地图」看每张图的胜率与 KD',
      accent: ACCENT.val,
      theme: 'val',
      icon: ICON.val,
      sections: [{ kind: 'chips', chips: distinct }],
      footer: '/瓦地图'
    },
    text: `【无畏地图】共 ${count} 张：${distinct.join('、')}`
  }
}

/* ---------------- 瓦：对局详情 / 同场 / 枪械 / 特工 ---------------- */

/** 记分板 → 队伍分组行；icon 用特工头像，right 放 ACS */
function teamRows(players, team) {
  return players
    .filter((player) => player.team === team)
    .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))
}

async function playerRows(players, { detail = false } = {}) {
  const icons = await imgList(players.map((player) => player.agentIcon))
  return players.map((player, i) => ({
    icon: icons[i],
    main: [player.agent || '未知特工', player.name].filter(Boolean).join(' · '),
    sub: [
      player.kda && `KDA ${player.kda}`,
      player.tier,
      detail && player.damage !== '' && `伤害 ${player.damage}`,
      detail && player.headshotRate && `爆头 ${player.headshotRate}`
    ]
      .filter(Boolean)
      .join(' · '),
    me: player.isMe,
    right: player.score ? `ACS <span class="k">${esc(player.score)}</span>` : ''
  }))
}

/** 瓦对局详情：地图图 + 比分 + 双方十人 */
export async function valMatchDetailCard(userKey, index) {
  const val = await games.val()
  const d = await val.matchDetail(userKey, index)
  const mapImage = await imgData(d.mapImage)
  const tone = d.victory ? 'win' : 'lose'

  const [myRows, enemyRows] = await Promise.all([
    playerRows(teamRows(d.players, d.myTeam)),
    playerRows(d.players.filter((player) => player.team !== d.myTeam))
  ])

  return {
    match: { index: d.index, total: d.total },
    model: {
      eyebrow: `对局详情 · 第 ${d.index}/${d.total} 局`,
      title: `无畏契约 · ${d.mapName || '对局'}`,
      subtitle: [d.mode, d.duration, d.endTime].filter(Boolean).join(' · '),
      accent: ACCENT.val,
      theme: 'val',
      icon: ICON.val,
      sections: [
        {
          kind: 'figure',
          src: mapImage,
          size: 180,
          tone,
          big: `${d.winScore} : ${d.loseScore}`,
          lines: [
            `结果：<b>${esc(d.resultTitle || (d.victory ? '胜利' : '失败'))}</b>　我方 <b>${esc(d.myTeamText || '—')}</b>`,
            d.level ? `我的评价：<b>${esc(d.level)}</b> ${esc(d.levelTitle)}` : '',
            `我的 KDA <b>${esc(d.myKda || '—')}</b>　ACS <b>${esc(d.myScore || '—')}</b>`
          ].filter(Boolean),
          tags: d.myRank ? [`全场第 ${d.myRank} 名`] : []
        },
        {
          title: `我方 · ${d.myTeamText || ''}`,
          hint: `${d.totals.ourKills} 杀 / ${Math.round(Number(d.totals.ourDamage) || 0)} 伤害`,
          kind: 'rows',
          indexed: false,
          rows: myRows
        },
        {
          title: `敌方 · ${d.enemyTeamText || ''}`,
          hint: `${d.totals.theirKills} 杀 / ${Math.round(Number(d.totals.theirDamage) || 0)} 伤害`,
          kind: 'rows',
          indexed: false,
          rows: enemyRows
        }
      ],
      note: '掌瓦数据有 1~2 小时延迟；发「/瓦详细2」换一局看。',
      footer: `/瓦详细${d.index} · 共 ${d.total} 局`
    },
    text: `【对局详情·瓦】第 ${d.index}/${d.total} 局 ${d.mapName} ${d.winScore}:${d.loseScore} ${d.resultTitle}，我的KDA ${d.myKda}`
  }
}

/** 瓦同场：这一局十个人的段位 / 伤害 / 爆头率 */
export async function valPeersCard(userKey, index) {
  const val = await games.val()
  const d = await val.matchDetail(userKey, index)
  const players = [...d.players].sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))
  const icons = await imgList(players.map((player) => player.agentIcon))

  const rows = players.map((player, i) => ({
    icon: icons[i],
    main: [player.agent, player.name].filter(Boolean).join(' · '),
    sub: [
      player.tier,
      player.damage !== '' && `伤害 ${player.damage}`,
      player.headshotRate && `爆头 ${player.headshotRate}`,
      player.achievements?.[0]
    ]
      .filter(Boolean)
      .join(' · '),
    me: player.isMe,
    pill: player.team === d.myTeam ? '我方' : '敌方',
    tone: player.team === d.myTeam ? 'win' : 'lose',
    right: `ACS <span class="k">${esc(player.score || '—')}</span>`
  }))

  return {
    match: { index: d.index, total: d.total },
    model: {
      eyebrow: '无畏契约 · 同场玩家',
      title: `${d.mapName} · 10 人`,
      subtitle: [d.mode, d.endTime, `第 ${d.index}/${d.total} 局`].filter(Boolean).join(' · '),
      accent: ACCENT.val,
      theme: 'val',
      icon: ICON.val,
      sections: [{ title: '按 ACS 排序', kind: 'rows', indexed: false, rows }],
      footer: '/瓦同场'
    },
    text: `【/瓦同场】${d.mapName}：${players.map((p) => `${p.name}(${p.score})`).join('、')}`
  }
}

/** 瓦枪械熟练度：排序口径可换（击杀 / 爆头 / 回合） */
const VAL_WEAPON_SORT = {
  击杀: (item) => item.kills,
  爆头: (item) => item.headRate,
  回合: (item) => item.killsPerRound,
  最远: (item) => item.farthest
}

export async function valWeaponsCard(userKey, sortKey) {
  const val = await games.val()
  const data = await val.weapons(userKey)
  const key = Object.keys(VAL_WEAPON_SORT).find((name) => String(sortKey || '').includes(name)) || '击杀'
  const items = [...data.items].sort((a, b) => VAL_WEAPON_SORT[key](b) - VAL_WEAPON_SORT[key](a))
  const icons = await imgList(items.slice(0, 14).map((item) => item.icon))
  const totalKills = data.items.reduce((sum, item) => sum + item.kills, 0)

  const rows = items.slice(0, 14).map((item, i) => ({
    icon: icons[i],
    iconFit: 'contain',
    // 掌瓦的枪械图是白色剪影，浅色托板上会看不见 → 固定深色托板
    iconPlate: 'dark',
    main: [item.name, item.category].filter(Boolean).join(' · '),
    sub: [
      `击杀 ${item.kills}`,
      `爆头 ${dec(item.headRate, 1)}%`,
      `每回合 ${dec(item.killsPerRound, 2)} 杀`,
      item.farthest ? `最远 ${dec(item.farthest, 1)}m` : ''
    ]
      .filter(Boolean)
      .join(' · '),
    right: `<span class="k">${item.kills}</span> 杀`
  }))

  return {
    model: {
      eyebrow: '无畏契约 · 枪械熟练度',
      title: `${data.count} 把枪 · ${totalKills} 击杀`,
      subtitle: [data.nickname, data.seasonName, `按${key}排序`].filter(Boolean).join(' · '),
      accent: ACCENT.val,
      theme: 'val',
      icon: ICON.val,
      sections: [{ title: '枪械', hint: '发「/瓦枪械 爆头」换排序', kind: 'rows', rows }],
      note: data.count ? '' : '本赛季还没有枪械数据，打几局再看。',
      footer: '/瓦枪械'
    },
    text: `【/瓦枪械】${data.count} 把，共 ${totalKills} 杀`
  }
}

/** 瓦特工熟练度：场次 / 胜率 / K/D / 使用时长 */
export async function valAgentsPerfCard(userKey) {
  const val = await games.val()
  const data = await val.agentsPerf(userKey)
  const icons = await imgList(data.items.map((item) => item.avatar))

  return {
    model: {
      eyebrow: '无畏契约 · 特工熟练度',
      title: `本赛季用过的 ${data.count} 位特工`,
      subtitle: [data.nickname, data.seasonName].filter(Boolean).join(' · '),
      accent: ACCENT.val,
      theme: 'val',
      icon: ICON.val,
      sections: [
        {
          title: '按场次排序',
          kind: 'grid',
          columns: 5,
          aspect: 1,
          items: data.items.map((item, i) => ({
            src: icons[i],
            label: item.name,
            sub: `${item.matches} 场 · ${item.winRate}%`
          }))
        }
      ],
      note: data.count ? '' : '本赛季还没有特工数据。',
      footer: '/瓦特工'
    },
    text: `【瓦特工熟练度】${data.items.map((item) => `${item.name} ${item.matches}场`).join('、')}`
  }
}

function valStats(panel) {
  return [
    { label: '当前段位', value: panel.tier || '—' },
    { label: '赛季最高', value: panel.peak || '—' },
    { label: '场次', value: panel.total || '—' },
    { label: '胜率', value: fmtPercent(panel.winRate) || '—' },
    { label: 'ACS', value: panel.acs || '—' },
    { label: 'K/D', value: panel.kd || '—' }
  ]
}

async function battleRows(panel) {
  const icons = await imgList(panel.items.map((item) => item.头像))
  return panel.items.map((item, index) => {
    const tone = toneOf(item.结果)
    return {
      icon: icons[index],
      main: fit(item.对局) || '对局',
      sub: [fit(item.特工), fit(item.时间), item.KDA && `KDA ${item.KDA}`].filter(Boolean).join(' · '),
      pill: tone ? PILL_TEXT[tone] : '',
      tone,
      right: item.ACS ? `ACS <span class="k">${item.ACS}</span>` : ''
    }
  })
}

export async function valPanelCard(userKey, mode = 'panel') {
  const val = await games.val()
  const panel = await val.panel(userKey)

  if (mode === 'battles') {
    if (!panel.count) {
      return {
        model: {
          eyebrow: '无畏契约 · 战绩',
          title: '最近没有对局',
          accent: ACCENT.val,
          theme: 'val',
          icon: ICON.val,
          note: '掌瓦接口正常，只是这个号近期没有战绩。',
          footer: '/瓦战绩'
        },
        text: '【无畏最近战绩】最近没有对局记录。'
      }
    }
    return {
      model: {
        eyebrow: '无畏契约 · 战绩',
        title: `最近 ${panel.count} 局`,
        subtitle: [panel.nickname, panel.tier].filter(Boolean).join(' · '),
        accent: ACCENT.val,
        theme: 'val',
        icon: ICON.val,
        sections: [{ title: '对局', kind: 'rows', rows: await battleRows(panel) }],
        footer: '/瓦战绩'
      },
      text: `【无畏最近战绩】共 ${panel.count} 局`
    }
  }

  return {
    model: {
      eyebrow: '无畏契约 · 掌瓦',
      title: panel.nickname || '个人面板',
      subtitle: [panel.tier, panel.peak && `赛季最高 ${panel.peak}`].filter(Boolean).join(' · '),
      accent: ACCENT.val,
      theme: 'val',
      icon: ICON.val,
      stats: valStats(panel),
      sections: panel.count ? [{ title: `最近 ${panel.count} 局`, kind: 'rows', rows: await battleRows(panel) }] : [],
      note: panel.count ? '' : '最近没有对局记录。',
      footer: '/瓦面板'
    },
    text: `【无畏掌瓦面板】${panel.nickname || ''}`
  }
}
