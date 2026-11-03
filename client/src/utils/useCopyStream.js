// SSE 流式文案组合式函数：fetch + ReadableStream 读取 text/event-stream
import { ref } from 'vue'

const BASE = import.meta.env.VITE_API_BASE ?? ''

export function useCopyStream() {
  const text = ref('')
  const streaming = ref(false)
  const stopped = ref(false)
  const error = ref('')
  const result = ref(null) // done 事件携带的数据：assetId、content、warnings
  let controller = null

  // 解析一条 SSE 消息（以空行分隔的一个块）
  function handleBlock(block) {
    let event = 'message'
    const dataLines = []

    for (const rawLine of block.split(/\r?\n/)) {
      const line = rawLine.trimStart()
      if (!line || line.startsWith(':')) continue // 忽略心跳注释行
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart())
    }

    if (!dataLines.length) return
    let json
    try {
      json = JSON.parse(dataLines.join('\n'))
    } catch {
      return // 半截数据或非 JSON 数据直接忽略，等待下一块
    }

    if (event === 'delta') text.value += json.text || ''
    else if (event === 'done') {
      text.value = json.content || text.value
      result.value = json
    } else if (event === 'error') {
      error.value = json.message || '生成失败'
    }
  }

  // 处理上游流结束时缓冲区里最后一条不完整的消息
  function flushBuffer(buf) {
    const tail = buf.trim()
    if (!tail) return
    if (tail.includes('event:') && tail.includes('data:') && !tail.endsWith('\n\n')) {
      handleBlock(tail)
    }
  }

  async function start(body) {
    if (streaming.value) return
    text.value = ''
    error.value = ''
    result.value = null
    stopped.value = false
    streaming.value = true
    controller = new AbortController()

    try {
      const res = await fetch(`${BASE}/api/copy/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      if (!res.ok) {
        // 参数校验失败时后端返回普通 JSON
        const data = await res.json().catch(() => ({}))
        throw new Error(data.message || `请求失败（${res.status}）`)
      }
      if (!res.body) throw new Error('当前浏览器不支持流式响应')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buf += decoder.decode(value, { stream: true })
        const blocks = buf.split(/\r?\n\r?\n/)
        buf = blocks.pop() // 末尾不完整的块留到下一轮
        blocks.forEach(handleBlock)
      }
      flushBuffer(buf)
    } catch (e) {
      if (e.name === 'AbortError') stopped.value = true
      else error.value = e.message || '生成失败'
    } finally {
      streaming.value = false
      controller = null
    }
  }

  // 用户点“停止生成”：浏览器断开连接，后端 res.on('close') 会同步中断上游请求
  const stop = () => controller?.abort()

  return { text, streaming, stopped, error, result, start, stop }
}
