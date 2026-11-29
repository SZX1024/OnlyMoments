# OnlyMoments

基于 **Cloudflare 免费服务**（Workers + Workers Static Assets + D1 + 可选 R2）构建的独立 Moments（瞬间）动态发布与管理网站，视觉深度还原 **Fuwari**（OKLCH 动态主题色、明暗三态切换、双栏大圆角卡片、6 列自适应媒体网格与 PhotoSwipe 灯箱）。

## 功能特性

- **Fuwari 风格前台 & 移动端 PWA 体验**：
  - 支持 **PWA 安装为手机 / 桌面 Web App**（动态 `manifest.webmanifest`、Service Worker 离线壳缓存、iOS/Android 主屏快捷方式）
  - 移动端专属优化：安全区适配、管理后台底部 Tab 导航、登录态前台快捷「+ 发瞬间」悬浮按钮
  - OKLCH 动态主题色滑块（默认 `--hue: 345` 玫瑰粉，支持实时调整与重置）
  - 亮色 / 暗色 / 跟随系统三态切换（内联脚本防闪烁）
  - 左侧个人资料卡 + 标签筛选卡，右侧统一动态流、分页、归档与 365 天活跃热力图
  - Markdown 渲染、多图自适应网格 + PhotoSwipe 灯箱、音视频内嵌播放
  - 顶栏展开式实时搜索、可交互点赞（服务端 IP 哈希去重）、轻量 D1 评论系统（两级回复、博主徽章、可开关/审核）
  - 标准 `/rss.xml` 订阅与 `/m/:id` 动态 OpenGraph 元信息注入
- **独立管理后台 (`/admin`)**：
  - 密码登录 + `HttpOnly` HMAC-SHA256 签名会话 Cookie（支持使所有设备登录失效）
  - Markdown 快捷发布台（预览、`Ctrl/Cmd + Enter` 快捷发布、拖拽/粘贴图片直传、外链媒体、置顶/私密/自定义时间）
  - 动态管理、评论审核与回复、媒体库管理、可视化站点外观设置、全量 JSON 导出/导入备份
- **R2 / 纯外链双模式兼容**：
  - 已绑定 R2：后台直接上传图片、视频、音频（10GB/月免费额度，0 流量费）
  - 未绑定 R2（免绑卡部署）：注释掉 `wrangler.jsonc` 中的 `r2_buckets` 即可无缝切换为外链模式

---

## 本地开发

环境要求：`Node.js >= 22`、`pnpm`

```bash
# 1. 安装依赖
pnpm install

# 2. 复制本地环境变量
cp .dev.vars.example .dev.vars
# 默认本地管理员密码为 admin123，可在 .dev.vars 中修改

# 3. 初始化本地 D1 数据库表结构
pnpm db:migrate:local

# 4. 启动本地全栈开发服务器（前端 + Miniflare Worker + 本地 D1/R2）
pnpm dev
```

访问：
- 前台首页：`http://localhost:5173`
- 管理后台：`http://localhost:5173/admin`（默认密码 `admin123`）

---

## 部署到 Cloudflare（免费额度）

### 1. 登录 Wrangler

```bash
pnpm exec wrangler login
```

### 2. 创建 D1 数据库（必选，免绑卡免费）

```bash
pnpm exec wrangler d1 create only-moments-db
```

将命令输出的 `database_id` 填入 `wrangler.jsonc` 中的 `d1_databases[0].database_id`。

然后执行远程数据库建表迁移：

```bash
pnpm db:migrate:remote
```

### 3. 创建 R2 存储桶（可选，如暂未开通 R2 可跳过）

- **使用 R2 上传媒体**：在 Cloudflare Dashboard 开通 R2 后执行：
  ```bash
  pnpm exec wrangler r2 bucket create only-moments-media
  ```
- **免绑卡纯外链部署**：打开 `wrangler.jsonc`，将 `r2_buckets` 整段注释或删除，保存即可。

### 4. 配置生产环境变量（Secrets）

```bash
pnpm exec wrangler secret put ADMIN_PASSWORD
pnpm exec wrangler secret put SESSION_SECRET
pnpm exec wrangler secret put IP_HASH_SALT
```

> **提示**：`SESSION_SECRET` 与 `IP_HASH_SALT` 建议使用 `openssl rand -hex 32` 生成随机字符串。  
> `ADMIN_PASSWORD` 除了明文密码，也支持存储 `pbkdf2$<iterations>$<saltHex>$<hashHex>` 格式摘要，可通过如下单行 Node 脚本生成：
>
> ```bash
> node -e "const c=require('crypto');const pw='你的强密码';const salt=c.randomBytes(16).toString('hex');const hash=c.pbkdf2Sync(pw,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');console.log('pbkdf2$100000$'+salt+'$'+hash)"
> ```

### 5. 构建并发布

```bash
pnpm deploy
```

部署完成后，在 Cloudflare Dashboard -> Workers & Pages -> `only-moments` -> Settings -> Domains & Routes 绑定你的自定义域名（如 `moments.yourdomain.com`）即可。
