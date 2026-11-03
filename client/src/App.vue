<script setup>
// 应用外壳：固定顶部标题栏 + 路由页面内容区
</script>

<template>
  <el-container class="app-shell">
    <el-header class="app-header">
      <div class="brand-block">
        <router-link to="/assets" class="brand">AI 出海营销工坊</router-link>
        <span class="subtitle">多模态 AI · 跨境电商智能出海营销</span>
      </div>
      <nav class="nav">
        <router-link to="/assets">素材中心</router-link>
        <router-link to="/copy">文案工坊</router-link>
        <router-link to="/scene">场景生图</router-link>
        <router-link to="/stats">运营看板</router-link>
        <router-link to="/health">联调检测</router-link>
      </nav>
    </el-header>
    <el-main class="app-main">
      <!-- 子页面渲染出口 -->
      <router-view />
    </el-main>
  </el-container>
</template>

<style>
/* 顶部标题栏样式 */
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  color: #fff;
  background: linear-gradient(120deg, #1f3b57 0%, #2c3e50 55%, #3d5a73 100%);
}
.brand-block {
  display: flex;
  align-items: baseline;
  gap: 14px;
  min-width: 0;
}
.brand {
  font-size: 19px;
  font-weight: 600;
  color: #fff;
  text-decoration: none;
  white-space: nowrap;
}
.subtitle {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.nav {
  display: flex;
  gap: 6px;
  font-size: 14px;
  font-weight: 400;
}
.nav a {
  padding: 6px 10px;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.75);
  text-decoration: none;
  white-space: nowrap;
  transition: background 0.2s ease, color 0.2s ease;
}
.nav a:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.1);
}
.nav a.router-link-active {
  color: #fff;
  background: rgba(64, 158, 255, 0.28);
}
.app-main {
  min-height: calc(100vh - 60px);
  background: #f5f7fa;
  padding: 22px 24px 40px;
}
@media (max-width: 900px) {
  .app-header {
    height: auto;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 12px 16px;
  }
  .brand-block {
    flex-wrap: wrap;
    gap: 4px 12px;
  }
  .nav {
    flex-wrap: wrap;
  }
  .app-main {
    padding: 16px 12px 32px;
  }
}
</style>
