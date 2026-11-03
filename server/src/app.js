// 后端服务入口：初始化 Express、注册中间件与路由、连接 MongoDB 后启动 HTTP 服务
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { connectDB } from './config/db.js'
import routes from './routes/index.js'
import { UPLOAD_DIR } from './middlewares/upload.js'

const app = express()
app.disable('x-powered-by')

// AI 配置启动自检：只提示模型/变量是否匹配，不打印任何 Key 值
const visionModel = process.env.VISION_MODEL || 'qwen-vl-max'
if (/deepseek|qwen-plus|qwen-turbo|^qwen-max$/i.test(visionModel)) {
  console.warn(
    `[warn] VISION_MODEL=${visionModel} 可能是纯文本模型，识图需要多模态模型（如 qwen-vl-max）`
  )
}
if (!process.env.DASHSCOPE_API_KEY && !process.env.IMAGE_API_KEY) {
  console.warn(
    '[warn] 未显式配置 DASHSCOPE_API_KEY / IMAGE_API_KEY，识图与生图将回退到 LLM_API_KEY；请确认该 Key 属于百炼'
  )
}

// 跨域配置：CORS_ORIGIN 支持用逗号配置多个来源；未配置或配置为 * 时允许所有来源
// 必须放在 /uploads 静态目录之前，否则浏览器端 ZIP 打包取图会跨域失败
const configuredOrigins = process.env.CORS_ORIGIN?.trim()
const corsOrigin =
  !configuredOrigins || configuredOrigins === '*'
    ? '*'
    : configuredOrigins.split(',').map((item) => item.trim()).filter(Boolean)
app.use(cors({ origin: corsOrigin }))
// 请求体解析：JSON 上限 2MB（商品信息与文案请求体都很小）
app.use(express.json({ limit: '2mb' }))
app.use(express.urlencoded({ extended: true }))

// 上传目录对外只读访问，前端通过 /uploads/文件名 加载图片
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }))

// 所有业务接口统一挂载在 /api 前缀下
app.use('/api', routes)

// 未匹配到任何路由：返回统一结构，避免默认 HTML 404 页面
app.use((req, res) => {
  res.status(404).json({ code: 4004, message: '接口不存在' })
})

// 统一错误处理：必须放在所有路由之后，按 { code, message } 结构返回
app.use((err, req, res, next) => {
  // multer 的限制类错误默认没有 status，这里翻译成可读提示
  if (err.name === 'MulterError') {
    const map = {
      LIMIT_FILE_SIZE: '单张图片不能超过 5MB',
      LIMIT_FILE_COUNT: '最多上传 5 张图片',
      LIMIT_UNEXPECTED_FILE: '上传字段名应为 images',
    }
    return res.status(400).json({ code: 4001, message: map[err.code] || err.message })
  }
  // 请求体不是合法 JSON 时，body-parser 会抛出语法错误
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ code: 4001, message: '请求体不是合法的 JSON' })
  }

  // 4xx 属于业务校验失败，不打印堆栈；5xx 才需要记录服务端异常
  if (!err.status || err.status >= 500) console.error('[error]', err)
  res.status(err.status || 500).json({
    code: err.code || 5001,
    message: err.message || '服务器内部错误',
  })
})

const port = process.env.PORT || 3000

// 先连接数据库，成功后再监听端口，避免数据库不可用时服务“假启动”
connectDB()
  .then(() => app.listen(port, () => console.log(`[server] http://localhost:${port}`)))
  .catch((e) => {
    console.error('[启动失败]', e.message)
    process.exit(1)
  })
