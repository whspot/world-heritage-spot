# World Heritage Spot

免费的世界遗产打卡网站：七种语言、Google 登录、公开主页、分享图。

## 上线步骤（全部免费，约 30 分钟）

### 1. 建数据库（Supabase）
1. 在 supabase.com 新建项目，地区可选 Tokyo。
2. 打开 SQL Editor，粘贴 `supabase/schema.sql` 的全部内容，点 Run。
3. 在 Project Settings → API 复制 Project URL 和 anon public key，填进 `config.js`。这两个值可以公开。不要使用 service_role key。

### 2. 打开 Google 登录
1. 在 console.cloud.google.com 新建项目，配置 OAuth 同意屏幕（External），范围只保留 email 和 openid。
2. 创建 OAuth 客户端（Web application）。Authorized redirect URI 填 `https://<你的项目>.supabase.co/auth/v1/callback`。
3. 在 Supabase → Authentication → Sign In / Providers → Google，填入 Client ID 和 Client Secret 并启用。

### 3. 上传代码（GitHub）
1. 新建一个公开仓库 `world-heritage-spot`，上传本文件夹里的全部内容（包括 `.github` 文件夹）。
2. 在仓库 Actions 页面启用工作流，手动运行一次 “Update UNESCO data”，它会下载 UNESCO 六种语言的官方名称和简介。
3. 再手动运行一次 “Keep database awake”，确认它成功。

### 4. 发布网站（Cloudflare Pages）
1. 在 Cloudflare 选 Workers & Pages → Create → Pages → 连接 GitHub 仓库。
2. 项目名填 `world-heritage-spot`，Framework 选 None，Build command 留空，Output directory 填 `/`。
3. 部署后得到 `https://<项目名>.pages.dev`。

### 5. 把网址告诉 Supabase
Authentication → URL Configuration：Site URL 填网站地址，Redirect URLs 加上同一个地址。

## 自动任务
- `update-data.yml`：每月 1 日更新官方名录。
- `keep-alive.yml`：每 3 天访问一次数据库，防止免费项目闲置暂停。

## 本地预览
`config.js` 留空时是演示模式，记录只存在浏览器里。在此文件夹运行任意静态服务器后打开，`/u/` 路径需要服务器支持重写。

## 数据
见 `LICENSE-DATA.md`。名录数据为 CC BY-SA 4.0，页面已注明出处。
