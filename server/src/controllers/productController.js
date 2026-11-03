// 商品控制器：创建商品（含多图路径入库）、分页查询与 AI 视觉分析
import Product from '../models/Product.js'
import { analyzeProduct } from '../services/visionService.js'

// POST /api/products：multipart/form-data，字段 name/audience/category + 多张 images
export async function createProduct(req, res, next) {
  try {
    const { name, audience = '', category = '' } = req.body
    if (!name?.trim()) return res.status(400).json({ code: 4001, message: '商品名称不能为空' })
    if (!req.files?.length) return res.status(400).json({ code: 4001, message: '请至少上传一张图片' })

    // 只保存可由 /uploads 静态目录访问的相对路径，不暴露服务器磁盘结构
    const images = req.files.map((f) => '/uploads/' + f.filename)
    const product = await Product.create({ name, audience, category, images })
    res.json({ code: 0, message: 'ok', data: product })
  } catch (e) {
    next(e)
  }
}

// GET /api/products：按创建时间倒序分页返回，size 上限 50 防止一次拉取过多
export async function listProducts(req, res, next) {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1)
    const size = Math.min(parseInt(req.query.size) || 20, 50)
    const [list, total] = await Promise.all([
      Product.find().sort({ createdAt: -1 }).skip((page - 1) * size).limit(size),
      Product.countDocuments(),
    ])
    res.json({ code: 0, message: 'ok', data: { list, total, page, size } })
  } catch (e) {
    next(e)
  }
}

// POST /api/products/:id/analyze：调用多模态模型识别外观、卖点与场景，并回写商品
export async function analyze(req, res, next) {
  try {
    // findById 遇到非法 id 会抛 CastError，这里统一按“商品不存在”处理
    const product = await Product.findById(req.params.id).catch(() => null)
    if (!product) return res.status(404).json({ code: 4004, message: '商品不存在' })

    const result = await analyzeProduct(product)
    product.aiAnalysis = { ...result, analyzedAt: new Date() }
    await product.save()
    res.json({ code: 0, message: 'ok', data: product.aiAnalysis })
  } catch (e) {
    next(e)
  }
}
