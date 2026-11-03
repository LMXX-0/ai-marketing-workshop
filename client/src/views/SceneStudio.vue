<script setup>
// 场景生图：选择商品与场景建议，下发异步任务，每 3 秒轮询状态并展示结果
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useProductStore } from '../stores/product'
import { generateImage, getImageTask } from '../api/image'
import { fetchAssets } from '../api/asset'

const store = useProductStore()
const route = useRoute()
const base = import.meta.env.VITE_API_BASE ?? ''

const productId = ref('')
const sceneIndex = ref(0)
const generating = ref(false)
const current = ref(null) // { prompt, scene, imageUrl, status }
const gallery = ref([])
const elapsed = ref(0)
const waitingTip = ref('')

let pollTimer = null
let elapsedTimer = null
let tries = 0
let busy = false
let startedAt = 0

const readyProducts = computed(() =>
  store.list.filter((item) => item.aiAnalysis?.scene_suggestions?.length)
)
const product = computed(() => store.list.find((item) => item._id === productId.value))
const scenes = computed(() => product.value?.aiAnalysis?.scene_suggestions || [])

function stopTimers() {
  clearInterval(pollTimer)
  clearInterval(elapsedTimer)
  pollTimer = null
  elapsedTimer = null
}

function startElapsed() {
  startedAt = Date.now()
  elapsed.value = 0
  clearInterval(elapsedTimer)
  elapsedTimer = setInterval(() => {
    elapsed.value = Math.floor((Date.now() - startedAt) / 1000)
  }, 1000)
}

function startPolling(assetId) {
  stopTimers()
  tries = 0
  busy = false
  startElapsed()
  waitingTip.value = '生图任务已下发，正在等待模型出图…'

  pollTimer = setInterval(async () => {
    if (busy) return
    busy = true
    tries += 1
    try {
      const { data } = await getImageTask(assetId)
      if (data.status === 'done') {
        stopTimers()
        generating.value = false
        current.value = { ...current.value, imageUrl: base + data.imageUrl, status: 'done' }
        waitingTip.value = ''
        ElMessage.success('场景主图生成完成')
        loadGallery()
      } else if (data.status === 'failed') {
        stopTimers()
        generating.value = false
        current.value = { ...current.value, status: 'failed' }
        waitingTip.value = ''
        ElMessage.error(data.message || '生成失败，请重试')
      } else if (tries >= 40) {
        // 3 秒 × 40 = 2 分钟，避免离开页面后无限轮询
        stopTimers()
        generating.value = false
        current.value = { ...current.value, status: 'pending' }
        waitingTip.value = '等待超时，可稍后在“已生成场景图”中查看结果'
        ElMessage.warning('等待超时，请稍后刷新已生成场景图')
      } else {
        waitingTip.value = `模型正在生成，已等待 ${elapsed.value} 秒…`
      }
    } catch (e) {
      stopTimers()
      generating.value = false
      waitingTip.value = ''
      ElMessage.error(e.message)
    } finally {
      busy = false
    }
  }, 3000)
}

async function run() {
  if (!productId.value) return ElMessage.warning('请先选择商品')
  if (!scenes.value.length) return ElMessage.warning('该商品没有场景建议，请先执行 AI 识别')

  generating.value = true
  current.value = null
  waitingTip.value = '正在用 LLM 扩写英文提示词…'
  try {
    const { data } = await generateImage({
      productId: productId.value,
      sceneIndex: sceneIndex.value,
    })
    current.value = { prompt: data.prompt, scene: data.scene, imageUrl: '', status: 'pending' }
    startPolling(data.assetId)
  } catch (e) {
    generating.value = false
    waitingTip.value = ''
    ElMessage.error(e.message)
  }
}

async function loadGallery() {
  try {
    const list = (await fetchAssets({ type: 'image' })).data
    gallery.value = list.filter((asset) => asset.status === 'done' && asset.imageUrl)
  } catch (e) {
    ElMessage.error(e.message)
  }
}

function onProductChange() {
  sceneIndex.value = 0
}

onMounted(async () => {
  await store.load()
  loadGallery()
  const queryId = typeof route.query.productId === 'string' ? route.query.productId : ''
  if (queryId && store.list.some((item) => item._id === queryId)) productId.value = queryId
  else if (readyProducts.value[0]) productId.value = readyProducts.value[0]._id
})

onBeforeUnmount(stopTimers)
</script>

<template>
  <div class="scene-studio">
    <div class="page-head">
      <div>
        <h2>AI 场景主图</h2>
        <p>把海外生活场景建议扩写为专业英文提示词，调用万相异步生图，前端轮询展示。</p>
      </div>
      <el-tag type="info" effect="plain">提示词扩写 · 异步任务 · 3 秒轮询</el-tag>
    </div>

    <el-row :gutter="20">
      <el-col :xs="24" :md="9" :lg="8">
        <el-card header="场景图设置" class="panel-card">
          <el-form label-width="70px">
            <el-form-item label="商品">
              <el-select
                v-model="productId"
                placeholder="选择已识别场景的商品"
                filterable
                style="width: 100%"
                @change="onProductChange"
              >
                <el-option
                  v-for="item in readyProducts"
                  :key="item._id"
                  :label="item.name"
                  :value="item._id"
                />
              </el-select>
            </el-form-item>

            <el-alert
              v-if="!readyProducts.length"
              type="warning"
              :closable="false"
              show-icon
              title="还没有可用的场景建议"
              description="请先到素材中心上传商品并完成“AI 一键识别”。"
              style="margin-bottom: 16px"
            />

            <el-form-item v-if="scenes.length" label="场景">
              <el-radio-group v-model="sceneIndex" class="scene-list">
                <el-radio v-for="(scene, index) in scenes" :key="index" :value="index">
                  {{ scene }}
                </el-radio>
              </el-radio-group>
            </el-form-item>

            <el-form-item>
              <el-button type="primary" :loading="generating" :disabled="!readyProducts.length" @click="run">
                生成场景主图
              </el-button>
            </el-form-item>
            <div class="tip">生图通常需要 15–60 秒，请勿连续点击；离开页面会自动停止轮询。</div>
          </el-form>
        </el-card>
      </el-col>

      <el-col :xs="24" :md="15" :lg="16">
        <el-card header="生成结果" class="panel-card result-card">
          <el-skeleton v-if="generating" animated>
            <template #template>
              <el-skeleton-item variant="image" style="width: 100%; height: 380px; border-radius: 8px" />
              <div style="margin-top: 14px">
                <el-skeleton-item variant="text" style="width: 70%" />
                <el-skeleton-item variant="text" style="width: 45%; margin-top: 8px" />
              </div>
            </template>
          </el-skeleton>

          <template v-else-if="current?.imageUrl">
            <el-image
              :src="current.imageUrl"
              :preview-src-list="[current.imageUrl]"
              fit="contain"
              class="scene-image"
            />
            <div class="scene-meta">
              <el-tag size="small" type="success">生成完成</el-tag>
              <span class="muted">场景：{{ current.scene }}</span>
            </div>
          </template>

          <el-empty v-else description="选择商品与场景后点击“生成场景主图”" />

          <div v-if="generating" class="waiting">
            <span class="spinner"></span>
            <span>{{ waitingTip }}</span>
          </div>

          <el-collapse v-if="current?.prompt" class="prompt-collapse">
            <el-collapse-item title="查看 AI 扩写的英文生图提示词" name="prompt">
              <p class="prompt-text">{{ current.prompt }}</p>
            </el-collapse-item>
          </el-collapse>
        </el-card>
      </el-col>
    </el-row>

    <el-card class="panel-card gallery-card">
      <template #header>
        <div class="card-head">
          <span>已生成场景图</span>
          <div class="card-head-right">
            <span class="muted">共 {{ gallery.length }} 张</span>
            <el-button link type="primary" @click="loadGallery">刷新</el-button>
          </div>
        </div>
      </template>

      <el-empty v-if="!gallery.length" description="暂无场景图，生成成功后会出现在这里" />
      <div v-else class="gallery">
        <figure v-for="item in gallery" :key="item._id" class="gallery-item">
          <el-image
            :src="base + item.imageUrl"
            :preview-src-list="gallery.map((g) => base + g.imageUrl)"
            fit="cover"
            class="gallery-image"
            preview-teleported
          />
          <figcaption>
            <span>{{ item.productId?.name || '商品' }}</span>
            <span class="muted">{{ new Date(item.createdAt).toLocaleDateString() }}</span>
          </figcaption>
        </figure>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.scene-studio {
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
}
.card-head-right {
  display: flex;
  align-items: center;
  gap: 10px;
}
.muted {
  color: #909399;
  font-size: 13px;
}
.scene-list {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.scene-list :deep(.el-radio) {
  height: auto;
  margin-right: 0;
  white-space: normal;
  align-items: flex-start;
}
.scene-image {
  width: 100%;
  max-height: 480px;
  border-radius: 8px;
  background: #f5f7fa;
}
.scene-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
}
.waiting {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  color: #409eff;
  font-size: 14px;
}
.spinner {
  width: 14px;
  height: 14px;
  border: 2px solid #c6e2ff;
  border-top-color: #409eff;
  border-radius: 50%;
  animation: scene-spin 0.9s linear infinite;
}
@keyframes scene-spin {
  to {
    transform: rotate(360deg);
  }
}
.prompt-collapse {
  margin-top: 14px;
}
.prompt-text {
  margin: 0;
  line-height: 1.8;
  color: #606266;
}
.tip {
  color: #909399;
  font-size: 12px;
  line-height: 1.6;
}
.gallery-card {
  margin-top: 20px;
}
.gallery {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.gallery-item {
  width: 200px;
  margin: 0;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
}
.gallery-image {
  width: 100%;
  height: 150px;
  display: block;
  background: #f5f7fa;
}
.gallery-item figcaption {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  font-size: 12px;
}
@media (max-width: 768px) {
  .page-head {
    flex-direction: column;
  }
}
</style>
