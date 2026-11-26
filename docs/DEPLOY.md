# 部署到 Cloudflare Pages

这个站是一个纯静态构建（`dist/` 里只有 HTML/CSS/JS/WASM，没有后端、没有数据库、没有密钥），
所以它可以直接托管在任何静态平台上。下面的流程走一遍，你就有一个公开地址，而不是本地 demo。

## 一次性设置（约 10 分钟）

1. 把仓库推到 GitHub（公开或私有都行）。
2. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → 选中这个仓库。
3. 构建设置填：

   | 字段                   | 值                        |
   | ---------------------- | ------------------------- |
   | Framework preset       | `None`                    |
   | Build command          | `npm ci && npm run build` |
   | Build output directory | `dist`                    |
   | 环境变量               | `NODE_VERSION` = `22`     |

4. 点 **Save and Deploy**，等 1–2 分钟，你会拿到 `https://<project>.pages.dev`。

> 不需要手动设置 `BASE_PATH` 或 `SITE_URL`。`vite.config.ts` 会检测 Cloudflare 提供的
> `CF_PAGES` / `CF_PAGES_URL`，自动把资源路径切成站点根目录，并把 canonical / `og:image` /
> sitemap 指向当前部署的域名。

## 之后的日常

- `git push` 到主分支 → 自动构建并上线。
- 开 PR 或推别的分支 → 得到一个独立预览地址，学生看不到。
- 出问题：Pages → **Deployments** → 选历史版本 → **Rollback**（秒级回滚）。

## 绑定自己的域名（建议，但可选）

Pages → **Custom domains** → **Set up a domain** → 输入域名 → 按提示在 DNS 加 CNAME → 等证书（几分钟）。
绑定完成后，在 **Settings → Environment variables** 加一条 `SITE_URL=https://你的域名/` 再重新部署一次，
让 canonical 链接、分享卡片和 sitemap 都指向正式域名。

## 本地模拟线上构建

```bash
# macOS / Linux
CF_PAGES=1 npm run build && npx vite preview

# Windows PowerShell
$env:CF_PAGES=1; npm run build; npx vite preview
```

产物在 `dist/`，可以直接用任意静态服务器打开验证。

## 不走 Git 集成时（命令行直发）

```bash
npm run build
npx wrangler pages deploy dist --project-name=tesla-roadster-simulator
```

## 上线前检查清单

- [ ] 首页能加载 3D 场景（WebGL 可用）
- [ ] `/how-it-works/` 静态文章页能打开
- [ ] favicon 与 `og-image.png` 正常（分享链接有缩略图）
- [ ] `/robots.txt` 与 `/sitemap.xml` 可访问
- [ ] 浏览器控制台 0 报错（CSP 头已包含 `wasm-unsafe-eval`，Rapier 才能初始化）
- [ ] 手机竖屏下布局正常（3D 场景在上、编程面板在下）
- [ ] 页面上保留"非官方教育项目，与 Tesla 无关"的声明

## 合规提醒

- `*.pages.dev` 在中国大陆的访问质量不稳定；如果主要面向国内学生，建议绑定自己的域名，
  或改用国内静态托管。
- 内容仅用于教学。代码 MIT、文字 CC BY 4.0，但 "Tesla" / "Roadster" 是 Tesla, Inc. 的商标，
  不要用于招生宣传或商业化。
