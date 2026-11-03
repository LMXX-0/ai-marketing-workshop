<script setup>
// 文案工坊：选择商品 / 语言 / 渠道，SSE 流式生成，并管理历史文案
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useProductStore } from '../stores/product'
import { useCopyStream } from '../utils/useCopyStream'
import { deleteAsset, fetchAssets } from '../api/asset'
import MarkdownView from '../components/MarkdownView.vue'

const store = useProductStore()
const route = useRoute()
const base = import.meta.env.VITE_API_BASE ?? ''

const form = reactive({ productId: '', language: 'en', channel: 'amazon', extra: '' })
const { text, streaming, stopped, error, result, start, stop } = useCopyStream()

const languages = [
  { value: 'en', label: 'English (US)' },
  { value: 'ja', label: '日本語' },
  { value: 'es', label: 'Español (LatAm)' },
]
const channels = [
  { value: 'amazon', label: 'Amazon 详情页' },
  { value: 'tiktok', label: 'TikTok 短视频' },
  { value: 'instagram', label: 'Instagram 帖子' },
]

const channelLabel = (value) => channels.find((item) => item.value === value)?.label || value
const languageLabel = (value) => languages.find((item) => item.value === value)?.label || value

// 只有完成 AI 识别、拿到核心卖点的商品才能生成文案
const readyProducts = computed(() =>
  store.list.filter((item) => item.aiAnalysis?.core_selling_points?.length)
)
const selectedProduct = computed(() => store.list.find((item) => item._id === form.productId))

const assets = ref([])
const loadingAssets = ref(false)
const viewing = ref(null)
const drawerVisible = ref(false)
const deleting = reactive({})

async function loadAssets() {
  loadingAssets.value = true
  try {
    assets.value = (await fetchAssets({ type: 'copy' })).data
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    loadingAssets.value = false
  }
}

function run() {
  if (!form.productId) return ElMessage.warning('请先选择商品')
  if (!selectedProduct.value?.aiAnalysis?.core_selling_points?.length) {
    return ElMessage.warning('该商品还没有 AI 卖点，请先在素材中心执行“AI 一键识别”')
  }
  start({ ...form })
}

function viewDetail(row) {
  viewing.value = row
  drawerVisible.value = true
}

async function copyText(row) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(row.content || '')
    } else {
      // 局域网 HTTP 访问时 clipboard 不可用，降级为选中复制
      const textarea = document.createElement('textarea')
      textarea.value = row.content || ''
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    ElMessage.success('已复制到剪贴板')
  } catch {
    ElMessage.error('复制失败，请打开详情手动复制')
  }
}

async function remove(row) {
  try {
    await ElMessageBox.confirm('确定删除这条文案吗？删除后不可恢复。', '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }

  deleting[row._id] = true
  try {
    await deleteAsset(row._id)
    ElMessage.success('已删除')
    await loadAssets()
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    deleting[row._id] = false
  }
}

// 流式生成完成后自动刷新历史文案
watch(result, (value) => {
  if (value) loadAssets()
})

onMounted(async () => {
  await store.load()
  loadAssets()
  const queryId = typeof route.query.productId === 'string' ? route.query.productId : ''
  if (queryId && store.list.some((item) => item._id === queryId)) form.productId = queryId
  else if (readyProducts.value[0]) form.productId = readyProducts.value[0]._id
})
</script>

<template>
  <div class="copy-studio">
    <div class="page-head">
      <div>
        <h2>多语言文案工坊</h2>
        <p>按目标语言与发布渠道生成爆款文案，SSE 流式输出，完成后自动入库。</p>
      </div>
      <el-tag type="info" effect="plain">Amazon / TikTok / Instagram · 英 / 日 / 西</el-tag>
    </div>

    <el-row :gutter="20">
      <el-col :xs="24" :md="9" :lg="8">
        <el-card header="生成设置" class="panel-card">
          <el-form label-width="76px">
            <el-form-item label="商品">
              <el-select
                v-model="form.productId"
                placeholder="选择已识别卖点的商品"
                filterable
                style="width: 100%"
              >
                <el-option
                  v-for="item in readyProducts"
                  :key="item._id"
                  :label="item.name"
                  :value="item._id"
                />
              </el-select>
            </el-form-item>

            <div v-if="selectedProduct" class="product-preview">
              <el-image
                v-if="selectedProduct.images?.[0]"
                :src="base + selectedProduct.images[0]"
                fit="cover"
                class="thumb"
              />
              <div class="preview-main">
                <div class="preview-name">{{ selectedProduct.name }}</div>
                <div class="preview-meta">
                  {{ selectedProduct.category || '未分类' }} ·
                  {{ selectedProduct.audience || '通用受众' }}
                </div>
                <div class="preview-tags">
                  <el-tag
                    v-for="point in selectedProduct.aiAnalysis?.core_selling_points?.slice(0, 4)"
                    :key="point"
                    size="small"
                    type="success"
                  >{{ point }}</el-tag>
                </div>
              </div>
            </div>

            <el-alert
              v-if="!readyProducts.length"
              type="warning"
              :closable="false"
              show-icon
              title="还没有完成 AI 识别的商品"
              description="请先到素材中心上传商品并点击“AI 一键识别”。"
              style="margin-bottom: 16px"
            />

            <el-form-item label="目标语言">
              <el-radio-group v-model="form.language">
                <el-radio-button v-for="item in languages" :key="item.value" :value="item.value">
                  {{ item.label }}
                </el-radio-button>
              </el-radio-group>
            </el-form-item>

            <el-form-item label="发布渠道">
              <el-radio-group v-model="form.channel" class="channel-group">
                <el-radio-button v-for="item in channels" :key="item.value" :value="item.value">
                  {{ item.label }}
                </el-radio-button>
              </el-radio-group>
            </el-form-item>

            <el-form-item label="补充要求">
              <el-input
                v-model="form.extra"
                type="textarea"
                :rows="3"
                maxlength="200"
                show-word-limit
                placeholder="例如：突出轻便与通勤场景；语气更年轻化（不得包含绝对化、医疗功效等违规词）"
              />
            </el-form-item>

            <el-form-item>
              <el-button v-if="!streaming" type="primary" :disabled="!readyProducts.length" @click="run">
                生成文案
              </el-button>
              <el-button v-else type="danger" plain @click="stop">停止生成</el-button>
              <span v-if="streaming" class="streaming-hint">正在流式输出…</span>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>

      <el-col :xs="24" :md="15" :lg="16">
        <el-card class="panel-card result-card">
          <template #header>
            <div class="card-head">
              <span>实时生成结果</span>
              <div class="card-head-right">
                <el-tag v-if="streaming" type="primary" effect="dark" size="small">生成中</el-tag>
                <el-tag v-else-if="result" type="success" size="small">已保存</el-tag>
                <el-tag v-else-if="stopped" type="info" size="small">已停止</el-tag>
                <span v-if="text" class="count">{{ text.length }} 字符</span>
              </div>
            </div>
          </template>

          <el-alert
            v-if="error"
            type="error"
            show-icon
            :closable="false"
            :title="error"
            style="margin-bottom: 12px"
          />
          <el-alert
            v-if="stopped"
            type="info"
            show-icon
            :closable="false"
            title="已停止生成：本次内容未保存到历史文案，可重新生成。"
            style="margin-bottom: 12px"
          />
          <el-alert
            v-if="result?.warnings?.length"
            type="warning"
            show-icon
            :closable="false"
            :title="'输出层已遮蔽敏感词：' + result.warnings.join('、')"
            style="margin-bottom: 12px"
          />

          <MarkdownView v-if="text" :source="text" :streaming="streaming" />
          <el-empty v-else description="选择商品、语言与渠道后点击“生成文案”，结果会在这里逐字出现" />
        </el-card>
      </el-col>
    </el-row>

    <el-card class="panel-card history-card">
      <template #header>
        <div class="card-head">
          <span>历史文案</span>
          <div class="card-head-right">
            <span class="muted">共 {{ assets.length }} 条</span>
            <el-button link type="primary" @click="loadAssets">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loadingAssets" :data="assets" empty-text="暂无文案">
        <el-table-column label="商品" min-width="150">
          <template #default="{ row }">{{ row.productId?.name || '商品已删除' }}</template>
        </el-table-column>
        <el-table-column label="语言" width="120">
          <template #default="{ row }">{{ languageLabel(row.language) }}</template>
        </el-table-column>
        <el-table-column label="渠道" width="140">
          <template #default="{ row }">{{ channelLabel(row.channel) }}</template>
        </el-table-column>
        <el-table-column label="合规" width="90">
          <template #default="{ row }">
            <el-tag v-if="row.warnings?.length" type="warning" size="small">
              {{ row.warnings.length }} 处
            </el-tag>
            <span v-else class="muted">通过</span>
          </template>
        </el-table-column>
        <el-table-column label="生成时间" width="180">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="viewDetail(row)">查看</el-button>
            <el-button link type="primary" @click="copyText(row)">复制</el-button>
            <el-button link type="danger" :loading="deleting[row._id]" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-drawer v-model="drawerVisible" title="文案详情" size="48%">
      <div class="drawer-meta">
        <el-tag size="small">{{ languageLabel(viewing?.language) }}</el-tag>
        <el-tag size="small" type="success">{{ channelLabel(viewing?.channel) }}</el-tag>
        <span class="muted">{{ viewing?.createdAt ? new Date(viewing.createdAt).toLocaleString() : '' }}</span>
      </div>
      <el-alert
        v-if="viewing?.warnings?.length"
        type="warning"
        show-icon
        :closable="false"
        :title="'已遮蔽敏感词：' + viewing.warnings.join('、')"
        style="margin: 12px 0"
      />
      <MarkdownView :source="viewing?.content" />
    </el-drawer>
  </div>
</template>

<style scoped>
.copy-studio {
  max-width: 1360px;
  margin: 0 auto;
}
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.page-head h2 {
  margin: 0 0 6px;
}
.page-head p {
  margin: 0;
  color: #606266;
  font-size: 14px;
}
.panel-card {
  border-radius: 10px;
}
.result-card {
  min-height: 520px;
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.card-head-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.count,
.muted {
  color: #909399;
  font-size: 13px;
}
.streaming-hint {
  margin-left: 10px;
  color: #409eff;
  font-size: 13px;
}
.product-preview {
  display: flex;
  gap: 12px;
  padding: 10px;
  margin-bottom: 16px;
  background: #f5f7fa;
  border-radius: 8px;
}
.thumb {
  width: 64px;
  height: 64px;
  border-radius: 6px;
  flex: none;
}
.preview-main {
  min-width: 0;
}
.preview-name {
  font-weight: 600;
  margin-bottom: 4px;
}
.preview-meta {
  color: #909399;
  font-size: 12px;
  margin-bottom: 6px;
}
.preview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.channel-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.history-card {
  margin-top: 20px;
}
.drawer-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
@media (max-width: 768px) {
  .page-head {
    flex-direction: column;
  }
}
</style>
