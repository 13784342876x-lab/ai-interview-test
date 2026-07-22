# AI 使用能力测试

面向招聘与入职评估的中文考试系统。候选人可在 60 分钟内完成 24 道、总分 100 分的固定试卷；系统支持自动保存、断线恢复、服务端连续计时、超时自动提交、客观题自动评分、四道人工题评分、附件提交和 CSV 导出。系统只提供辅助评价，不自动决定录用或淘汰。

本分支面向 GitHub 私有仓库与 Netlify 部署：Next.js 运行在 Netlify 的官方 OpenNext 适配层上，业务数据使用 PostgreSQL，生产附件使用 Netlify Blobs。本地开发也使用 PostgreSQL，但可通过 `STORAGE_DRIVER=local` 将附件保存在忽略的 `uploads/` 目录。

## 技术栈

- Next.js 16、React 19、TypeScript、Tailwind CSS 4
- Prisma 6.19、PostgreSQL
- `@netlify/blobs` 与可替换的 `StorageAdapter`
- Zod、Vitest、Playwright
- Node.js 22、npm

## 功能摘要

- 候选人通过考试码和手机号后四位开始或恢复同一场考试。
- 计时以数据库中的 `startedAt`、`expiresAt` 和服务端当前时间为准，不依赖浏览器时钟或常驻进程。
- 关键接口会调用过期答卷结算逻辑；有有效答案的答卷按 `TIMEOUT` 提交，空白启动记录不进入管理员后台。
- 客观题在服务端评分；全部四道人工作答评分完成前不显示最终总分或等级。
- 上传支持 ZIP、HTML、PDF、PNG、JPG，默认最大 4MB；文件不会被执行、解析或内联预览。
- 管理员附件下载先进行服务端鉴权，并始终返回 `Content-Disposition: attachment`。
- 生产 Cookie 使用 `secure`、`httpOnly` 和 `SameSite=Lax`。

## 本地开发

需要 Node.js 22、npm 和一个可访问的 PostgreSQL 数据库。

```powershell
Copy-Item .env.example .env
npm install
npm run db:init
npm run dev
```

在 `.env` 中至少设置：

```dotenv
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require"
ADMIN_PASSWORD="至少12位的强密码"
SESSION_SECRET="至少32位的随机字符串"
EXAM_CODE="AI2026"
NEXT_PUBLIC_EXAM_NAME="AI 使用能力测试"
NEXT_PUBLIC_EXAM_DURATION_MINUTES="60"
STORAGE_DRIVER="local"
MAX_UPLOAD_BYTES="4194304"
```

访问地址：候选人端 `http://localhost:3000`，管理员端 `http://localhost:3000/admin`，健康检查 `http://localhost:3000/api/health`。

`npm run db:init` 只执行 `prisma migrate deploy` 和幂等题库初始化，不执行 reset。重复执行 seed 会更新同 ID 题目，不会重复创建题目。

## 常用命令

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

测试使用 `.generated/` 下临时生成的 SQLite Prisma Client 和忽略的 `prisma/test.db`/`prisma/netlify-e2e.db`，不会连接或重置正式数据库。主应用的 Prisma schema 和生产 migration 始终是 PostgreSQL。

## 数据库与题库

- 生产 schema：`prisma/schema.prisma`
- PostgreSQL 初始 migration：`prisma/migrations/202607220001_postgresql_initial/`
- 原 SQLite migrations：`prisma/migrations-sqlite-archive/`，仅供历史审计，不参与部署
- 幂等题库：`prisma/seed.ts`
- Prisma 配置：`prisma.config.ts`

部署构建使用：

```text
prisma generate && prisma migrate deploy && next build
```

部署和初始化都不得运行 `prisma migrate reset` 或项目中的 `db:reset`。

## SQLite 一次性迁移到 PostgreSQL

先备份源 SQLite 和 `uploads/`，再为目标 PostgreSQL 执行 migration。迁移脚本默认只读取 `prisma/dev.db`，按原 ID 幂等写入目标 PostgreSQL，并核验 Question、Candidate、Answer、Grade、Upload 的数量、ID 和关键字段；执行前后还会比较源库 SHA-256。

```powershell
$env:DATABASE_URL="postgresql://..."
$env:SQLITE_SOURCE_PATH="D:\ai-interview-test\prisma\dev.db"
$env:LOCAL_UPLOADS_DIR="D:\ai-interview-test\uploads"
$env:STORAGE_DRIVER="netlify-blobs"
$env:NETLIFY_SITE_ID="站点 ID"
$env:NETLIFY_AUTH_TOKEN="仅迁移期间使用的访问令牌"
npm run db:migrate:deploy
npm run data:migrate
```

没有附件时可不配置 Blobs 凭据。存在附件时脚本会同时迁移二进制内容并校验大小；目标 Blob 已存在时可安全重跑。脚本不修改源 SQLite，也不会覆盖目标中已存在的同 ID 数据；若关键字段冲突，核验会失败并返回非零退出码。

## 附件存储

`src/lib/storage.ts` 定义统一适配器：

- `LocalStorageAdapter`：本地开发使用 `uploads/{candidateId}/{storedName}`。
- `NetlifyBlobsStorageAdapter`：Netlify 使用站点级私有 store `candidate-uploads`。

通过 `STORAGE_DRIVER=local` 或 `STORAGE_DRIVER=netlify-blobs` 选择。Netlify 环境未显式设置时也默认使用 Blobs。附件 API 在存储层之外继续执行考试会话、状态、类型、扩展名和大小校验。

4MB 是经过 Netlify Function 请求体的应用级限制。若要恢复 20MB，应改造为对象存储预签名直传，并在完成回调中校验对象元数据，不应简单提高当前接口限制。

## Netlify 部署

根目录的 `netlify.toml` 不配置静态 `publish` 目录，由 Netlify 自动启用官方 OpenNext 适配。Netlify UI 中配置 `.env.netlify.example` 所列变量，然后从 `deploy/netlify` 分支部署。首次部署后执行一次幂等 seed。

完整步骤、数据库迁移、日志、域名、备份和回滚说明见 [NETLIFY_DEPLOYMENT.md](NETLIFY_DEPLOYMENT.md)。

## 安全说明

- `.env`、SQLite 文件、数据库备份、上传目录、测试产物和生成的迁移客户端均被 Git 忽略。
- 密码、会话密钥、数据库 URL 和 Netlify 凭据只从服务端环境变量读取。
- 候选人端不会收到正确答案或后台评分规则。
- HTML、ZIP 和代码附件只作为不透明字节保存；管理员端只能下载，不渲染、不解析。
- 数据库或存储不可用时，关键接口返回通用错误，不输出连接串、密码、答案或文件内容。

## 已知限制

- 管理员仍为单一环境变量密码，没有 SSO、角色分级、审计日志或登录限流。
- 超时结算通过关键 API 请求持久化触发，不依赖 `setInterval`；长期无人访问时会在下一次相关请求中结算。
- Netlify Function 代理上传限制为 4MB，尚未实现预签名直传和恶意文件扫描。
- 一次性迁移是应用级批量事务，适合当前数据量；大数据集应改为分页、校验点和数据库原生迁移工具。
- PostgreSQL 连接应使用托管服务提供的 serverless/pooler 连接串，并按服务商策略单独配置备份和恢复。

截至 2026-07-22，`npm audit --omit=dev` 报告 9 项传递依赖问题（7 项中危、2 项高危）：Netlify Blobs 引入的 OpenTelemetry 与 Next.js 内置 PostCSS 暂无兼容修复；Next.js 可选依赖 `sharp@0.34.5` 的上游公告要求 0.35.x，但 Next.js 16.2.10 当前声明 `^0.34.5`。本项目不使用 Sharp 解码候选人附件，也不解析或渲染候选人 CSS。未使用强制 override 跨越主版本，后续应优先升级到官方声明兼容且修复这些依赖的 Next.js/Netlify Blobs 版本，并重新运行全部测试。

## 目录结构

```text
prisma/
  migrations/                         PostgreSQL migrations
  migrations-sqlite-archive/          旧 SQLite migration 归档
  schema.prisma                       PostgreSQL 数据模型
  seed.ts                             幂等 24 题初始化
scripts/
  init-db.mjs                         migrate deploy + seed
  init-test-db.mjs                    隔离测试库初始化
  prepare-sqlite-schema.mjs           测试/迁移专用 SQLite Client
  migrate-sqlite-to-postgres.ts       一次性数据与附件迁移
src/lib/storage.ts                    Local/Netlify Blobs 适配器
src/app/api/health/route.ts           数据库健康检查
netlify.toml                          Netlify 构建配置
.env.netlify.example                  Netlify 环境变量占位模板
NETLIFY_DEPLOYMENT.md                 部署与运维手册
```
