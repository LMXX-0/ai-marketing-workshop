// 商品素材接口封装：上传需使用 multipart/form-data，查询走普通 GET
import http from './http'

// 提交“表单字段 + 多张图片”，由 axios 自动处理 multipart 边界
export const createProduct = (formData) => http.post('/api/products', formData)

// 分页查询商品列表
export const fetchProducts = (params) => http.get('/api/products', { params })

// 触发 AI 视觉分析（识图耗时较长，走统一 60s 超时）
export const analyzeProduct = (id) => http.post(`/api/products/${id}/analyze`)
