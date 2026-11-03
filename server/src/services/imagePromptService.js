// 生图提示词服务：把中文场景建议扩写成专业英文提示词（主体/场景/光影/构图/镜头/风格）
import { chatCompletion } from './llmClient.js'

const SYSTEM = `You are a professional e-commerce photography art director and an AI image prompt engineer.
Turn the product information and scene idea into ONE English prompt for a text-to-image model.

Rules:
1. Output ONLY the prompt text. No quotes, no explanation, 60-110 words.
2. Cover these elements in order: subject (the product as the clear hero), scene and environment,
   lighting (e.g. soft golden-hour sunlight, rim light), composition (e.g. rule of thirds, shallow depth of field,
   45-degree angle), camera and lens (e.g. 85mm, f/1.8), style and quality
   (commercial product photography, photorealistic, high detail).
3. Place the scene in an overseas lifestyle context that fits the target audience.
4. Keep the product's real colors and shape according to the appearance description.
5. Do NOT include any text, logo, watermark, or close-up human faces.`

export async function expandImagePrompt({ product, scene }) {
  const analysis = product.aiAnalysis || {}
  const user = `Product: ${product.name}
Category: ${product.category || 'N/A'}
Target audience: ${product.audience || 'General consumers'}
Appearance: ${(analysis.visual_elements || []).join('; ')}
Selling points: ${(analysis.core_selling_points || []).join('; ')}
Scene idea (Chinese): ${scene}`

  const { content } = await chatCompletion({
    model: process.env.TEXT_MODEL || 'qwen-plus',
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: user },
    ],
    temperature: 0.7,
    purpose: 'prompt',
  })

  const prompt = content
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, '')
    .replace(/\s+/g, ' ')
  if (!prompt) throw new Error('提示词扩写结果为空，请重试')

  // 提交物要求能看到这段扩写日志
  console.log('[image-prompt] 场景：', scene)
  console.log('[image-prompt] 扩写后的提示词：', prompt)
  return prompt
}
