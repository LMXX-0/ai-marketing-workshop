# AI 出海营销工坊（ai-marketing-workshop）

> 多模态 AI 跨境电商智能出海营销系统：商品多图上传 → AI 识别外观与卖点 → 多语言多渠道文案（SSE 流式）→ AI 场景主图 → 一键导出 ZIP 营销包 → Token 消耗看板。

面向中国品牌出海、跨境独立站与海外社媒投放场景，把“读懂商品、写出本地化文案、做出生活场景图、打包交付、核算 AI 成本”串成一条可演示、可部署的完整链路。

---

## 功能亮点

- **素材中心**：商品多图拖拽上传（JPG / PNG / WebP，单张 5MB、最多 5 张），服务端随机文件名 + 类型白名单 + 数量/大小限制；瀑布流商品卡片。
- **多模态视觉理解**：`qwen-vl-max` 读图，强约束 System Prompt 输出纯 JSON：`visual_elements`、`core_selling_points`、`scene_suggestions`；后端做 JSON 容错解析、失败重试与结果回写。
- **多语言文案引擎**：Amazon / TikTok / Instagram 三渠道 × 英 / 日 / 西三语种，Prompt 模板集中配置；输入层 + 输出层合规拦截（绝对化用语、医疗功效、极端营销词）。
- **SSE 打字机**：后端 `text/event-stream` 逐块转发上游模型流，前端 `fetch + ReadableStream` 解析；Markdown 实时渲染、DOMPurify 净化、支持“停止生成”并同步中断上游请求。
- **AI 场景主图**：LLM 把中文场景建议扩写为专业英文提示词；通义万相异步任务 + 每 3 秒轮询；成功后把图片下载到本地，避免第三方链接过期。
- **ZIP 营销包**：浏览器端 JSZip 打包 `images/`、`copy/`、`README.txt` 一键下载。
- **Token 审计看板**：所有大模型调用统一在 `llmClient` 埋点，记录 Prompt/Completion Tokens、耗时与成败；ECharts 折线图 + 成功率饼图 + 各功能明细。演示数据强制标记 `demo:true` 并在页面提示。
- **容器化交付**：前端多阶段构建（Node 构建 + Nginx 运行），后端 Node 镜像，Compose 编排 frontend / backend / mongo；Nginx 配置反向代理、大文件上传上限与 SSE 不缓冲。

---

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3、Vite、Element Plus、Pinia、Vue Router、ECharts、marked、DOMPurify、JSZip、file-saver |
| 后端 | Node.js 20+、Express、Mongoose、Multer、原生 `fetch` |
| 数据库 | MongoDB 7 |
| AI | 阿里云百炼：Qwen-VL（识图）、Qwen-Plus（文案/提示词扩写）、通义万相（异步生图） |
| 部署 | Docker、Docker Compose、Nginx |

后端所有 AI 调用都经过 `server/src/services/llmClient.js`，前端不直接访问任何模型 API。

---

## 系统架构

```mermaid
flowchart LR
    A["浏览器 Vue 3"] -->|HTTP / SSE| B["Nginx / Vite Dev"]
    B --> C["Express API"]
    C --> D[("MongoDB")]
    C --> E["Qwen-VL<br/>识图"]
    C --> F["Qwen-Plus<br/>文案 / 提示词扩写"]
    C --> G["通义万相<br/>异步生图"]
    G -->|任务状态 / 图片| C
    C -->|下载图片到 uploads| C
```

**业务主线**

```text
商品图片上传 → AI 识别外观与卖点 → 多语言多渠道文案（SSE 流式）
→ AI 场景主图（异步任务 + 轮询）→ ZIP 营销包 → Token 看板
```

---

## 目录结构

```text
ai-marketing-workshop/
├─ client/                          # Vue 3 前端
│  ├─ src/
│  │  ├─ api/                       # http / product / copy / asset / image / stats
│  │  ├─ components/                # UploadPanel、ProductList、MarkdownView
│  │  ├─ views/                     # AssetCenter、CopyStudio、SceneStudio、Dashboard、Home
│  │  ├─ stores/                    # Pinia 商品状态
│  │  ├─ utils/                     # useCopyStream（SSE）、exportPack（ZIP）
│  │  ├─ router/                    # 路由
│  │  ├─ App.vue
│  │  └─ main.js
│  ├─ nginx.conf                    # 生产环境反向代理 + SSE + 上传限制
│  ├─ Dockerfile                    # 多阶段构建
│  └─ .env.development / .env.production
├─ server/                          # Express 后端
│  ├─ src/
│  │  ├─ config/                    # db.js、channels.js（渠道与语言配置）
│  │  ├─ routes/                    # 路由汇总
│  │  ├─ controllers/              # product / copy / asset / image / stats / health
│  │  ├─ services/                 # llmClient、vision、promptBuilder、copy、image、usageLogger
│  │  ├─ models/                   # Product、MarketingAsset、TokenLog
│  │  ├─ middlewares/              # upload（multer）、compliance（合规）
│  │  ├─ scripts/                  # seed-token-log、mock-ai-provider（离线联调）
│  │  └─ app.js
│  ├─ uploads/                     # 上传与生成图片（不进 Git）
│  ├─ Dockerfile
│  └─ .env.example
├─ docker-compose.yml
├─ docs/                            # 需求与规划 / 作业文档 / 原型 / 验收与归档
├─ .gitignore
└─ README.md
```

---

## 快速开始（Docker，推荐）

### 1. 准备环境变量

```bash
# 在项目根目录
cp server/.env.example server/.env
```

PowerShell：

```powershell
Copy-Item server/.env.example server/.env
```

编辑 `server/.env`，至少填写：

```text
DASHSCOPE_API_KEY=sk-你的百炼Key
```

> `server/.env` 已被 `.gitignore` 忽略，不会进入镜像或 Git 仓库。没有 Key 时页面仍可启动，但 AI 相关操作会返回“未配置 API Key”的明确错误。

### 2. 启动

```bash
docker compose up -d --build
docker compose ps
```

首次构建需要下载 Node / Nginx / MongoDB 镜像并安装依赖，通常几分钟。

### 3. 访问

- 前端：<http://localhost:8080>
- 健康检查（经 Nginx 转发）：<http://localhost:8080/api/health>

只有前端 8080 端口对外；backend 与 mongo 仅容器内互联。上传图片与生成图片保存在 `uploads-data` 数据卷，MongoDB 数据保存在 `mongo-data` 数据卷，`docker compose restart` 不会丢失。

常用命令：

```bash
docker compose logs -f backend     # 看后端日志（含 [image-prompt] 扩写日志）
docker compose down                # 停止并删除容器（保留数据卷）
docker compose down -v             # 连数据卷一起删除（会清空数据）
```

---

## 本地开发

### 1. MongoDB

任选其一：

```bash
# Docker
docker run -d --name aimarketing-mongo -p 27017:27017 mongo:7

# 或使用本机 MongoDB / MongoDB Atlas，把连接串写入 server/.env 的 MONGO_URI
```

### 2. 后端

```bash
cd server
npm install
npm run dev
```

终端出现 `[db] MongoDB 已连接` 与 `[server] http://localhost:3000`。访问 <http://localhost:3000/api/health> 应返回 `{"code":0,...}`。

### 3. 前端

```bash
cd client
npm install
npm run dev
```

打开 <http://localhost:5173>，顶部“联调检测”页可确认前后端连通。

### 4. 离线联调（没有模型 Key 时）

项目提供一个仅用于本地开发的 mock 模型服务，模拟 OpenAI 兼容对话（含流式）、万相异步任务与结果图下载：

```bash
# 终端 A
cd server
node scripts/mock-ai-provider.js

# 终端 B（PowerShell）——用环境变量指向 mock，不改动 .env
$env:LLM_BASE_URL='http://127.0.0.1:4000/v1'
$env:DASHSCOPE_API_KEY='mock-key'
$env:VISION_MODEL='mock-vision'
$env:TEXT_MODEL='mock-text'
$env:IMAGE_API_BASE='http://127.0.0.1:4000/dashscope/api/v1'
$env:IMAGE_MODEL='mock-image'
npm run dev

# 终端 C
cd client
npm run dev
```

如果本机 4000 端口被占用，可通过 `$env:MOCK_AI_PORT='端口号'` 修改 mock 端口，并同步修改后端的 `LLM_BASE_URL` 与 `IMAGE_API_BASE`。

mock 返回的是固定示例内容，只能用于验证接口、流式、轮询、ZIP 与看板链路，**不能当作真实 AI 能力演示**。接入真实能力请按上一节填写百炼 Key。

---

## 环境变量

### 后端 `server/.env`

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `PORT` | 否 | 服务端口，默认 3000 |
| `MONGO_URI` | 是 | MongoDB 连接串；Compose 中会被覆盖为 `mongodb://mongo:27017/aimarketing` |
| `CORS_ORIGIN` | 否 | 允许跨域的前端地址，多个用逗号分隔，默认允许全部 |
| `DASHSCOPE_API_KEY` | 是（AI 功能） | 阿里云百炼 API Key，识图 / 文案 / 提示词扩写 / 生图共用 |
| `LLM_API_KEY` | 否 | 兼容早期项目的 Key 变量名；未设置 `DASHSCOPE_API_KEY` 时使用 |
| `LLM_BASE_URL` | 否 | OpenAI 兼容接口地址，默认百炼兼容模式 |
| `VISION_MODEL` | 否 | 多模态识图模型，默认 `qwen-vl-max`；模型名与可用性以百炼控制台为准（本机实测 `qwen3-vl-plus` 可用） |
| `TEXT_MODEL` | 否 | 文本模型，默认 `qwen-plus` |
| `IMAGE_MODEL` | 否 | 文生图模型，默认 `wanx2.1-t2i-turbo` |
| `IMAGE_API_BASE` | 否 | 万相异步任务 API 根地址，默认 `https://dashscope.aliyuncs.com/api/v1` |

### 前端

| 文件 | 变量 | 说明 |
| --- | --- | --- |
| `client/.env.development` | `VITE_API_BASE` | 开发环境后端地址，如 `http://localhost:3000` |
| `client/.env.production` | `VITE_API_BASE` | 生产环境留空，由 Nginx 同域代理 `/api` 与 `/uploads` |

> 所有请求都通过 `client/src/api/http.js` 发出，组件里不写死后端地址。

---

## 接口约定

统一响应：

```json
{ "code": 0, "message": "ok", "data": {} }
```

`code` 为 0 表示成功。常见错误码：`4001` 参数错误、`4003` 合规拦截、`4004` 资源不存在、`5001` 服务器错误、`5002` 大模型调用失败。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查 |
| POST | `/api/products` | 上传商品（multipart：`name`、`audience`、`category`、`images[]`） |
| GET | `/api/products` | 商品列表（`page`、`size`） |
| POST | `/api/products/:id/analyze` | AI 识图并回写 `aiAnalysis` |
| POST | `/api/copy/generate` | 非流式文案生成 |
| POST | `/api/copy/stream` | SSE 流式文案生成（`delta` / `done` / `error`） |
| GET | `/api/assets` | 查询资产（`productId`、`type`、`limit`） |
| DELETE | `/api/assets/:id` | 删除资产（图片资产会同步清理本地文件） |
| POST | `/api/images/generate` | 扩写提示词并下发生图任务 |
| GET | `/api/images/tasks/:assetId` | 查询生图任务状态 |
| GET | `/api/stats/overview` | Token 与成功率统计（`days`） |

### 数据模型

- **Product**：`name`、`audience`、`category`、`images[]`、`aiAnalysis{visual_elements, core_selling_points, scene_suggestions, analyzedAt}`、`createdAt`。
- **MarketingAsset**：`productId`、`type(copy|image)`、`language`、`channel`、`content`、`imageUrl`、`prompt`、`taskId`、`warnings[]`、`status(pending|done|failed)`。
- **TokenLog**：`purpose(vision|copy|prompt|image|chat)`、`model`、`promptTokens`、`completionTokens`、`success`、`latencyMs`、`errorMessage`、`demo`、`createdAt`。

---

## 页面与操作链路

1. **素材中心**：上传商品多图 → 卡片出现 → 点击“AI 一键识别”得到外观（蓝）/ 卖点（绿）/ 场景（橙）标签。
2. **文案工坊**：选择商品、语言、渠道 → “生成文案”逐字输出 → 完成后自动入库；可查看、复制、删除历史文案，命中敏感词会显示遮蔽提示。
3. **场景生图**：选择商品与场景建议 → 骨架屏占位 → 每 3 秒轮询 → 出图后展示并保存到“已生成场景图”；可展开查看英文提示词。
4. **运营看板**：7 / 14 / 30 天 Token 折线图、成功率饼图、各功能调用明细；演示数据会显示“含演示数据”提示。
5. **ZIP 导出**：素材中心商品卡片“导出营销包”，压缩包结构：

```text
商品名-营销包/
├─ images/
│  └─ scene-1.png
├─ copy/
│  ├─ amazon-en-1.txt
│  └─ tiktok-ja-2.txt
└─ README.txt
```

---

## 合规与成本控制

- 所有生成文案在输入层（补充要求）与输出层（模型结果）都做敏感词/极端营销词检测；输出层用 `*` 遮蔽并返回警告。
- System Prompt 明确禁止编造参数、认证、价格、销量，禁止绝对化与医疗功效表述。
- 识图只取前 3 张图，降低按图计费成本；生图一次只下发 1 张，失败/超时不无限重试。
- 每次模型调用都写入 `TokenLog`；看板按天聚合，缺失日期补 0。
- `server/src/scripts/seed-token-log.js` 可生成近 7 天演示数据（`demo:true`），仅用于看板视觉验证；`--clear` 可清除。

---

## 安全约定

- API Key 只放在 `server/.env`，通过环境变量注入；仓库只保留 `.env.example`。
- 上传文件使用随机 UUID 文件名、MIME 白名单、大小与数量限制；`/uploads` 仅静态读取，不执行脚本。
- 前端 Markdown 使用 DOMPurify 净化，防止模型输出夹带 XSS。
- 容器化部署只暴露前端 8080；后端与 MongoDB 不发布端口。
- 演示视频、截图、报告中不要出现真实 Key；一旦泄露，应立即到百炼控制台删除并重建。

---

## 常见问题

- **识图返回 400 / 不支持 image_url**：`VISION_MODEL` 必须是支持图片输入的多模态模型（如 `qwen-vl-max`）。如果当前 `.env` 只有 DeepSeek 文本 Key，`deepseek-chat` 无法识图；请换成百炼的 `DASHSCOPE_API_KEY` 与 `LLM_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1`。
- **生图返回 401 / 模型不存在**：生图使用 `DASHSCOPE_API_KEY`（或 `IMAGE_API_KEY`）与万相模型，需要百炼账号开通对应模型；`IMAGE_MODEL` 以控制台实际模型名为准。
- **SSE 变成一次性出现**：确认没有给 Express 加 `compression()`，后端设置了 `X-Accel-Buffering: no`，Nginx `/api/` 配置了 `proxy_buffering off`。
- **Docker 下 `/assets` 被重定向到 `:80`**：Vite 默认把静态资源放在 `dist/assets/`，会与前端路由 `/assets` 冲突；本仓库已在 `vite.config.js` 设置 `build.assetsDir: 'static'`，重新构建前端镜像即可。
- **上传 413**：Nginx 的 `client_max_body_size` 默认 1MB；本项目已设为 30m（5 张 × 5MB 上限 + 余量）。
- **局域网 HTTP 下复制按钮失效**：`navigator.clipboard` 只在 HTTPS / localhost 可用；代码已降级为 `execCommand('copy')`，仍失败时可打开详情手动复制。

## 验收结果（2026-12-15）

真实阿里云百炼调用 + Docker 三容器部署，全链路实测通过：

| 环节 | 实测结果 |
| --- | --- |
| 识图 | `qwen3-vl-plus` 返回 5 个外观元素、3 个卖点、3 条场景建议 |
| 文案（SSE） | `qwen-plus`，Amazon 英文 1807 字符；经 Nginx 首块 2.7s / 总 12.1s、93 个 delta（未被缓冲） |
| 生图 | `wanx2.1-t2i-turbo` 异步任务，12s 出图并下载到 `uploads/generated/` |
| ZIP 营销包 | 导出 `商品名-营销包.zip`，含 `images/` 2 张、`copy/` 2 条、`README.txt` |
| Token 看板 | 12 次真实调用 / 5,586 Tokens / 成功率 75.0% / 平均耗时 4,423 ms |
| Docker | frontend(8080) + backend(health) + mongo(health) 三容器 Up，restart 后数据不丢 |

> 失败处理也已实测：把 `IMAGE_MODEL` 改错后接口返回 `HTTP 502 {code:5002}`，页面立刻回到可重试状态，不会无限转圈。

---

## 文档索引

| 路径 | 内容 |
| --- | --- |
| `docs/需求与规划/` | 需求规格与 API 规划书、核心接口规划、业务流程图、痛点调研 |
| `docs/作业文档/` | 10 次作业原始文档（markdown / word） |
| `docs/原型/` | 出海营销工坊原型 HTML |
| `docs/验收与归档/` | 代码审计记录、开发验收记录、全栈独立开发实训总结报告（Word/PDF）、演示视频与分镜脚本 |
| `docs/提交物截图/作业1~10/` | 各次作业的提交物截图与说明文档 |

### 关键页面截图

| 页面 | 截图 |
| --- | --- |
| 素材中心 + AI 识别标签 | `docs/提交物截图/作业4/作业4-提交物3-真实模型渲染AI彩色标签.png` |
| 文案工坊（流式输出中） | `docs/提交物截图/作业6/作业6-提交物2-流式打字机输出中.png` |
| 场景主图 + 英文提示词 | `docs/提交物截图/作业7/作业7-提交物1-2-场景主图与英文提示词.png` |
| ZIP 营销包结构 | `docs/提交物截图/作业8/作业8-提交物2-ZIP营销包解压结构.png` |
| 运营看板 | `docs/提交物截图/作业8/作业8-提交物3-数据看板真实数据.png` |
| Docker 三容器运行 | `docs/提交物截图/作业9/作业9-提交物1-2-docker-ps容器状态.png` |


---

## 后续可扩展

- 用户登录与多租户隔离、项目/店铺维度管理；
- 生图任务队列与失败自动重试（把轮询改造成消息队列驱动）；
- 文案版本对比与 A/B 测试、投放数据回流；
- 更多语种与渠道（Shopee、TikTok Shop、YouTube Shorts）；
- 对象存储（OSS/S3）替换本地 `uploads/`，支持多实例部署。
