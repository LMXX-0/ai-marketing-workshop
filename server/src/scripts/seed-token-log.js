// 可选：补充近 7 天演示数据。演示数据必须标记 demo:true，并在看板上明确提示
// 用法：node src/scripts/seed-token-log.js          # 插入 7 天演示数据
//       node src/scripts/seed-token-log.js --clear  # 清除全部演示数据
import 'dotenv/config'
import mongoose from 'mongoose'
import TokenLog from '../models/TokenLog.js'

const purposes = ['vision', 'copy', 'prompt', 'image']

async function main() {
  const uri = process.env.MONGO_URI
  if (!uri) throw new Error('缺少 MONGO_URI 环境变量')
  await mongoose.connect(uri)

  if (process.argv.includes('--clear')) {
    const result = await TokenLog.deleteMany({ demo: true })
    console.log(`已清除演示数据 ${result.deletedCount} 条`)
    return
  }

  const docs = []
  for (let day = 6; day >= 1; day--) {
    for (let i = 0; i < 8; i++) {
      const purpose = purposes[i % purposes.length]
      const createdAt = new Date(Date.now() - day * 24 * 3600 * 1000 + i * 3600 * 1000)
      docs.push({
        purpose,
        model: 'demo',
        success: Math.random() > 0.1,
        promptTokens: purpose === 'image' ? 0 : 300 + Math.floor(Math.random() * 900),
        completionTokens: purpose === 'image' ? 0 : 200 + Math.floor(Math.random() * 700),
        latencyMs: 1000 + Math.floor(Math.random() * 4000),
        demo: true,
        createdAt,
        updatedAt: createdAt,
      })
    }
  }

  await TokenLog.insertMany(docs)
  console.log(`已插入演示数据 ${docs.length} 条（demo:true，看板会提示“含演示数据”）`)
}

main()
  .catch((e) => {
    console.error('[seed] 失败：', e.message)
    process.exitCode = 1
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {})
  })
