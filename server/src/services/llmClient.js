// 大模型统一客户端：所有文本/识图/流式调用都经由此处，统一超时、错误、用量与 Token 埋点
import { recordUsage } from './usageLogger.js'

const DEFAULT_BASE = 'https://dashscope.aliyuncs.com/compatible-mode/v1'
const BASE = (process.env.LLM_BASE_URL || DEFAULT_BASE).replace(/\/+$/, '')

// 兼容两套环境变量命名：百炼课程约定 DASHSCOPE_API_KEY，早期项目使用 LLM_API_KEY
function getApiKey() {
  return process.env.DASHSCOPE_API_KEY || process.env.LLM_API_KEY || ''
}

// 业务侧统一识别的大模型错误：code 固定 5002，便于前端按业务码提示
export class LLMError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.status = status
    this.code = 5002
  }
}

// 把 fetch/超时异常翻译成可读的业务错误；用户主动中止保持 AbortError 原样抛出
function toLLMError(error, timeoutMs) {
  if (error?.name === 'AbortError') return error
  if (error?.name === 'TimeoutError') {
    return new LLMError(`大模型请求超时（${Math.round(timeoutMs / 1000)} 秒）`)
  }
  return new LLMError('大模型请求失败：' + (error?.message || '网络异常'))
}

function buildSignal(timeoutMs, externalSignal) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  if (!externalSignal) return timeoutSignal
  // Node 20+ 支持 AbortSignal.any，用户停止生成与超时任一触发都中断上游请求
  return AbortSignal.any([externalSignal, timeoutSignal])
}

async function rawChatCompletion({
  model,
  messages,
  temperature = 0.7,
  purpose = 'chat',
  timeoutMs = 90000,
  signal,
}) {
  const key = getApiKey()
  if (!key) throw new LLMError('服务器未配置大模型 API Key（DASHSCOPE_API_KEY / LLM_API_KEY）', 500)

  let res
  try {
    res = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, temperature }),
      // 模型可能长时间无响应，超时后主动中断，避免请求悬挂
      signal: buildSignal(timeoutMs, signal),
    })
  } catch (e) {
    throw toLLMError(e, timeoutMs)
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new LLMError(`大模型返回 ${res.status}：${data.error?.message || '未知错误'}`)

  return {
    content: data.choices?.[0]?.message?.content ?? '',
    usage: {
      promptTokens: data.usage?.prompt_tokens ?? 0,
      completionTokens: data.usage?.completion_tokens ?? 0,
    },
    model: data.model || model,
    purpose,
  }
}

/**
 * 非流式对话（带 Token 埋点）。返回 { content, usage, model }
 * purpose 用于标记调用用途（vision / copy / prompt / image）
 */
export async function chatCompletion(options) {
  const started = Date.now()
  try {
    const result = await rawChatCompletion(options)
    void recordUsage({
      purpose: options.purpose || 'chat',
      model: result.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      success: true,
      latencyMs: Date.now() - started,
    })
    return result
  } catch (e) {
    void recordUsage({
      purpose: options.purpose || 'chat',
      model: options.model,
      success: false,
      latencyMs: Date.now() - started,
      errorMessage: e.message,
    })
    throw e
  }
}

async function* rawStreamChat({
  model,
  messages,
  temperature = 0.8,
  purpose = 'chat',
  signal,
  timeoutMs = 180000,
}) {
  const key = getApiKey()
  if (!key) throw new LLMError('服务器未配置大模型 API Key（DASHSCOPE_API_KEY / LLM_API_KEY）', 500)

  let res
  try {
    res = await fetch(`${BASE}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        stream: true,
        // 让最后一个数据块带上 usage，供 Token 审计使用
        stream_options: { include_usage: true },
      }),
      signal: buildSignal(timeoutMs, signal),
    })
  } catch (e) {
    throw toLLMError(e, timeoutMs)
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new LLMError(`大模型返回 ${res.status}：${data.error?.message || '未知错误'}`)
  }

  const decoder = new TextDecoder()
  let buf = ''
  for await (const chunk of res.body) {
    buf += decoder.decode(chunk, { stream: true })
    // 上游数据块边界与一行 JSON 的边界不一定对齐：最后一行留到下一轮
    const lines = buf.split(/\r?\n/)
    buf = lines.pop()
    for (const line of lines) {
      const text = line.trim()
      if (!text || text.startsWith(':')) continue
      if (!text.startsWith('data:')) continue
      const payload = text.slice(5).trim()
      if (payload === '[DONE]') return

      let json
      try {
        json = JSON.parse(payload)
      } catch {
        continue
      }
      if (json.error) throw new LLMError(`大模型返回错误：${json.error.message || '未知错误'}`)

      const delta = json.choices?.[0]?.delta?.content
      if (typeof delta === 'string' && delta) yield { type: 'delta', text: delta }
      if (Array.isArray(delta)) {
        for (const part of delta) {
          if (part?.type === 'text' && part.text) yield { type: 'delta', text: part.text }
        }
      }
      if (json.usage) {
        yield {
          type: 'usage',
          usage: {
            promptTokens: json.usage.prompt_tokens ?? 0,
            completionTokens: json.usage.completion_tokens ?? 0,
          },
        }
      }
    }
  }
}

/**
 * 流式对话（带 Token 埋点）。逐步 yield：
 *   { type: 'delta', text }     增量文本
 *   { type: 'usage', usage }    结束时的 Token 用量
 * 用户主动停止生成（AbortError）不计为接口失败
 */
export async function* streamChat(options) {
  const started = Date.now()
  let usage = null
  let ok = true
  let errorMessage

  try {
    for await (const event of rawStreamChat(options)) {
      if (event.type === 'usage') usage = event.usage
      yield event
    }
  } catch (e) {
    if (e.name !== 'AbortError') {
      ok = false
      errorMessage = e.message
    }
    throw e
  } finally {
    void recordUsage({
      purpose: options.purpose || 'chat',
      model: options.model,
      promptTokens: usage?.promptTokens ?? 0,
      completionTokens: usage?.completionTokens ?? 0,
      success: ok,
      latencyMs: Date.now() - started,
      errorMessage,
    })
  }
}
