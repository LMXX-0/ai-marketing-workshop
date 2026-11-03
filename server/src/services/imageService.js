// 场景图生成服务：LLM 扩写英文提示词 → 万相异步任务 → 下载图片到本地
import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { chatCompletion, LLMError } from './llmClient.js'
import { recordUsage } from './usageLogger.js'
import { UPLOAD_DIR } from '../middlewares/upload.js'

const DEFAULT_IMAGE_API = 'https://dashscope.aliyuncs.com/api/v1'
const IMAGE_API = (process.env.IMAGE_API_BASE || DEFAULT_IMAGE_API).replace(/\/+$/, '')

function getImageKey() {
  return process.env.DASHSCOPE_API_KEY || process.env.IMAGE_API_KEY || process.env.LLM_API_KEY || ''
}

function headers(extra = {}) {
  return {
    Authorization: `Bearer ${getImageKey()}`,
    'Content-Type': 'application/json',
    ...extra,
  }
}

// 1) 下发异步任务，返回 taskId（异步模式必须带 X-DashScope-Async: enable）
export async function createImageTask(prompt, size = '1024*1024') {
  const key = getImageKey()
  if (!key) throw new LLMError('服务器未配置生图 API Key（DASHSCOPE_API_KEY）', 500)

  const started = Date.now()
  const model = process.env.IMAGE_MODEL || 'wanx2.1-t2i-turbo'
  try {
    const res = await fetch(`${IMAGE_API}/services/aigc/text2image/image-synthesis`, {
      method: 'POST',
      headers: headers({ 'X-DashScope-Async': 'enable' }),
      body: JSON.stringify({
        model,
        input: { prompt },
        parameters: { size, n: 1 },
      }),
      signal: AbortSignal.timeout(30000),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.output?.task_id) {
      throw new LLMError(`创建生图任务失败：${data.message || data.code || res.status}`)
    }

    void recordUsage({
      purpose: 'image',
      model,
      success: true,
      latencyMs: Date.now() - started,
    })
    return data.output.task_id
  } catch (e) {
    void recordUsage({
      purpose: 'image',
      model,
      success: false,
      latencyMs: Date.now() - started,
      errorMessage: e.message,
    })
    if (e instanceof LLMError) throw e
    throw new LLMError('创建生图任务失败：' + (e.message || '网络异常'))
  }
}

// 2) 查询任务：PENDING / RUNNING / SUCCEEDED / FAILED
export async function queryImageTask(taskId) {
  let res
  try {
    res = await fetch(`${IMAGE_API}/tasks/${encodeURIComponent(taskId)}`, {
      headers: headers(),
      signal: AbortSignal.timeout(30000),
    })
  } catch (e) {
    throw new LLMError('查询生图任务失败：' + (e.message || '网络异常'))
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new LLMError(`查询生图任务失败：${data.message || res.status}`)
  const output = data.output || {}
  return {
    status: output.task_status,
    url: output.results?.[0]?.url,
    message: output.message || output.results?.[0]?.message,
  }
}

// 3) 把结果图下载到本地：官方链接 24 小时后过期，必须自己留档
export async function downloadImage(url) {
  if (!url) throw new LLMError('生图任务没有返回图片地址')

  let res
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(60000) })
  } catch (e) {
    throw new LLMError('下载生成图片失败：' + (e.message || '网络异常'))
  }
  if (!res.ok) throw new LLMError('下载生成图片失败：HTTP ' + res.status)

  const contentType = res.headers.get('content-type') || 'image/png'
  const ext = contentType.includes('jpeg') ? '.jpg' : contentType.includes('webp') ? '.webp' : '.png'
  const dir = path.join(UPLOAD_DIR, 'generated')
  fs.mkdirSync(dir, { recursive: true })
  const filename = randomUUID() + ext
  await fs.promises.writeFile(path.join(dir, filename), Buffer.from(await res.arrayBuffer()))
  return '/uploads/generated/' + filename
}
