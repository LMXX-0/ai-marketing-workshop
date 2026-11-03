<script setup>
// Markdown 渲染组件：marked 解析 + DOMPurify 净化，避免模型输出夹带脚本造成 XSS
import { computed } from 'vue'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

const props = defineProps({
  source: { type: String, default: '' },
  streaming: { type: Boolean, default: false },
})

const html = computed(() =>
  DOMPurify.sanitize(marked.parse(props.source || '', { breaks: true, gfm: true }))
)
</script>

<template>
  <div class="markdown-body" :class="{ typing: streaming }" v-html="html"></div>
</template>

<style>
.markdown-body {
  line-height: 1.8;
  word-break: break-word;
  color: #303133;
}
.markdown-body > :first-child {
  margin-top: 0;
}
.markdown-body h1,
.markdown-body h2,
.markdown-body h3 {
  margin: 18px 0 10px;
  line-height: 1.4;
}
.markdown-body p {
  margin: 8px 0;
}
.markdown-body ul,
.markdown-body ol {
  padding-left: 22px;
}
.markdown-body table {
  border-collapse: collapse;
  margin: 10px 0;
  width: 100%;
  font-size: 13px;
}
.markdown-body th,
.markdown-body td {
  border: 1px solid #dcdfe6;
  padding: 6px 10px;
  text-align: left;
  vertical-align: top;
}
.markdown-body th {
  background: #f5f7fa;
}
.markdown-body code {
  background: #f5f7fa;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 13px;
}
.markdown-body blockquote {
  margin: 10px 0;
  padding-left: 12px;
  border-left: 3px solid #dcdfe6;
  color: #606266;
}
/* 打字机光标：只在流式输出时显示 */
.markdown-body.typing > :last-child::after {
  content: '▍';
  margin-left: 2px;
  color: #409eff;
  animation: markdown-blink 1s steps(2) infinite;
}
@keyframes markdown-blink {
  50% {
    opacity: 0;
  }
}
</style>
