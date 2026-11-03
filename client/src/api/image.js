// 场景生图接口：下发异步任务、轮询任务状态
import http from './http'

export const generateImage = (body) => http.post('/api/images/generate', body)
export const getImageTask = (assetId) => http.get(`/api/images/tasks/${assetId}`)
