import { games } from '../../game/hub.mjs'
import { imgData, imgList } from '../../game/render/assets.mjs'
import { ACCENT, ICON, fit, esc, toneOf, PILL_TEXT, pick } from '../../presentation/format.mjs'

/* ---------------- 王者荣耀 ---------------- */

export async function heroesCard(keyword) {
  const kog = await games.kog()
  const { count, items } = await kog.heroes()
  const kw = String(keyword || '').trim()

  if (kw) {
    const hit = items.filter(
      (item) =>
        item.name.includes(kw) || (item.title || '').includes(kw) || (item.skins || []).some((s) => s.includes(kw))
    )
    if (!hit.length) {
      return {
        model: {
          eyebrow: '王者荣耀 · 英雄',
          title: `没有匹配「${kw}」的英雄`,
          accent: ACCENT.kog,
          theme: 'kog',
          icon: ICON.kog,
          note: '试试「/英雄列表」看全名单，或换个关键词。',
          footer: '/英雄列表'
        },
        text: `没有匹配「${kw}」的英雄，试试「/英雄列表」看全名单。`
      }
    }
    const icons = await imgList(hit.slice(0, 40).map((item) => item.avatar))
    return {
      model: {
        eyebrow: `王者荣耀 · 搜索「${kw}」`,
        title: `命中 ${hit.length} 位英雄`,
        subtitle: `全服共 ${count} 位 · 发「/英雄皮肤 名字」看皮肤`,
        accent: ACCENT.kog,
        theme: 'kog',
        icon: ICON.kog,
        sections: [
          {
            title: '搜索结果',
            kind: 'grid',
            columns: 5,
            aspect: 1,
            items: hit.slice(0, 40).map((item, i) => ({
              src: icons[i],
              label: item.name,
              sub: item.skins.length ? `${item.skins.length} 款皮肤` : ''
            }))
          }
        ],
        footer: '/英雄战力 <名字> 查战力'
      },
      text: `【王者英雄搜索：${kw}】命中 ${hit.length} 位（共 ${count} 位）`
    }
  }

  const icons = await imgList(items.map((item) => item.avatar))
  return {
    model: {
      eyebrow: '王者荣耀 · 英雄',
      title: `全部 ${count} 位英雄`,
      subtitle: '发「/英雄皮肤 名字」看皮肤大图，发「/英雄战力 名字」查战力',
      accent: ACCENT.kog,
      theme: 'kog',
      icon: ICON.kog,
      sections: [
        {
          title: '英雄图鉴',
          hint: '按上线顺序',
          kind: 'grid',
          columns: 8,
          aspect: 1,
          items: items.map((item, i) => ({ src: icons[i], label: item.name }))
        }
      ],
      footer: '/英雄列表 <关键词> 筛选'
    },
    text: `【王者英雄列表】共 ${count} 位：${items.map((item) => item.name).join('、')}`
  }
}

/** 英雄皮肤：竖版皮肤大图 + 皮肤名，序号与皮肤列表一一对应 */
export async function heroSkinsCard(heroName) {
  if (!heroName) {
    return {
      model: {
        eyebrow: '王者荣耀 · 皮肤',
        title: '用法：/英雄皮肤 小乔',
        accent: ACCENT.kog,
        theme: 'kog',
        icon: ICON.kog,
        sections: [{ kind: 'chips', chips: ['/英雄皮肤 小乔', '/英雄皮肤 李白', '/英雄皮肤 瑶'] }],
        note: '先发「/英雄列表」找英雄名，再加在指令后面。',
        footer: '/英雄皮肤'
      },
      text: '用法：/英雄皮肤 小乔'
    }
  }

  const kog = await games.kog()
  const data = await kog.skins(heroName)
  const visible = data.items.slice(0, 15)
  const [images, avatar] = await Promise.all([imgList(visible.map(item => item.image)),imgData(data.avatar)])
  const shown = visible.map((item,i) => ({src: images[i],label: item.name}))

  return {
    model: {
      eyebrow: '王者荣耀 · 皮肤',
      title: `${data.hero} · ${data.count} 款皮肤`,
      subtitle: data.title || '含原皮',
      accent: ACCENT.kog,
      theme: 'kog',
      icon: ICON.kog,
      sections: [
        {
          kind: 'figure',
          src: avatar,
          size: 120,
          big: `${data.count} 款`,
          lines: [`英雄：<b>${esc(data.hero)}</b>　${esc(data.title || '')}`, '竖版海报按皮肤上线顺序排列'],
          tags: ['/英雄列表', `/英雄战力 ${data.hero}`]
        },
        {
          title: '皮肤',
          hint: data.count > 15 ? `先展示前 15 款 / 共 ${data.count} 款` : '按上线顺序',
          kind: 'grid',
          columns: 5,
          aspect: 1.47,
          items: shown
        }
      ],
      footer: '/英雄皮肤'
    },
    text: `【${data.hero}·皮肤】共 ${data.count} 款：${data.items.map((i) => i.name).join('、')}`
  }
}

export async function powerCard(heroName) {
  if (!heroName) {
    return {
      model: {
        eyebrow: '王者荣耀 · 战力',
        title: '用法：/英雄战力 李白',
        accent: ACCENT.kog,
        theme: 'kog',
        icon: ICON.kog,
        note: '在指令后面加英雄名，例如「/英雄战力 猴子」。',
        footer: '/英雄战力'
      },
      text: '用法：/英雄战力 李白'
    }
  }

  const kog = await games.kog()
  const { hero, items } = await kog.power(heroName)
  return {
    model: {
      eyebrow: '王者荣耀 · 战力',
      title: `${hero} · 四平台战力`,
      subtitle: '省 / 市 / 区县榜与国标分数',
      accent: ACCENT.kog,
      theme: 'kog',
      icon: ICON.kog,
      sections: [
        {
          title: '各平台',
          kind: 'rows',
          rows: items.map((item) => ({
            main: item.platform,
            sub: [
              item.province && `省 ${item.province} ${item.provincePower}`,
              item.city && `市 ${item.city} ${item.cityPower}`,
              item.district && `区 ${item.district} ${item.districtPower}`
            ]
              .filter(Boolean)
              .join(' · '),
            right: item.guobiao ? `<span class="k">${item.guobiao}</span> 国标` : ''
          }))
        }
      ],
      footer: '/英雄战力'
    },
    text: `【${hero}·各区战力】\n` + items.map((i) => `${i.platform}：国标 ${i.guobiao || '-'}`).join('\n')
  }
}

export async function kogProfileCard(userKey) {
  const kog = await games.kog()
  const res = await kog.profile(undefined, userKey)
  const data = res?.data || {}
  const role = (data.roleList || [])[0] || {}
  const mods = (data.head?.mods || []).filter((m) => fit(m?.name))

  const metric = (name) => {
    const hit = mods.find((m) => fit(m.name).includes(name))
    return hit ? fit(hit.content) : ''
  }

  const stats = [
    { label: '段位', value: fit(role.roleJobName) || fit(role.shortRoleJobName) || '未定级' },
    { label: '等级', value: role.gameLevel ? `${role.gameLevel} 级` : '—' },
    { label: '区服', value: fit(role.roleText || role.areaName) || '—' },
    metric('战斗力') && { label: '战斗力', value: metric('战斗力') },
    metric('总场次') && { label: '总场次', value: metric('总场次') },
    metric('胜率') && { label: '胜率', value: metric('胜率') },
    metric('MVP') && { label: 'MVP', value: metric('MVP') },
    metric('英雄') && { label: '英雄', value: metric('英雄') },
    metric('皮肤') && { label: '皮肤', value: metric('皮肤') }
  ].filter(Boolean)

  return {
    model: {
      eyebrow: '王者荣耀 · 营地',
      title: fit(role.roleName) || '王者主页',
      subtitle: [fit(role.roleText || role.areaName), role.gameLevel && `${role.gameLevel} 级`]
        .filter(Boolean)
        .join(' · '),
      accent: ACCENT.kog,
      theme: 'kog',
      icon: ICON.kog,
      stats,
      footer: '/王者主页'
    },
    text: `【王者营地主页】${fit(role.roleName)}`
  }
}

export async function kogMatchesCard(userKey) {
  const kog = await games.kog()
  const res = await kog.matches(undefined, userKey)
  const list = res?.data?.list || res?.data?.battleList || []

  if (!list.length) {
    return {
      model: {
        eyebrow: '王者荣耀 · 战绩',
        title: '暂无可展示的对局',
        accent: ACCENT.kog,
        theme: 'kog',
        icon: ICON.kog,
        note: '这个号关闭了战绩展示，或最近没有打排位。营地接口本身是通的。',
        footer: '/王者战绩'
      },
      text: '【王者最近战绩】这个号没有可展示的对局。'
    }
  }

  const source = list.slice(0, 12)
  const icons = await imgList(source.map((item) => item.heroIcon || ''))
  const rows = source.map((item, index) => {
    const time = fit(pick(item, ['gameTime', 'gametime', 'battleTime', 'startTime', 'time', 'dtEventTime']))
    const hero = fit(pick(item, ['heroName', 'hero_name', 'hero'])) || fit(item?.heroInfo?.name)
    const kills = pick(item, ['killNum', 'killcnt', 'kill', 'kills'])
    const deaths = pick(item, ['deathNum', 'deadcnt', 'death', 'deaths'])
    const assists = pick(item, ['assistNum', 'assistcnt', 'assist', 'assists'])
    const result = fit(pick(item, ['result', 'gameResult', 'gameresult', 'battleResult', 'gradeName']))
    const kda = kills !== '' || deaths !== '' || assists !== '' ? `${kills || 0}/${deaths || 0}/${assists || 0}` : ''
    const tone = toneOf(result)
    return {
      icon: icons[index],
      main: [hero, fit(pick(item, ['mapName', 'map']))].filter(Boolean).join(' · ') || '对局',
      sub: [time, kda && `KDA ${kda}`, fit(item.desc)].filter(Boolean).join(' · '),
      pill: tone ? PILL_TEXT[tone] : '',
      tone,
      right: pick(item, ['gradeGame']) ? `<span class="k">${esc(pick(item, ['gradeGame']))}</span>` : ''
    }
  })

  return {
    model: {
      eyebrow: '王者荣耀 · 战绩',
      title: `最近 ${rows.length} 局`,
      subtitle: `共取到 ${list.length} 条记录 · 发「/王者详细1」看第一局明细`,
      accent: ACCENT.kog,
      theme: 'kog',
      icon: ICON.kog,
      sections: [{ title: '对局', kind: 'rows', rows }],
      footer: '/王者战绩'
    },
    text: `【王者最近战绩】共 ${list.length} 局`
  }
}

/**
 * 王者单局详情。
 *
 * 数据来自 /game/battledetail：head（结果/地图/模式）+ battle（时长）+ 双方 team 汇总 +
 * redRoles / blueRoles（每人 basicInfo / battleRecords.usedHero.usedSkin / battleStats）。
 * 该号如果关闭了战绩展示，列表是空的，这里会直接抛出「没有可查看的对局」。
 */
export async function kogBattleDetailCard(userKey, index) {
  const kog = await games.kog()
  const d = await kog.battleDetail(userKey, index)
  const tone = d.victory ? 'win' : 'lose'

  const toRows = async (players) => {
    const icons = await imgList(players.map((player) => player.icon || ''))
    return players.map((player, i) => ({
      icon: icons[i],
      main: player.hero || player.name || '玩家',
      sub: [player.name, player.skin, [player.kills, player.deaths, player.assists].filter((v) => v !== '').join('/')]
        .filter(Boolean)
        .join(' · '),
      right: player.grade ? `<span class="k">${esc(player.grade)}</span>` : ''
    }))
  }

  const [myRows, enemyRows] = await Promise.all([toRows(d.myPlayers), toRows(d.enemyPlayers)])

  return {
    match: { index: d.index, total: d.total },
    model: {
      eyebrow: `对局详情 · 第 ${d.index}/${d.total} 局`,
      title: `王者荣耀 · ${d.mapName || '对局'}`,
      subtitle: [d.mode, d.duration, d.startTime ? fit(String(d.startTime)) : '', d.victory ? '胜利' : '失败']
        .filter(Boolean)
        .join(' · '),
      accent: ACCENT.kog,
      theme: 'kog',
      icon: ICON.kog,
      stats: [
        { label: '结果', value: d.victory ? '胜利' : '失败', tone },
        { label: `${d.myCamp} KDA`, value: d.myKda || '—' },
        { label: `${d.enemyCamp} KDA`, value: d.enemyKda || '—' },
        { label: '经济', value: d.myMoney ? `${d.myMoney}` : '—', note: d.enemyMoney ? `对方 ${d.enemyMoney}` : '' },
        {
          label: '推塔',
          value: d.myTower !== '' ? `${d.myTower}` : '—',
          note: d.enemyTower !== '' ? `对方 ${d.enemyTower}` : ''
        }
      ].filter((item) => item.value !== '—'),
      sections: [
        myRows.length && {
          title: `我方 · ${d.myCamp}`,
          hint: `${myRows.length} 人`,
          kind: 'rows',
          indexed: false,
          rows: myRows
        },
        enemyRows.length && {
          title: `敌方 · ${d.enemyCamp}`,
          hint: `${enemyRows.length} 人`,
          kind: 'rows',
          indexed: false,
          rows: enemyRows
        }
      ].filter(Boolean),
      note: d.tips || '',
      footer: `/王者详细${d.index} · 共 ${d.total} 局`
    },
    text: `【对局详情·王者】第 ${d.index}/${d.total} 局 ${d.mapName} ${d.victory ? '胜利' : '失败'} ${d.myKda} / ${d.enemyKda}`
  }
}
