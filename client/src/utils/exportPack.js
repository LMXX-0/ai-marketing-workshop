// ZIP 营销包导出：场景图 + 多语言文案 + README，浏览器端打包下载
import JSZip from 'jszip'
import { saveAs } from 'file-saver'
import { fetchAssets } from '../api/asset'

const BASE = import.meta.env.VITE_API_BASE ?? ''
const safeName = (name = '商品') => name.replace(/[\\/:*?"<>|]/g, '_').trim() || '商品'

function imageExt(url = '') {
  const match = url.match(/\.(png|jpe?g|webp)(?:\?|$)/i)
  const ext = (match?.[1] || 'png').toLowerCase()
  return ext === 'jpeg' ? 'jpg' : ext
}

export async function exportPack(product) {
  const assets = (await fetchAssets({ productId: product._id })).data.filter(
    (asset) => asset.status === 'done'
  )
  const images = assets.filter((asset) => asset.type === 'image')
  const copies = assets.filter((asset) => asset.type === 'copy')

  if (!images.length && !copies.length) {
    throw new Error('该商品还没有可导出的素材，请先生成文案或场景图')
  }

  const rootName = safeName(product.name) + '-营销包'
  const zip = new JSZip()
  const folder = zip.folder(rootName)

  // 图片同源下载为 Blob 后放进 images/（后端 CORS 在 /uploads 之前已开启）
  await Promise.all(
    images.map(async (asset, index) => {
      const res = await fetch(BASE + asset.imageUrl)
      if (!res.ok) throw new Error('下载图片失败：' + asset.imageUrl)
      folder.file(
        `images/scene-${index + 1}.${imageExt(asset.imageUrl)}`,
        await res.blob()
      )
    })
  )

  // 每条文案保存为一个 .txt
  copies.forEach((asset, index) => {
    folder.file(
      `copy/${asset.channel || 'copy'}-${asset.language || 'na'}-${index + 1}.txt`,
      asset.content || ''
    )
  })

  const copyLines = copies.map(
    (asset) => `- ${asset.channel}/${asset.language}：${asset.content?.length || 0} 字符`
  )
  folder.file(
    'README.txt',
    [
      `商品：${product.name}`,
      `品类：${product.category || '未填写'}`,
      `受众：${product.audience || '未填写'}`,
      `导出时间：${new Date().toLocaleString()}`,
      `场景图：${images.length} 张`,
      `文案：${copies.length} 条`,
      '',
      '文案清单：',
      ...copyLines,
      '',
      '说明：素材由 AI 生成，投放前请按目标市场广告规范人工复核。',
      '',
    ].join('\n')
  )

  // 从 zip 根生成，压缩包内保留「商品名-营销包/」这一层，与约定的目录结构一致
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  saveAs(blob, rootName + '.zip')

  return { images: images.length, copies: copies.length }
}
