<script setup>
// 商品瀑布流列表：多列布局展示首图、名称、品类与受众，支持 AI 识别与 ZIP 导出
import { onMounted, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useProductStore } from '../stores/product'
import { analyzeProduct } from '../api/product'
import { exportPack } from '../utils/exportPack'

const store = useProductStore()
const router = useRouter()
// 图片是后端相对路径，开发环境需拼接后端地址才能加载
const base = import.meta.env.VITE_API_BASE ?? ''
const imgUrl = (p) => base + p

// 每个商品独立的识别 loading，避免整页 loading 或被连点重复计费
const analyzing = reactive({})
const exporting = reactive({})

async function runAnalyze(p) {
  analyzing[p._id] = true
  try {
    const res = await analyzeProduct(p._id)
    p.aiAnalysis = res.data // 只更新当前卡片，无需整页刷新
    ElMessage.success('识别完成')
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    analyzing[p._id] = false
  }
}

async function doExport(p) {
  exporting[p._id] = true
  try {
    const result = await exportPack(p)
    ElMessage.success(`已导出 ${result.images} 张场景图、${result.copies} 条文案`)
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    exporting[p._id] = false
  }
}

// 带着商品 ID 跳到文案工坊，减少重复选择
function goCopy(p) {
  router.push({ path: '/copy', query: { productId: p._id } })
}

// 暴露 reload 供父组件在上传成功后刷新
defineExpose({ reload: () => store.load() })
onMounted(() => store.load())
</script>

<template>
  <div v-loading="store.loading" class="product-panel">
    <el-empty
      v-if="!store.loading && !store.list.length"
      description="还没有商品，先上传一个吧"
    />
    <div v-else class="waterfall">
      <el-card
        v-for="p in store.list"
        :key="p._id"
        shadow="hover"
        class="item"
        :body-style="{ padding: 0 }"
      >
        <el-image
          :src="imgUrl(p.images[0])"
          :preview-src-list="p.images.map(imgUrl)"
          fit="cover"
          class="cover"
          lazy
        />
        <div class="info">
          <h4>{{ p.name }}</h4>
          <div class="tags">
            <el-tag v-if="p.category" size="small">{{ p.category }}</el-tag>
            <el-tag v-if="p.audience" size="small" type="success">{{ p.audience }}</el-tag>
          </div>
          <div class="time">{{ new Date(p.createdAt).toLocaleString() }}</div>

          <div class="actions">
            <el-button
              size="small"
              type="primary"
              plain
              :loading="analyzing[p._id]"
              @click="runAnalyze(p)"
            >
              {{ p.aiAnalysis?.core_selling_points?.length ? '重新识别' : 'AI 一键识别' }}
            </el-button>
            <el-button size="small" plain :loading="exporting[p._id]" @click="doExport(p)">
              导出营销包
            </el-button>
            <el-button size="small" link type="primary" @click="goCopy(p)">写文案 →</el-button>
          </div>

          <!-- 识别结果：外观（蓝）、卖点（绿）、场景（橙）三类标签 -->
          <div v-if="p.aiAnalysis?.core_selling_points?.length" class="ai-result">
            <div class="ai-title">外观特征</div>
            <div>
              <el-tag v-for="t in p.aiAnalysis.visual_elements" :key="t" class="tag">{{ t }}</el-tag>
            </div>
            <div class="ai-title">核心卖点</div>
            <div>
              <el-tag
                v-for="t in p.aiAnalysis.core_selling_points"
                :key="t"
                type="success"
                class="tag"
              >{{ t }}</el-tag>
            </div>
            <div class="ai-title">场景建议</div>
            <div>
              <el-tag
                v-for="t in p.aiAnalysis.scene_suggestions"
                :key="t"
                type="warning"
                class="tag"
              >{{ t }}</el-tag>
            </div>
          </div>
        </div>
      </el-card>
    </div>
  </div>
</template>

<style scoped>
.product-panel {
  min-height: 200px;
}
.waterfall {
  column-count: 3;
  column-gap: 16px;
}
.item {
  break-inside: avoid;
  margin-bottom: 16px;
}
.cover {
  width: 100%;
  display: block;
}
.info {
  padding: 12px;
}
.info h4 {
  margin: 0 0 8px;
}
.tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.time {
  margin-top: 8px;
  color: #999;
  font-size: 12px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
}
.actions .el-button + .el-button {
  margin-left: 0;
}
.ai-result {
  margin-top: 10px;
}
.ai-title {
  margin: 8px 0 4px;
  font-size: 12px;
  color: #666;
}
.tag {
  margin: 0 6px 6px 0;
  height: auto;
  white-space: normal;
  padding: 4px 8px;
}
@media (max-width: 900px) {
  .waterfall {
    column-count: 2;
  }
}
@media (max-width: 560px) {
  .waterfall {
    column-count: 1;
  }
}
</style>
