// 运营看板统计：按天聚合 Token 消耗、成功率与各功能明细
import TokenLog from '../models/TokenLog.js'

const DAY = 24 * 3600 * 1000
// sv-SE 的输出格式为 YYYY-MM-DD，便于直接拼时间与作为聚合 key
const fmt = (date) => date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })

export async function overview(req, res, next) {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days) || 7, 1), 30)
    const today = new Date(fmt(new Date()) + 'T00:00:00+08:00')
    const since = new Date(today.getTime() - (days - 1) * DAY)
    const labels = Array.from({ length: days }, (_, i) => fmt(new Date(since.getTime() + i * DAY)))
    const match = { $match: { createdAt: { $gte: since } } }

    const [daily, outcome, byPurpose, latency, demoCount] = await Promise.all([
      TokenLog.aggregate([
        match,
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Shanghai' } },
            promptTokens: { $sum: '$promptTokens' },
            completionTokens: { $sum: '$completionTokens' },
            calls: { $sum: 1 },
          },
        },
      ]),
      TokenLog.aggregate([match, { $group: { _id: '$success', count: { $sum: 1 } } }]),
      TokenLog.aggregate([
        match,
        {
          $group: {
            _id: '$purpose',
            calls: { $sum: 1 },
            tokens: { $sum: { $add: ['$promptTokens', '$completionTokens'] } },
            success: { $sum: { $cond: ['$success', 1, 0] } },
          },
        },
        { $sort: { calls: -1 } },
      ]),
      TokenLog.aggregate([match, { $group: { _id: null, avgLatencyMs: { $avg: '$latencyMs' } } }]),
      TokenLog.countDocuments({ createdAt: { $gte: since }, demo: true }),
    ])

    // 没有数据的日期补 0，折线图才不会断
    const map = Object.fromEntries(daily.map((item) => [item._id, item]))
    const series = labels.map((date) => ({
      date,
      promptTokens: map[date]?.promptTokens ?? 0,
      completionTokens: map[date]?.completionTokens ?? 0,
      calls: map[date]?.calls ?? 0,
    }))

    const success = outcome.find((item) => item._id === true)?.count ?? 0
    const failed = outcome.find((item) => item._id === false)?.count ?? 0
    const totalTokens = series.reduce(
      (sum, item) => sum + item.promptTokens + item.completionTokens,
      0
    )

    res.json({
      code: 0,
      message: 'ok',
      data: {
        series,
        success,
        failed,
        byPurpose,
        totalTokens,
        totalCalls: success + failed,
        successRate: success + failed ? +((success / (success + failed)) * 100).toFixed(1) : 0,
        avgLatencyMs: Math.round(latency[0]?.avgLatencyMs ?? 0),
        hasDemo: demoCount > 0,
      },
    })
  } catch (e) {
    next(e)
  }
}
