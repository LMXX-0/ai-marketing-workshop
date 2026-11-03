// 文案接口封装：非流式生成（流式生成走 utils/useCopyStream 的 fetch ReadableStream）
import http from './http'

export const generateCopy = (body) => http.post('/api/copy/generate', body)
