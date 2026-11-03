// 营销资产控制器：查询与删除 AI 生成的文案/场景图
import fs from 'fs'
import path from 'path'
import mongoose from 'mongoose'
import MarketingAsset from '../models/MarketingAsset.js'
import { UPLOAD_DIR } from '../middlewares/upload.js'

// GET /api/assets?productId=&type=&limit=
export async function listAssets(req, res, next) {
  try {
    const { productId, type, limit } = req.query
    const filter = {}
    if (productId) {
      if (!mongoose.isValidObjectId(productId)) {
        return res.status(400).json({ code: 4001, message: '商品 ID 格式不正确' })
      }
      filter.productId = productId
    }
    if (type) {
      if (!['copy', 'image'].includes(type)) {
        return res.status(400).json({ code: 4001, message: '资产类型仅支持 copy / image' })
      }
      filter.type = type
    }

    const size = Math.min(Math.max(parseInt(limit) || 100, 1), 200)
    const list = await MarketingAsset.find(filter)
      .sort({ createdAt: -1 })
      .limit(size)
      .populate('productId', 'name category audience')
    res.json({ code: 0, message: 'ok', data: list })
  } catch (e) {
    next(e)
  }
}

// 删除图片资产时同步清理本地文件，避免 uploads 目录无限增长
async function removeLocalImage(imageUrl) {
  if (!imageUrl?.startsWith('/uploads/')) return
  const uploadRoot = path.resolve(UPLOAD_DIR)
  const target = path.resolve(uploadRoot, imageUrl.slice('/uploads/'.length))
  if (!target.startsWith(uploadRoot + path.sep)) return
  await fs.promises.unlink(target).catch(() => {})
}

// DELETE /api/assets/:id
export async function removeAsset(req, res, next) {
  try {
    const asset = await MarketingAsset.findById(req.params.id).catch(() => null)
    if (!asset) return res.status(404).json({ code: 4004, message: '资产不存在' })

    if (asset.type === 'image') await removeLocalImage(asset.imageUrl)
    await asset.deleteOne()
    res.json({ code: 0, message: 'ok', data: { id: req.params.id } })
  } catch (e) {
    next(e)
  }
}
