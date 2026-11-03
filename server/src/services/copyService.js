// 文案生成服务：拼装 Prompt、调用文本模型、对输出做合规检测与遮蔽
import { chatCompletion } from './llmClient.js'
import { buildCopyMessages } from './promptBuilder.js'
import { findViolations, maskViolations } from '../middlewares/compliance.js'

export async function generateCopy({ product, language, channel, extra }) {
  const messages = buildCopyMessages({ product, language, channel, extra })
  const result = await chatCompletion({
    model: process.env.TEXT_MODEL || 'qwen-plus',
    messages,
    temperature: 0.8,
    purpose: 'copy',
  })

  const warnings = findViolations(result.content)
  return {
    content: maskViolations(result.content),
    warnings,
    usage: result.usage,
    model: result.model,
  }
}
