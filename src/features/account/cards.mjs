import { accountStatus } from './status.mjs'
import { GAME_NAMES, store } from '../../game/hub.mjs'
import { commandText } from '../../game/args.mjs'
import { GAMES, gameById } from '../../game/menu/data.mjs'
import { gameIdOf } from '../../game/menu.mjs'
import { iconSvg } from '../../game/render/icons.mjs'
import { ACCENT, ICON } from '../../presentation/format.mjs'

/* ---------------- 账号 ---------------- */

export async function statusCard(userKey) {
  const { logged, games } = await accountStatus(userKey, true)
  const rows = games.map(({ game, name, logged, nickname, channel, savedAt }) => {
    if (!logged) {
      return { game, main: name, sub: '未登录', right: '<span class="ico lose">' + iconSvg('prohibit') + '</span>' }
    }
    const chan = channel === 'qq' ? 'QQ' : '微信'
    const sub = [nickname || '已登录', `${chan}通道`, savedAt && `${savedAt} 登录`].filter(Boolean).join(' · ')
    return { game, main: name, sub, right: '<span class="ico win">' + iconSvg('check') + '</span>' }
  })

  return {
    model: {
      eyebrow: '账号 · 登录状态',
      title: `${logged} / 3 已登录`,
      subtitle: '凭证按你的 QQ 单独保存，群里其他人看不到',
      accent: ACCENT.common,
      theme: 'common',
      icon: ICON.common,
      sections: [{ kind: 'rows', indexed: false, rows }],
      footer: '/营地登录 · /和平登录 · /瓦登录'
    },
    text: `【/登录状态】${logged} / 3 已登录`
  }
}

export async function unbindCard(userKey, keyword) {
  const storeModule = await store()
  const game = gameIdOf(keyword)

  if (!game) {
    const accounts = storeModule.listAccounts(userKey)
    const mine = ['kog', 'pubg', 'val'].filter((g) => accounts[g]).map((g) => GAME_NAMES[g])
    return {
      model: {
        eyebrow: '账号 · 解绑',
        title: '用法：/解绑 王者',
        subtitle: mine.length ? `你当前已登录：${mine.join('、')}` : '你还没有登录任何游戏',
        accent: ACCENT.common,
        theme: 'common',
        icon: ICON.common,
        sections: [
          {
            kind: 'chips',
            chips: ['/解绑 王者', '/解绑 和平', '/解绑 无畏']
          }
        ],
        footer: '只删自己名下的凭证'
      },
      text: `用法：/解绑 <王者|和平|无畏>`
    }
  }

  const { loginJobs } = await import('./jobs.ts')
  loginJobs.cancel(userKey, game)
  const session = storeModule.getSession(userKey)
  if (session?.game === game && session.jobId) storeModule.clearSession(userKey)
  storeModule.dropAccount(game, userKey)
  return unboundCard(game)
}

// 预览与预热只生成结果卡片，不访问或改写账号。
export function unboundCard(game) {
  return {
    model: {
      eyebrow: '账号 · 解绑',
      title: `已解绑${GAME_NAMES[game]}`,
      subtitle: '你名下的凭证已删除，需要重新扫码才能再查',
      accent: ACCENT.common,
      theme: 'common',
      icon: ICON.common,
      sections: [
        { kind: 'chips', chips: [`/${gameById(game).login[0]}`], hot: true }
      ],
      footer: '/解绑'
    },
    text: `✓ 已删除你名下的${GAME_NAMES[game]}凭证。`
  }
}

/* ---------------- 登录 ---------------- */

/** 二维码卡片：把二维码直接画进图里，避免「一张图 + 一段文字」两条消息 */
export async function loginQrCard(game, qrDataUrl, appName, options = {}) {
  const gameMeta = gameById(game) || GAMES[0]
  const channel = options.channel === 'qq' ? 'qq' : 'wx'
  const channelName = channel === 'qq' ? '手机 QQ' : '微信'
  const appLabel = channel === 'qq' ? 'QQ' : '微信'
  const retry = commandText(gameMeta.channels.find(c => c.key === channel).cmd)

  return {
    loginState: 'qr',
    model: {
      eyebrow: `${gameMeta.name} · ${appLabel} 扫码登录`,
      title: appName || gameMeta.name,
      subtitle: `用${channelName}扫码，并在手机上确认`,
      accent: channel === 'qq' ? '#12b7f5' : '#07c160',
      theme: game,
      icon: gameMeta.icon || 'gear',
      /** 二维码必须无损 PNG，缩放扫不出来就完了 */
      png: true,
      sections: [
        {
          kind: 'image',
          image: { src: qrDataUrl, width: 320, height: 320 }
        },
        {
          kind: 'rows',
          indexed: false,
          rows: [
            { main: `1. ${channelName}「扫一扫」上面的二维码`, right: '' },
            { main: '2. 手机上点击确认登录', right: '' },
            { main: '3. 结果会自动发回这里', right: '' }
          ]
        }
      ],
      note:
        channel === 'qq'
          ? 'QQ 通道：扫码用的是手机 QQ，不是微信。二维码 2 分钟内有效。'
          : '微信通道：扫码用的是微信。二维码 2 分钟内有效。',
      footer: retry
    },
    retry,
    text: `【${appName || gameMeta.name}】请用${channelName}扫码登录，2 分钟内有效。`
  }
}

export function loginResultCard(game, state, detail, options = {}) {
  const gameMeta = gameById(game) || GAMES[0]
  const channel = options.channel === 'qq' ? 'qq' : 'wx'
  const channelName = channel === 'qq' ? 'QQ' : '微信'
  const retry = commandText(gameMeta.channels.find(c => c.key === channel).cmd)
  const map = {
    success: { title: '登录成功', sub: `凭证已记到你的 QQ 名下（${channelName}通道）`, icon: 'check' },
    expired: { title: '二维码已过期', sub: `重新发送「${retry}」即可`, icon: 'hourglass' },
    canceled: { title: '已取消登录', sub: `需要时再发送「${retry}」`, icon: 'prohibit' },
    error: { title: '登录失败', sub: detail || '未知错误', icon: 'warn' },
    scanned: { title: '已扫码', sub: '请在手机上点击「确认登录」', icon: 'eye' },
    timeout: { title: '等待超时', sub: '100 秒内没有完成扫码，请重新发起', icon: 'hourglass' }
  }
  const meta = map[state] || map.error
  const canRetry = state !== 'scanned' && state !== 'success'
  const commands = state === 'success' ? gameMeta.privateQueries.map(q => commandText(q.cmd)) : []
  if (canRetry) commands.push(retry)
  const description = state === 'scanned' ? meta.sub : detail
  const note =
    state === 'success' ? [detail ? `账号：${detail}` : '', options.warning || ''].filter(Boolean).join(' · ') : ''

  return {
    loginState: state,
    model: {
      eyebrow: `${gameMeta.name} · ${channelName} 扫码登录`,
      title: meta.title,
      subtitle: meta.sub,
      accent: gameMeta.accent,
      theme: game,
      icon: meta.icon,
      sections: commands.length ? [{ kind: 'chips', chips: commands, hot: true }] : [],
      note,
      footer: state === 'success' ? '已就绪' : '登录'
    },
    text: `${meta.title}${description ? `：${description}` : ''}${canRetry ? `\n重新登录：${retry}` : ''}`
  }
}
