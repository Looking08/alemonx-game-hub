import { games } from '../../game/hub.mjs'
import { imgData, imgList } from '../../game/render/assets.mjs'
import { ACCENT, ICON, fit, esc, pct, dec, fmtTime } from '../../presentation/format.mjs'

/* ---------------- 和平精英 ---------------- */

export async function pubgProfileCard(userKey) {
  const pubg = await games.pubg()
  const data = await pubg.profile(userKey)

  const areaText = [data.area, data.server].filter(Boolean)
  const dedupArea = areaText.filter(
    (text, i) => !areaText.some((other, j) => i !== j && other !== text && other.includes(text))
  )

  const stats = [
    { label: '等级', value: data.level ? `${data.level} 级` : '—' },
    { label: '区服', value: dedupArea.join(' · ') || '—' },
    { label: '状态', value: data.online ? '游戏在线' : '离线' },
    { label: '段位', value: data.rank || '—' },
    { label: '赛季场次', value: data.matches ? `${data.matches} 场` : '—' },
    { label: '吃鸡', value: data.wins !== '' ? `${data.wins} 次` : '—' }
  ].filter((item) => item.value !== '—' || item.label === '段位')

  const extra = [
    data.mode && { label: '模式', value: data.mode },
    data.score !== '' && { label: '积分', value: `${data.score}/${data.levelUpScore || '-'}` },
    data.season && { label: '赛季', value: data.season },
    data.lastBattleTime && { label: '最近一战', value: fmtTime(data.lastBattleTime) }
  ].filter(Boolean)

  return {
    model: {
      eyebrow: '和平精英 · 营地',
      title: data.nickname || '角色卡',
      subtitle: [dedupArea.join(' · '), data.online ? '游戏在线' : '游戏离线'].filter(Boolean).join(' · '),
      accent: ACCENT.pubg,
      theme: 'pubg',
      icon: ICON.pubg,
      stats,
      sections: extra.length
        ? [
            {
              title: '赛季信息',
              kind: 'rows',
              rows: extra.map((item) => ({ main: item.label, right: `<span class="k">${item.value}</span>` }))
            }
          ]
        : [],
      footer: '/角色卡'
    },
    text: `【和平营地角色卡】${data.nickname || ''}`
  }
}

export async function pubgRecentCard(userKey) {
  const pubg = await games.pubg()
  const { count, items } = await pubg.recent(userKey)

  if (!count) {
    return {
      model: {
        eyebrow: '和平精英 · 战绩',
        title: '最近没有对局',
        accent: ACCENT.pubg,
        theme: 'pubg',
        icon: ICON.pubg,
        note: '接口正常，只是这个号近期没有可查的对局记录。',
        footer: '/和平战绩'
      },
      text: '【和平最近战绩】最近没有对局记录。'
    }
  }

  const source = items.slice(0, 12)
  const icons = await imgList(source.map((item) => item.modeIcon || ''))
  const rows = source.map((item, index) => {
    // 原版规则：金 = 胜（吃鸡）/ MVP，红 = 负；这里 MVP 优先于吃鸡
    const tone = item.mvp ? 'gold' : Number(item.rank) === 1 ? 'win' : ''
    return {
      icon: icons[index],
      main: [fit(item.time), fit(item.mode), fit(item.map)].filter(Boolean).join(' · '),
      sub: [
        item.rank && `排名 ${item.rank}`,
        item.kills !== '' && `击杀 ${item.kills}`,
        item.damage !== '' && `伤害 ${item.damage}`
      ]
        .filter(Boolean)
        .join(' · '),
      pill: tone === 'gold' ? 'MVP' : tone === 'win' ? '吃鸡' : '',
      tone,
      right: item.rating ? `评分 <span class="k">${item.rating}</span>` : ''
    }
  })

  return {
    model: {
      eyebrow: '和平精英 · 战绩',
      title: `最近 ${count} 局`,
      subtitle: '发「/和平战绩详情 序号」看单局明细',
      accent: ACCENT.pubg,
      theme: 'pubg',
      icon: ICON.pubg,
      sections: [{ title: '对局', kind: 'rows', rows }],
      footer: '/和平战绩'
    },
    text: `【和平最近战绩】共 ${count} 局`
  }
}

/** 单局详情：地图背景大图 + 名次/击杀/伤害 + 队友列表 */
export async function pubgBattleDetailCard(userKey, index) {
  const pubg = await games.pubg()
  const d = await pubg.battleDetail(userKey, index)
  const bg = await imgData(d.bgImage)
  const icons = await imgList(d.members.map((m) => m.avatar || ''))

  const rows = d.members.map((m, i) => ({
    icon: icons[i],
    main: m.name || '玩家',
    sub: [m.div, m.survival && `存活 ${m.survival}`, m.stats.map((s) => `${s.label} ${s.value}`).join(' · ')]
      .filter(Boolean)
      .join(' · '),
    pill: m.mvp ? 'MVP' : '',
    tone: m.mvp ? 'gold' : '',
    me: m.me,
    right: m.eval ? `<span class="k">${esc(m.eval)}</span>` : ''
  }))

  return {
    match: { index: d.index, total: d.total },
    model: {
      eyebrow: `对局详情 · 第 ${d.index}/${d.total} 局`,
      title: `和平精英 · ${d.mapMode || '对局'}`,
      subtitle: [d.playTime, d.hardType, d.resultDesc].filter(Boolean).join(' · '),
      accent: ACCENT.pubg,
      theme: 'pubg',
      icon: ICON.pubg,
      sections: [
        (bg || d.divName || d.result) && {
          kind: 'banner',
          src: bg,
          height: 200,
          caption: { main: d.divName || d.result || '对局', sub: d.resultDesc || d.hardType || '' }
        },
        rows.length && { title: '队友', hint: `${rows.length} 人`, kind: 'rows', indexed: false, rows }
      ].filter(Boolean),
      stats: [
        { label: '名次', value: d.rank !== '' ? `#${d.rank}` : '—', tone: Number(d.rank) === 1 ? 'win' : '' },
        { label: '淘汰', value: d.kills !== '' ? `${d.kills}` : '—' },
        { label: '伤害', value: d.damage !== '' ? `${d.damage}` : '—' },
        d.assist !== '' && { label: '助攻', value: `${d.assist}` },
        d.survival && { label: '存活', value: d.survival },
        d.playerNum && { label: '参赛', value: `${d.playerNum} 队` }
      ].filter((item) => item && item.value !== '—'),
      note: d.resultDesc || '',
      footer: `/和平详细${d.index} · 共 ${d.total} 局`
    },
    text: `【对局详情·和平】第 ${d.index}/${d.total} 局 ${d.mapMode} 第${d.rank}名 淘汰${d.kills} 伤害${d.damage}`
  }
}

/** 枪械熟练度：每把枪的等级 / 击杀 / 爆头率 / 单局均伤 */
export async function pubgWeaponsCard(userKey) {
  const pubg = await games.pubg()
  const { count, items } = await pubg.weapons(userKey)

  if (!count) {
    return {
      model: {
        eyebrow: '和平精英 · 枪械',
        title: '还没有枪械熟练度数据',
        accent: ACCENT.pubg,
        theme: 'pubg',
        icon: ICON.pubg,
        note: '打出几局之后营地才会统计。',
        footer: '/枪械熟练度'
      },
      text: '【/枪械熟练度】暂无数据'
    }
  }

  const icons = await imgList(items.slice(0, 14).map((item) => item.icon))
  const totalKills = items.reduce((sum, item) => sum + item.kills, 0)
  const best = items[0]

  const rows = items.slice(0, 14).map((item, i) => ({
    icon: icons[i],
    iconFit: 'contain',
    iconPlate: 'light',
    main: [item.name, item.type].filter(Boolean).join(' · '),
    sub: [
      `命中 ${pct(item.hitRate)}`,
      `爆头 ${pct(item.headRate)}`,
      `单局伤害 ${dec(item.damagePerGame)}`,
      item.maxKill ? `最高单局 ${item.maxKill} 杀` : ''
    ]
      .filter(Boolean)
      .join(' · '),
    right: `Lv.<span class="k">${esc(item.level)}</span> · ${item.kills} 杀`
  }))

  return {
    model: {
      eyebrow: '和平精英 · 枪械熟练度',
      title: `共 ${count} 把 · ${totalKills} 击杀`,
      subtitle: `最常用：${best.name}（${best.kills} 杀 / Lv.${best.level}）`,
      accent: ACCENT.pubg,
      theme: 'pubg',
      icon: ICON.pubg,
      sections: [{ title: '按击杀排序', kind: 'rows', rows }],
      footer: '/枪械熟练度'
    },
    text: `【/枪械熟练度】${count} 把，共 ${totalKills} 杀，最常用 ${best.name}`
  }
}

/** 王牌印记：印记墙 + 最高段位 + 收金纪录 */
export async function pubgHonorCard(userKey) {
  const pubg = await games.pubg()
  const d = await pubg.honor(userKey)
  const icons = await imgList(d.badges.map((item) => item.icon))

  const rows = d.badges.map((item, i) => ({
    icon: icons[i],
    main: item.name,
    sub: `达成 ${item.times} 次`,
    right: '<span class="k">✓</span>'
  }))

  return {
    model: {
      eyebrow: '和平精英 · 印记',
      title: d.highestDivName ? `最高 ${d.highestDivName}` : '印记墙',
      subtitle: [
        d.bestIncomeName && `收金 ${d.bestIncomeName}`,
        d.huntedDiv && `地铁 ${d.huntedDiv}`,
        d.vsTeamDiv && `团竞 ${d.vsTeamDiv}`,
        d.likes && `获赞 ${d.likes}`
      ]
        .filter(Boolean)
        .join(' · '),
      accent: ACCENT.pubg,
      theme: 'pubg',
      icon: ICON.pubg,
      // 段位已经在标题上了，这里只放「另外三项纪录」，三格刚好填满一行
      stats: [
        d.highestDivTimes !== '' && { label: '段位到达次数', value: `${d.highestDivTimes} 次` },
        d.bestIncomeValue !== '' && {
          label: '单局最高收金',
          value: `${Number(d.bestIncomeValue).toLocaleString('en-US')}`,
          note: d.bestIncomeSeason || ''
        },
        d.huntedValue !== '' && { label: '狩猎积分', value: `${d.huntedValue}`, note: d.huntedDiv || '' }
      ].filter(Boolean),
      sections: rows.length ? [{ title: '已获得印记', hint: `${rows.length} 项`, kind: 'rows', rows }] : [],
      note: rows.length ? '' : '还没有拿到印记：经典模式打到王牌、地铁逃生撤离带出物资都会记一笔。',
      footer: '/王牌印记'
    },
    text: `【/王牌印记】最高 ${d.highestDivName || '—'}，${d.badges.map((b) => `${b.name}×${b.times}`).join(' ')}`
  }
}

/** 周报：本周场次 / 吃鸡 / 前十 / 击杀 / K/D / 积分变化 */
export async function pubgWeeklyCard(userKey) {
  const pubg = await games.pubg()
  const d = await pubg.weekly(userKey)
  const icon = await imgData(d.segmentIcon)
  const change = Number(d.ratingChange) || 0
  const winRate = d.battles ? pct(d.wins / d.battles) : '—'
  const top10Rate = d.battles ? pct(d.top10 / d.battles) : '—'

  return {
    model: {
      eyebrow: '和平精英 · 周报',
      title: d.segmentName || '本周战报',
      subtitle: [d.mode, `当前积分 ${d.currentRating}`, change ? `本周 ${change > 0 ? '+' : ''}${change} 分` : '']
        .filter(Boolean)
        .join(' · '),
      accent: ACCENT.pubg,
      theme: 'pubg',
      icon: ICON.pubg,
      // 场次放进大数字，下面六格只放比率与累计值，和 figure 不重复
      sections: [
        {
          kind: 'figure',
          src: icon,
          size: 118,
          big: `${d.battles} 局`,
          lines: d.battles ? [`吃鸡率 <b>${winRate}</b>　前十率 <b>${top10Rate}</b>`] : [],
          tags: ['/和平战绩', '/枪械熟练度', '/王牌印记']
        }
      ].filter(Boolean),
      stats: [
        { label: '吃鸡', value: `${d.wins}`, tone: d.wins > 0 ? 'win' : '' },
        { label: '前十', value: `${d.top10}` },
        { label: '击杀', value: `${d.kills}` },
        { label: '阵亡', value: `${d.deaths}` },
        { label: 'K/D', value: dec(d.kd, 2) },
        {
          label: '场均积分',
          value: change ? `${Number(d.ratingChangeAvg) > 0 ? '+' : ''}${dec(d.ratingChangeAvg, 1)}` : '—'
        }
      ],
      note: d.battles ? '' : '本周还没有对局记录。',
      footer: '/和平周报'
    },
    text: `【/和平周报】${d.segmentName} ${d.battles} 局，吃鸡 ${d.wins} 次，K/D ${dec(d.kd, 2)}`
  }
}
