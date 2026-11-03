// 路由配置：使用 History 模式管理页面路径
import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  // 默认进入素材中心，上传与浏览商品图
  { path: '/', redirect: '/assets' },
  {
    path: '/assets',
    name: 'asset-center',
    component: () => import('../views/AssetCenterView.vue'),
  },
  // 多语言多渠道文案工坊（SSE 流式）
  {
    path: '/copy',
    name: 'copy-studio',
    component: () => import('../views/CopyStudio.vue'),
  },
  // AI 场景主图生成
  {
    path: '/scene',
    name: 'scene-studio',
    component: () => import('../views/SceneStudio.vue'),
  },
  // Token 与成功率运营看板
  {
    path: '/stats',
    name: 'dashboard',
    component: () => import('../views/Dashboard.vue'),
  },
  // 前后端连通性检测页（作业 2 的联调页）
  { path: '/health', name: 'health', component: () => import('../views/HomeView.vue') },
]

export default createRouter({
  history: createWebHistory(),
  routes,
})
