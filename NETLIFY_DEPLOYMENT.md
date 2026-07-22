# GitHub + Netlify 部署手册

本文针对 `deploy/netlify` 分支。生产环境使用 PostgreSQL 和 Netlify Blobs，不上传本地 SQLite 或附件目录。

## 1. 创建 GitHub 私有仓库

在 GitHub 新建仓库时将 Visibility 设为 **Private**，不要初始化 README、License 或 `.gitignore`。然后在本地添加远程地址并只推送部署分支：

```powershell
git remote add origin git@github.com:YOUR_ORG/ai-interview-test.git
git push -u origin deploy/netlify
```

在 GitHub 仓库设置中启用分支保护、双因素认证和最小权限协作者。不要把生产密钥写入 GitHub Actions、Issue、PR 描述或提交记录；若未来增加 CI，使用 GitHub Environments/Secrets。

## 2. 准备 PostgreSQL

创建独立的生产数据库和最小权限应用用户。优先选择适合 serverless 的托管 PostgreSQL 及连接池地址。数据库必须支持 TLS；确认连接串包含服务商要求的 SSL 参数。

先在受控终端验证 migration：

```powershell
$env:DATABASE_URL="postgresql://..."
npm ci
npm run db:generate
npm run db:migrate:deploy
```

只使用 `prisma migrate deploy`，不得对生产库运行 `migrate reset`、`db push --force-reset` 或 `npm run db:reset`。

## 3. 导入 Netlify

1. 在 Netlify 选择 **Add new site → Import an existing project**。
2. 授权 GitHub，并选择刚创建的私有仓库。
3. Production branch 选择 `deploy/netlify`。
4. Base directory 保持仓库根目录。
5. Netlify 会读取 `netlify.toml`，构建命令为 `npm run build:netlify`。
6. 不填写静态 Publish directory；Next.js 由 Netlify 官方 OpenNext 适配自动处理。
7. Node 版本由 `.nvmrc` 和 `netlify.toml` 固定为 22。

## 4. 配置环境变量

在 **Site configuration → Environment variables** 中添加：

| 变量 | 用途 |
|---|---|
| `DATABASE_URL` | PostgreSQL serverless/pooler 连接串 |
| `ADMIN_PASSWORD` | 管理员强密码，建议随机 16 位以上 |
| `SESSION_SECRET` | Cookie 签名密钥，随机 32 字节以上 |
| `EXAM_CODE` | 考试码 |
| `STORAGE_DRIVER` | 固定为 `netlify-blobs` |
| `MAX_UPLOAD_BYTES` | 固定为 `4194304` |

模板见 `.env.netlify.example`。不要把真实值写入 `.env.netlify.example` 或任何提交。`NEXT_PUBLIC_*` 变量如需覆盖考试名称/时长会进入浏览器构建产物，因此不得存放秘密。

## 5. 首次 migration 与题库初始化

每次 Netlify 构建都会依次执行 `prisma generate`、`prisma migrate deploy`、`next build`。初次部署成功后，在本地受控终端针对同一数据库执行一次：

```powershell
$env:DATABASE_URL="postgresql://..."
npm run db:seed
```

seed 以稳定题目 ID 执行 upsert，可重复运行，不会生成重复题目。完成后确认题库为 24 题、总分 100 分。

## 6. 迁移现有 SQLite 数据和附件

迁移前：

1. 停止旧站点写入。
2. 复制 `prisma/dev.db` 和整个 `uploads/` 到仓库外备份目录。
3. 记录 SQLite 文件 SHA-256。
4. 确认 PostgreSQL migration 已部署。

运行：

```powershell
$env:DATABASE_URL="postgresql://..."
$env:SQLITE_SOURCE_PATH="D:\secure-backup\dev.db"
$env:LOCAL_UPLOADS_DIR="D:\secure-backup\uploads"
$env:STORAGE_DRIVER="netlify-blobs"
$env:NETLIFY_SITE_ID="YOUR_SITE_ID"
$env:NETLIFY_AUTH_TOKEN="SHORT_LIVED_TOKEN"
npm run data:migrate
```

脚本对源 SQLite 只执行查询，保留所有 ID，按 Question → Candidate → Answer/Grade/Upload 顺序写入目标，并核验五类记录的数量和关键字段。存在附件时会将 `uploads/{candidateId}/{storedName}` 写入私有 Blob store 并核验字节数。运行结束会再次计算源文件哈希；失败返回非零退出码。完成后立即撤销短期 Netlify Token，并删除终端会话中的临时环境变量。

## 7. 验收候选人端

1. 打开站点首页并核对 60 分钟、24 题、100 分。
2. 使用全新的手机号后四位进入考试。
3. 回答题目并刷新，确认答案和剩余时间恢复且时间不重置。
4. 上传小于 4MB 的允许类型文件；确认超限和禁止类型被拒绝。
5. 手动提交一份答卷。
6. 准备一份临近截止的测试记录，验证超时结算和 `TIMEOUT` 提交。

## 8. 验收管理员端

1. 登录 `/admin`。
2. 确认只展示已提交/超时提交答卷。
3. 查看历史答卷、正确答案、附件元数据和提交方式。
4. 下载附件，确认响应是 attachment，浏览器不内联展示 HTML。
5. 完成四道人工作答评分，确认进度从 `0/4` 到 `4/4`，最终总分和等级只在全部评分后出现。
6. 导出 CSV 并用 Excel 验证中文和字段。

## 9. 健康检查与函数日志

- 健康检查：`GET /api/health`
- 正常返回：HTTP 200、`database: ok`
- 数据库异常：HTTP 503，只返回通用状态，不泄露连接信息

在 Netlify **Logs → Functions** 查看路由异常。不要临时加入打印密码、Cookie、考生答案、数据库 URL 或附件内容的日志。

## 10. 自定义域名和 HTTPS

在 **Domain management** 添加域名，按 Netlify 提示设置 DNS。等待 HTTPS 证书签发后再启用正式入口。生产环境管理员和候选人 Session Cookie 会自动设置 `Secure`、`HttpOnly`、`SameSite=Lax`。

## 11. 备份

- PostgreSQL：启用服务商自动备份/PITR，并定期演练恢复到隔离数据库。
- Netlify Blobs：根据业务保留要求定期枚举并复制到独立对象存储；数据库中的 Upload 元数据和 Blob 内容必须作为同一恢复点管理。
- 部署：保留带提交 SHA 的成功部署和迁移清单。
- 迁移前 SQLite 备份留在受控位置，不放入仓库或 Netlify 部署包。

## 12. 版本回滚

应用回滚：在 Netlify Deploys 中恢复上一个已验证部署，或把 `deploy/netlify` 回退到目标提交后重新部署。数据库 migration 是前向操作，不使用 `migrate reset`；若新 migration 不向后兼容，应先发布兼容代码，再通过新的修复 migration 前滚。Blob 数据不随代码部署回滚，恢复时需使用与数据库同一时间点的备份。

从本次分支整体回滚到本地版：切回 `master`；原 `prisma/dev.db`、备份和 `uploads/` 均未被此分支提交或覆盖。

## 13. 永远不得提交的内容

- `.env`、`.env.local` 和任何含真实值的环境文件
- `prisma/*.db`、`*.db-journal`、数据库导出和备份
- `uploads/`、候选人附件、测试报告
- PostgreSQL 连接串、管理员密码、Session Secret
- Netlify Personal Access Token、站点访问令牌或其他 API Key

发布前运行 `git status --short`、`git ls-files` 和秘密扫描工具；一旦秘密进入 Git 历史，应立即轮换，而不是只删除最新文件。

## 参考

- [Netlify Next.js/OpenNext 支持](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/)
- [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)
- [Prisma 部署到 Netlify](https://www.prisma.io/docs/orm/prisma-client/deployment/serverless/deploy-to-netlify)
- [Prisma migrate deploy](https://docs.prisma.io/docs/cli/migrate)
