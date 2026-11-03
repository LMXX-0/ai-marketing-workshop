// 营销合规中间件：输入层拦截 + 输出层检测/遮蔽
// 正则只是兜底，降低违规概率主要靠 Prompt 中的事实边界与禁用词约束
const BANNED = [
  // 中文绝对化用语、极端营销词
  /最(好|佳|强|低|高|大|优|先进)/g,
  /第一|销量第一|排名第一|全网第一/g,
  /顶级|极致|史上|万能|唯一|独家|国家级|世界级|全球领先|遥遥领先/g,
  /100%|百分之百|零风险|绝对安全|绝对有效|永久/g,
  /根治|治愈|包治|药效|疗效|立即见效|立竿见影/g,
  /全网最低|史上最低|史上最便宜/g,
  // 英文绝对化用语
  /\b(best in the world|world'?s best|no\.?\s?1|number one|guaranteed|miracle|cure[sd]?|risk[- ]free|instant results|top[- ]rated|unbeatable)\b/gi,
  // 日文、西班牙文常见夸张表达（面向多语言出海场景）
  /世界一|最高級|完璧|絶対/g,
  /\b(el mejor|la mejor|garantizado|milagro|100% efectivo|de por vida)\b/gi,
]

export function findViolations(text = '') {
  const source = String(text || '')
  const hits = new Set()
  for (const re of BANNED) {
    re.lastIndex = 0
    const matched = source.match(re)
    if (matched) matched.forEach((word) => hits.add(word))
    re.lastIndex = 0 // 避免 g 标志的 lastIndex 影响下一次调用
  }
  return [...hits]
}

export function maskViolations(text = '') {
  return BANNED.reduce(
    (current, re) => current.replace(re, (word) => '*'.repeat(word.length)),
    String(text || '')
  )
}

// 输入拦截：用户自定义补充要求里出现违规词时直接拒绝，不把违规词送进模型
export function inputGuard(fields = ['extra']) {
  return (req, res, next) => {
    for (const field of fields) {
      const hits = findViolations(req.body?.[field] || '')
      if (hits.length) {
        return res.status(400).json({
          code: 4003,
          message: `补充要求包含敏感或极端营销词：${hits.join('、')}`,
        })
      }
    }
    next()
  }
}
