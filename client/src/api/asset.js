// 营销资产接口：查询生成的文案/场景图，删除不再需要的资产
import http from './http'

export const fetchAssets = (params) => http.get('/api/assets', { params })
export const deleteAsset = (id) => http.delete(`/api/assets/${id}`)
