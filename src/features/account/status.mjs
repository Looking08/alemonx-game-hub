import { GAME_NAMES, store } from '../../game/hub.mjs'

// 只输出可展示的字段，禁止把引擎账号对象直接传给卡片或调用方。
export async function accountStatus(userKey, includeUserId = false) {
  const storeModule = await store()
  const accounts = storeModule.listAccounts(userKey)
  const games = ['kog', 'pubg', 'val'].map((id) => {
    const account = accounts[id] || null
    const raw = String(account?.channel || account?.loginPlatform || '').toLowerCase()
    const channel = raw === 'qq' || raw === 'qqconnect' ? 'qq' : raw ? 'wx' : ''
    return {
      game: id,
      name: GAME_NAMES[id],
      logged: Boolean(account),
      nickname: account
        ? String(account.nickname || account.userName || account.roleName || (includeUserId && account.userId) || '')
        : '',
      channel: account ? channel : '',
      savedAt: account && account.savedAt ? String(account.savedAt).slice(0, 10) : ''
    }
  })
  return { logged: games.filter((g) => g.logged).length, games }
}
