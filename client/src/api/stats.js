// 运营看板接口：按天统计 Token 消耗与调用成功率
import http from './http'

export const getOverview = (days = 7) => http.get('/api/stats/overview', { params: { days } })
