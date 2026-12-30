import { getAccount, recordAuthResult } from './store.mjs'

const DEFAULT_PUBLIC_KEY =
  'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC0h62mV/zjJtFsNdfFNlxksfUOpjDI2KCcBrPiA8T7szABT4InLDTrdXAW84QyGNiazB0i7pgPCNGSAYbiJrCRutZ5jQsVS0Wg/RnXfwVQDJcAHJDjP5IXyroeLX7NUxDai8nPcpfRsvq6sneobyPexZSH0TlVSnecsJZTj5wu/wIDAQAB'

// 查询目标是游戏角色，凭证归属由发起指令的 QQ 决定。两者不能互相推断。
export const authStore = {
  getAuthCandidates(_targetUserId, { requesterBotUserId: key } = {}) {
    if (!key) return []
    const account = getAccount('kog', key)
    if (!account?.userId || !account.token || account.invalid) return []

    // 上游可能在业务响应和 catch 两处报告同一次失败。一次请求只结算一次。
    let settled = false
    const record = (success) => {
      if (settled) return
      settled = true
      recordAuthResult('kog', key, account, success)
    }
    return [
      {
        source: 'personal',
        label: '本人营地账号',
        record,
        auth: {
          ...account,
          publicKey: DEFAULT_PUBLIC_KEY,
          gameAreaId: '1',
          gameUserSex: '1',
          kohDimGender: '2',
          enableAccountPool: false,
          allowPersonalAuthFallback: false
        }
      }
    ]
  }
}

export default authStore
