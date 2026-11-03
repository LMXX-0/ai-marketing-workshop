// 生图控制器：下发异步任务 + 轮询任务状态 + 结果图落地
import Product from '../models/Product.js'
import MarketingAsset from '../models/MarketingAsset.js'
import { expandImagePrompt } from '../services/imagePromptService.js'
import { createImageTask, downloadImage, queryImageTask } from '../services/imageService.js'

const TIMEOUT_MS = 5 * 60 * 1000

// POST /api/images/generate  { productId, sceneIndex }
export async function generate(req, res, next) {
  try {
    const { productId } = req.body
    const sceneIndex = Number.parseInt(req.body.sceneIndex ?? 0, 10) || 0

    const product = await Product.findById(productId).catch(() => null)
    if (!product) return res.status(404).json({ code: 4004, message: '商品不存在' })

    const scene = product.aiAnalysis?.scene_suggestions?.[sceneIndex]
    if (!scene) {
      return res.status(400).json({
        code: 4001,
        message: '该商品没有可用的场景建议，请先执行“AI 一键识别”',
      })
    }

    const prompt = await expandImagePrompt({ product, scene })
    const taskId = await createImageTask(prompt)
    const asset = await MarketingAsset.create({
      productId,
      type: 'image',
      prompt,
      taskId,
      status: 'pending',
    })

    res.json({
      code: 0,
      message: 'ok',
      data: { assetId: asset._id, prompt, scene },
    })
  } catch (e) {
    next(e)
  }
}

// GET /api/images/tasks/:assetId
export async function taskStatus(req, res, next) {
  try {
    const asset = await MarketingAsset.findById(req.params.assetId).catch(() => null)
    if (!asset || asset.type !== 'image') {
      return res.status(404).json({ code: 4004, message: '生图任务不存在' })
    }

    const reply = (extra = {}) =>
      res.json({
        code: 0,
        message: 'ok',
        data: { status: asset.status, imageUrl: asset.imageUrl, ...extra },
      })

    if (asset.status !== 'pending') return reply()

    // 超时任务直接落为失败，避免前端无限轮询
    if (Date.now() - new Date(asset.createdAt).getTime() > TIMEOUT_MS) {
      asset.status = 'failed'
      await asset.save()
      return reply({ message: '生成超时，请重试' })
    }

    if (!asset.taskId) {
      asset.status = 'failed'
      await asset.save()
      return reply({ message: '任务缺少 taskId，请重试' })
    }

    const result = await queryImageTask(asset.taskId)
    if (result.status === 'SUCCEEDED') {
      try {
        asset.imageUrl = await downloadImage(result.url)
        asset.status = 'done'
        await asset.save()
        return reply()
      } catch (e) {
        asset.status = 'failed'
        await asset.save()
        return reply({ message: e.message || '下载生成图片失败' })
      }
    }

    if (result.status === 'FAILED') {
      asset.status = 'failed'
      await asset.save()
      return reply({ message: result.message || '生图失败' })
    }

    // PENDING / RUNNING：继续等待下一次轮询
    reply()
  } catch (e) {
    next(e)
  }
}
