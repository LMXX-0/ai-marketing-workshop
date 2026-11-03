// 文案控制器：非流式生成 + SSE 流式生成（逐字推送、完成入库、断开中断上游）
import Product from '../models/Product.js'
import MarketingAsset from '../models/MarketingAsset.js'
import { generateCopy } from '../services/copyService.js'
import { buildCopyMessages } from '../services/promptBuilder.js'
import { streamChat } from '../services/llmClient.js'
import { findViolations, maskViolations } from '../middlewares/compliance.js'

// POST /api/copy/generate：非流式，返回完整文案与合规提示
export async function generate(req, res, next) {
  try {
    const { productId, language, channel, extra } = req.body
    const product = await Product.findById(productId).catch(() => null)
    if (!product) return res.status(404).json({ code: 4004, message: '商品不存在' })
    if (!product.aiAnalysis?.core_selling_points?.length) {
      return res.status(400).json({ code: 4001, message: '请先对该商品执行“AI 一键识别”' })
    }

    const data = await generateCopy({ product, language, channel, extra })
    // 非流式接口同样入库，便于和流式结果一起在“历史文案”中管理
    const asset = await MarketingAsset.create({
      productId,
      type: 'copy',
      language,
      channel,
      content: data.content,
      warnings: data.warnings,
      status: 'done',
    })
    res.json({ code: 0, message: 'ok', data: { ...data, assetId: asset._id } })
  } catch (e) {
    next(e)
  }
}

// POST /api/copy/stream：SSE 流式生成
export async function stream(req, res) {
  const { productId, language, channel, extra } = req.body

  // 1) 参数校验必须在开启 SSE 之前完成，仍然返回普通 JSON 错误
  const product = await Product.findById(productId).catch(() => null)
  if (!product) return res.status(404).json({ code: 4004, message: '商品不存在' })
  if (!product.aiAnalysis?.core_selling_points?.length) {
    return res.status(400).json({ code: 4001, message: '请先对该商品执行“AI 一键识别”' })
  }

  let messages
  try {
    messages = buildCopyMessages({ product, language, channel, extra })
  } catch (e) {
    return res.status(e.status || 400).json({ code: e.code || 4001, message: e.message })
  }

  // 2) 开启 SSE：关闭缓存与代理缓冲，保证逐字到达浏览器
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // 告诉 Nginx 不要缓冲
  })
  res.flushHeaders()

  const send = (event, data) => {
    if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  // 3) 用户点“停止生成”时浏览器断开连接，同步中断上游请求，避免白白消耗额度
  const upstream = new AbortController()
  let clientGone = false
  res.on('close', () => {
    if (!res.writableEnded) {
      clientGone = true
      upstream.abort()
    }
  })

  // 心跳注释行：避免长连接被中间代理按空闲超时断开
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n')
  }, 15000)
  heartbeat.unref?.()

  let full = ''
  try {
    for await (const event of streamChat({
      model: process.env.TEXT_MODEL || 'qwen-plus',
      messages,
      temperature: 0.8,
      purpose: 'copy',
      signal: upstream.signal,
    })) {
      if (event.type === 'delta') {
        full += event.text
        send('delta', { text: event.text })
      }
    }

    // 4) 生成完毕：输出层合规遮蔽 → 入库 → 通知前端
    const warnings = findViolations(full)
    const content = maskViolations(full)
    const asset = await MarketingAsset.create({
      productId,
      type: 'copy',
      language,
      channel,
      content,
      warnings,
      status: 'done',
    })
    send('done', { assetId: asset._id, content, warnings })
  } catch (e) {
    // 浏览器主动断开属于正常停止，不再回写错误事件
    if (!clientGone) send('error', { message: e.message || '生成失败' })
  } finally {
    clearInterval(heartbeat)
    if (!res.writableEnded) res.end()
  }
}
