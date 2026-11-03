// Token 埋点写入：任何统计失败都不能影响主业务流程
import TokenLog from '../models/TokenLog.js'

export async function recordUsage(data) {
  try {
    await TokenLog.create(data)
  } catch (e) {
    console.error('[token-log] 写入失败：', e.message)
  }
}
