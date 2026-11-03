// Token 审计模型：记录每次大模型调用的用途、模型、用量、耗时与成败
import mongoose from 'mongoose'

const tokenLogSchema = new mongoose.Schema(
  {
    purpose: {
      type: String,
      enum: ['vision', 'copy', 'prompt', 'image', 'chat'],
      index: true,
    },
    model: String,
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    success: { type: Boolean, default: true },
    latencyMs: Number,
    errorMessage: String,
    demo: { type: Boolean, default: false }, // 演示数据标记：看板必须显式提示
  },
  { timestamps: true }
)

// 看板按天聚合与时间范围过滤都依赖 createdAt
tokenLogSchema.index({ createdAt: 1 })

export default mongoose.model('TokenLog', tokenLogSchema)
