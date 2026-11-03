// 路由汇总入口：各业务模块的路由在此注册，由 app.js 统一挂载到 /api
import { Router } from 'express'
import { health } from '../controllers/healthController.js'
import { uploadImages } from '../middlewares/upload.js'
import { analyze, createProduct, listProducts } from '../controllers/productController.js'
import { generate as generateCopy, stream as streamCopy } from '../controllers/copyController.js'
import { listAssets, removeAsset } from '../controllers/assetController.js'
import { generate as generateImage, taskStatus } from '../controllers/imageController.js'
import { overview } from '../controllers/statsController.js'
import { inputGuard } from '../middlewares/compliance.js'

const router = Router()

// 健康检查：GET /api/health
router.get('/health', health)

// 商品素材：上传（先经过 multer 解析多图）与列表查询
router.post('/products', uploadImages, createProduct)
router.get('/products', listProducts)

// AI 视觉分析：识别指定商品的外观、卖点与场景
router.post('/products/:id/analyze', analyze)

// 文案引擎：非流式生成、SSE 流式生成（输入层合规拦截放在控制器之前）
router.post('/copy/generate', inputGuard(['extra']), generateCopy)
router.post('/copy/stream', inputGuard(['extra']), streamCopy)

// 营销资产：文案与场景图的查询、删除
router.get('/assets', listAssets)
router.delete('/assets/:id', removeAsset)

// 场景生图：下发异步任务 + 查询任务状态
router.post('/images/generate', generateImage)
router.get('/images/tasks/:assetId', taskStatus)

// 运营看板：Token 与调用成功率统计
router.get('/stats/overview', overview)

export default router
