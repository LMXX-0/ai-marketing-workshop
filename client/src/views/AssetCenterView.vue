<script setup>
// 素材中心页面：左侧上传表单，右侧瀑布流商品列表
import { ref } from 'vue'
import UploadPanel from '../components/UploadPanel.vue'
import ProductList from '../components/ProductList.vue'

const listRef = ref()

// 上传成功后刷新列表
function reload() {
  listRef.value?.reload()
}
</script>

<template>
  <div class="asset-center">
    <div class="page-head">
      <div>
        <h2>商品素材中心</h2>
        <p>上传商品多图并填写受众、品类；AI 识别后可直接去写文案或生成场景主图。</p>
      </div>
      <el-tag type="info" effect="plain">JPG / PNG / WebP · 单张 5MB · 最多 5 张</el-tag>
    </div>

    <el-row :gutter="20">
      <el-col :xs="24" :md="9" :lg="8">
        <UploadPanel @created="reload" />
      </el-col>
      <el-col :xs="24" :md="15" :lg="16">
        <ProductList ref="listRef" />
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.asset-center {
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
@media (max-width: 768px) {
  .page-head {
    flex-direction: column;
  }
}
</style>
