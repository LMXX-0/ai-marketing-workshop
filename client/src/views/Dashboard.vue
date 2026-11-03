<script setup>
// 运营看板：ECharts 展示每日 Token 消耗、调用成功率与各功能明细
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import * as echarts from 'echarts'
import { ElMessage } from 'element-plus'
import { getOverview } from '../api/stats'

const data = ref(null)
const days = ref(7)
const loading = ref(false)
const lineEl = ref()
const pieEl = ref()
let line = null
let pie = null

const purposeLabels = {
  vision: 'AI 识图',
  copy: '文案生成',
  prompt: '提示词扩写',
  image: '场景生图',
  chat: '其他对话',
}
const purposeLabel = (purpose) => purposeLabels[purpose] || purpose || '未知'

function render() {
  const overview = data.value
  if (!overview || !lineEl.value || !pieEl.value) return

  line ||= echarts.init(lineEl.value)
  pie ||= echarts.init(pieEl.value)

  line.setOption(
    {
      title: { text: '每日 Token 消耗走势', left: 'center', textStyle: { fontSize: 15 } },
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, data: ['Prompt Tokens', 'Completion Tokens'] },
      grid: { left: 58, right: 24, top: 52, bottom: 56 },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: overview.series.map((item) => item.date.slice(5)),
      },
      yAxis: { type: 'value', name: 'Tokens' },
      series: [
        {
          name: 'Prompt Tokens',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          areaStyle: { opacity: 0.08 },
          data: overview.series.map((item) => item.promptTokens),
          itemStyle: { color: '#409eff' },
        },
        {
          name: 'Completion Tokens',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          areaStyle: { opacity: 0.08 },
          data: overview.series.map((item) => item.completionTokens),
          itemStyle: { color: '#e6a23c' },
        },
      ],
    },
    true
  )

  pie.setOption(
    {
      title: { text: 'API 调用成功率', left: 'center', textStyle: { fontSize: 15 } },
      tooltip: { trigger: 'item', formatter: '{b}：{c} 次（{d}%）' },
      legend: { bottom: 0 },
      series: [
        {
          type: 'pie',
          radius: ['42%', '66%'],
          center: ['50%', '48%'],
          avoidLabelOverlap: true,
          label: { show: true, formatter: '{b}\n{d}%' },
          data: [
            { name: '成功', value: overview.success, itemStyle: { color: '#67c23a' } },
            { name: '失败', value: overview.failed, itemStyle: { color: '#f56c6c' } },
          ],
        },
      ],
    },
    true
  )
}

async function load() {
  loading.value = true
  try {
    data.value = (await getOverview(days.value)).data
    await nextTick()
    render()
  } catch (e) {
    ElMessage.error(e.message)
  } finally {
    loading.value = false
  }
}

function onResize() {
  line?.resize()
  pie?.resize()
}

onMounted(() => {
  load()
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  line?.dispose()
  pie?.dispose()
  line = null
  pie = null
})
</script>

<template>
  <div class="dashboard">
    <div class="page-head">
      <div>
        <h2>运营数据看板</h2>
        <p>统一统计识图、文案、提示词扩写与生图调用的 Token 消耗、耗时与成功率。</p>
      </div>
      <el-select v-model="days" style="width: 130px" @change="load">
        <el-option :value="7" label="最近 7 天" />
        <el-option :value="14" label="最近 14 天" />
        <el-option :value="30" label="最近 30 天" />
      </el-select>
    </div>

    <el-alert
      v-if="data?.hasDemo"
      type="warning"
      show-icon
      :closable="false"
      title="当前统计包含演示数据（demo 标记，非真实调用）"
      style="margin-bottom: 16px"
    />

    <div v-if="data" v-loading="loading">
      <el-row :gutter="16" class="stat-row">
        <el-col :xs="12" :md="6">
          <el-card shadow="never" class="stat-card">
            <el-statistic title="近期 Token 消耗" :value="data.totalTokens" />
          </el-card>
        </el-col>
        <el-col :xs="12" :md="6">
          <el-card shadow="never" class="stat-card">
            <el-statistic title="API 调用次数" :value="data.totalCalls" />
          </el-card>
        </el-col>
        <el-col :xs="12" :md="6">
          <el-card shadow="never" class="stat-card">
            <el-statistic title="成功率" :value="data.successRate" suffix="%" :precision="1" />
          </el-card>
        </el-col>
        <el-col :xs="12" :md="6">
          <el-card shadow="never" class="stat-card">
            <el-statistic title="平均耗时" :value="data.avgLatencyMs" suffix="ms" />
          </el-card>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :xs="24" :lg="15">
          <el-card shadow="never" class="chart-card">
            <div ref="lineEl" class="chart"></div>
          </el-card>
        </el-col>
        <el-col :xs="24" :lg="9">
          <el-card shadow="never" class="chart-card">
            <div ref="pieEl" class="chart"></div>
          </el-card>
        </el-col>
      </el-row>

      <el-card shadow="never" class="detail-card">
        <template #header>
          <div class="card-head">
            <span>各功能消耗明细</span>
            <span class="muted">按调用次数排序</span>
          </div>
        </template>
        <el-table :data="data.byPurpose" empty-text="还没有调用记录">
          <el-table-column label="功能" min-width="140">
            <template #default="{ row }">{{ purposeLabel(row._id) }}</template>
          </el-table-column>
          <el-table-column prop="calls" label="调用次数" width="120" />
          <el-table-column prop="tokens" label="Token 总量" width="140" />
          <el-table-column label="成功率" width="120">
            <template #default="{ row }">
              {{ row.calls ? +((row.success / row.calls) * 100).toFixed(1) : 0 }}%
            </template>
          </el-table-column>
        </el-table>
        <div class="footnote">
          统计范围：最近 {{ days }} 天；时区 Asia/Shanghai；失败调用不消耗 Completion Token，但会计入调用次数与成功率。
        </div>
      </el-card>
    </div>

    <el-skeleton v-else animated :rows="8" />
  </div>
</template>

<style scoped>
.dashboard {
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
.stat-row {
  margin-bottom: 16px;
}
.stat-card {
  border-radius: 10px;
}
.chart-card {
  border-radius: 10px;
  margin-bottom: 16px;
}
.chart {
  height: 340px;
  width: 100%;
}
.detail-card {
  border-radius: 10px;
}
.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.muted {
  color: #909399;
  font-size: 13px;
}
.footnote {
  margin-top: 12px;
  color: #909399;
  font-size: 12px;
}
</style>
