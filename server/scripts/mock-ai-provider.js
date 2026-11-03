// 本地 mock AI 服务（仅用于无 Key 的离线联调，不参与生产流程）
// 模拟：OpenAI 兼容的 chat/completions（含流式）、通义万相异步生图任务、结果图下载
// 用法：node scripts/mock-ai-provider.js
// 后端联调环境变量：
//   LLM_BASE_URL=http://127.0.0.1:4020/v1
//   DASHSCOPE_API_KEY=mock-key
//   IMAGE_API_BASE=http://127.0.0.1:4020/dashscope/api/v1
import http from 'http'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.MOCK_AI_PORT || 4000)
const pngPath = path.join(__dirname, 'mock-png.b64')
const pngBuffer = fs.existsSync(pngPath)
  ? Buffer.from(fs.readFileSync(pngPath, 'utf8').trim(), 'base64')
  : Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    )

const VISION_RESULT = {
  visual_elements: ['哑光深色外壳', '圆角矩形机身', '磨砂质感', '简约无logo设计'],
  core_selling_points: ['轻巧便携', '长续航快充', '防泼溅耐用', '适合通勤与户外'],
  scene_suggestions: [
    '清晨的纽约布鲁克林咖啡馆窗边，阳光洒在木质桌面上',
    '周末的东京代代木公园草坪，年轻人正在野餐',
    '拉美家庭客厅的午后，暖色灯光下整理随身物品',
  ],
}

function buildCopy(system) {
  const isAmazon = /Amazon listing/i.test(system)
  const isTikTok = /TikTok video script/i.test(system)
  const isInstagram = /Instagram caption/i.test(system)
  const isJa = /日本語/.test(system)
  const isEs = /Español/.test(system)

  if (isJa) {
    return `## 商品タイトル\n軽量で持ち運びやすいデザインの商品です。\n\n## 特徴\n- 毎日の通勤にちょうどいいサイズ\n- シンプルでどんな服装にも合う\n- 使いやすい収納 design\n\n毎日の暮らしに、そっと寄り添うアイテムです。`
  }
  if (isEs) {
    return `## Título del producto\nDiseño ligero y fácil de llevar para el día a día.\n\n## Beneficios\n- Tamaño práctico para el trabajo y el fin de semana\n- Estilo sencillo que combina con todo\n- Material resistente para el uso diario\n\nUna elección práctica para tu rutina.`
  }
  if (isAmazon) {
    return `## Title\nLightweight Everyday Carry Case — Simple, Durable, Ready for Commute and Travel\n\n## Bullet Points\n- **LIGHTWEIGHT AND PORTABLE**: Easy to carry in a backpack or tote.\n- **SIMPLE EVERYDAY DESIGN**: A clean look that fits workdays and weekends.\n- **READY FOR DAILY USE**: Practical size for commuting, travel and outdoor plans.\n- **COMFORTABLE TO ORGANIZE**: Keep daily essentials together in one place.\n- **UNDERSTATED STYLE**: No loud logos, easy to pair with different outfits.\n\n## Description\nA practical everyday case designed for people who move between home, office and the outdoors. The lightweight build keeps it easy to carry, while the clean shape makes it simple to match with your daily routine. It is a straightforward choice for organized commuting and weekend trips.\n\n## Search Keywords\neveryday case, lightweight organizer, commute accessory, travel pouch, simple design, daily carry`
  }
  if (isTikTok) {
    return `| Time | Visual | Voice-over | On-screen text |\n| --- | --- | --- | --- |\n| 0-3s | Close-up of the case on a café table | "POV: your bag finally has a home." | Wait for it… |\n| 3-10s | Quick cuts of packing a bag | "Lightweight, simple, and ready for the day." | Everyday carry |\n| 10-20s | Walking out of a subway station | "From commute to weekend, it just works." | Commute → weekend |\n| 20-30s | Product on a park bench | "Tap the link to see the details." | Shop now |\n\n#everydaycarry #commuteessentials #simpleliving`
  }
  if (isInstagram) {
    return `Small details make the everyday feel lighter. ✨\n\nA simple case for the commute, the café stop and the weekend walk — easy to carry, easy to pair, easy to keep organized. 🎒☕🌿\n\nWhat is the one thing you always carry with you? Tell us below. 👇\n\nSave this post for your next trip and check the link in bio for details.\n\n#everydaycarry #commuteessentials #simpleliving #citylife #weekendvibes #organizedlife #travelessentials #minimalstyle #dailyroutine #smalljoys`
  }
  return '# Marketing Copy\n\nA lightweight, simple everyday item for commuting and travel.\n\n- Easy to carry\n- Clean design\n- Ready for daily use'
}

function buildPromptExpansion() {
  return 'A matte dark rounded everyday case as the hero product on a sunlit Scandinavian café table, soft golden-hour sunlight with gentle rim light, rule of thirds composition, shallow depth of field at a 45-degree angle, 85mm lens f/1.8, commercial product photography, photorealistic, high detail, no text, no logo, no watermark.'
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

async function handleChat(req, res) {
  const body = JSON.parse((await readBody(req)) || '{}')
  const messages = body.messages || []
  const system = messages.find((m) => m.role === 'system')?.content || ''
  const hasImage = messages.some(
    (m) => Array.isArray(m.content) && m.content.some((part) => part.type === 'image_url')
  )

  if (hasImage) {
    console.log('[mock] vision 请求')
    return sendJson(res, 200, {
      id: 'mock-vision',
      model: body.model,
      choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(VISION_RESULT) } }],
      usage: { prompt_tokens: 680, completion_tokens: 120, total_tokens: 800 },
    })
  }

  if (/AI image prompt engineer/i.test(system)) {
    console.log('[mock] image prompt 请求')
    return sendJson(res, 200, {
      id: 'mock-prompt',
      model: body.model,
      choices: [{ index: 0, message: { role: 'assistant', content: buildPromptExpansion() } }],
      usage: { prompt_tokens: 210, completion_tokens: 95, total_tokens: 305 },
    })
  }

  const content = buildCopy(system)
  console.log('[mock] copy 请求', body.stream ? '（流式）' : '（非流式）', body.model)

  if (!body.stream) {
    return sendJson(res, 200, {
      id: 'mock-copy',
      model: body.model,
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 320, completion_tokens: 240, total_tokens: 560 },
    })
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  })

  const chunks = content.match(/[\s\S]{1,12}/g) || []
  for (const text of chunks) {
    res.write(
      `data: ${JSON.stringify({
        id: 'mock-copy',
        model: body.model,
        choices: [{ index: 0, delta: { content: text } }],
      })}\n\n`
    )
    await new Promise((resolve) => setTimeout(resolve, 12))
  }
  res.write(
    `data: ${JSON.stringify({
      id: 'mock-copy',
      choices: [],
      usage: { prompt_tokens: 320, completion_tokens: 240, total_tokens: 560 },
    })}\n\n`
  )
  res.write('data: [DONE]\n\n')
  res.end()
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  try {
    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { status: 'ok', mode: 'mock' })
    }
    if (req.method === 'POST' && url.pathname.endsWith('/chat/completions')) {
      return await handleChat(req, res)
    }
    if (req.method === 'POST' && url.pathname.endsWith('/image-synthesis')) {
      const body = JSON.parse((await readBody(req)) || '{}')
      console.log('[mock] 创建生图任务：', String(body.input?.prompt || '').slice(0, 60), '...')
      return sendJson(res, 200, { output: { task_id: 'mock-task-' + Date.now() }, request_id: 'mock' })
    }
    if (req.method === 'GET' && url.pathname.includes('/tasks/')) {
      // 用请求的 Host 拼图片地址：宿主机联调时是 127.0.0.1，容器联调时是 host.docker.internal
      const host = req.headers.host || `127.0.0.1:${PORT}`
      return sendJson(res, 200, {
        output: {
          task_status: 'SUCCEEDED',
          results: [{ url: `http://${host}/mock-scene.png` }],
        },
        request_id: 'mock',
      })
    }
    if (req.method === 'GET' && url.pathname === '/mock-scene.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': pngBuffer.length })
      return res.end(pngBuffer)
    }
    return sendJson(res, 404, { message: 'mock endpoint not found: ' + url.pathname })
  } catch (e) {
    console.error('[mock] 处理失败：', e)
    return sendJson(res, 500, { message: e.message })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock] AI provider 已启动：http://127.0.0.1:${PORT}`)
  console.log(`[mock] 图片：http://127.0.0.1:${PORT}/mock-scene.png`)
})
