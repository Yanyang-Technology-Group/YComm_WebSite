# YComm

> 自托管的社区平台 —— **账号系统 · 论坛 · 下载区**，一个容器跑起来。

YComm 是一款面向自托管的社区型站点：经典论坛 + 资源下载站的形态，用现代技术栈（Next.js · Hono · PostgreSQL）实现。本地开发零安装、生产部署一条命令，开箱即用。

## 功能特色

- 👤 **账号系统** — 注册 / 邮箱验证 / 登录 / 找回密码，`owner` 引导建站。
- 💬 **论坛** — 版块、主题、回帖、点赞、编辑历史、新成员审核、搜索。
- 📦 **下载区** — 资源状态机、外链白名单门禁、两级审核、举报、每日配额。
- 🔐 **统一权限内核** — 角色（Owner / Admin / Member / Guest）+ 等级 + 访问策略（公开 / 需登录 / 邀请码）走同一判定链。
- 🚫 **违禁词拦截** — 后台维护词库，命中即拦。
- 🎨 **网页外观** — 默认 Flat Design，可在控制台「外观主题」切换 Apple UI（`@yu-cq/apple-ui`）、经典；切换时有过渡动画，界面风格在当前浏览器中保存。三种 UI 均支持自选配色和深浅色，账号配色继续跨设备同步。
- ⚡ **零安装开发** — 本地用 PGlite（嵌入式 Postgres），不用装数据库；生产用 Postgres 16，同一套 schema 与迁移。
- 📜 **开源合规** — AGPL-3.0-or-later，CI 强制依赖许可兼容 + DCO 签名。

## 技术架构

模块化单体（Modular Monolith），依赖方向单向强制：

```
web → api → 领域包 → kernel / db
```

- `apps/web`：Next.js 页面层，只调用 `@ycomm/api`，禁止直接接触数据库。
- `apps/api`：Hono HTTP 层，负责校验、鉴权与 DTO 编排。
- 领域包：`identity`（账号）、`access`（权限判定链）、`forum`（论坛）、`downloads`（下载区）、`moderation`（审核）、`notify`（邮件）、`jobs`（任务）、`audit`（审计）。
- 底座：`packages/db`（Drizzle schema + 迁移 + pglite/postgres 双驱动）、`packages/kernel`（env 校验、错误、日志、限流）。

依赖方向由 ESLint 在 CI 中强制校验，防止架构腐化。

## 快速开始

### 生产部署（Docker + Postgres）

```bash
cp .env.example .env
# 填上 DB_PASSWORD、SESSION_SECRET（openssl rand -base64 48）和 HTTPS SITE_URL
docker compose up -d --build
```

应用只绑定 `127.0.0.1:3000`，对外通过 Cloudflare Tunnel 或你自己的反向代理暴露。完整部署与运维说明见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。

### 本地开发（零安装）

```bash
npm install
npm run db:migrate          # 首次迁移（写入 .data/pglite）
npm run db:seed             # 种子：版块 / 下载分类 / 站点设置
npm run owner:create -- --username owner --email you@example.com --password <secret>
npm run dev                 # http://localhost:3000
```

首次进入站点：注册 → 邮箱验证（未配置邮件服务时控制台打印验证链接）→ 登录。
完整校验：`npm run verify`（lint + typecheck + test + license 检查）。

### 配置第三方登录和发件服务

用站长账号打开「管理后台 → 网站配置」。在「第三方登录」中为每个平台填写 Client ID 和 Client Secret；新建或更换客户端 ID 时需要填写配套密钥，仅更新密钥时保留原客户端 ID 即可。保存后无需重启，已绑定的账号不受同一应用密钥轮换影响。正在授权的用户如遇失败，重新发起登录即可。

先在第三方平台创建 **Web** 应用，将管理后台显示的回调地址登记到平台；生产环境须正确设置 `SITE_URL`，路径和 HTTPS 协议必须完全一致。

| 平台 | 回调地址示例 | 兼容的环境变量 |
| --- | --- | --- |
| [GitHub Developer Settings](https://github.com/settings/developers) | `https://community.yanyn.cn/api/auth/github/callback` | `OAUTH_GITHUB_CLIENT_ID`、`OAUTH_GITHUB_CLIENT_SECRET` |
| [Google Cloud](https://console.cloud.google.com/apis/credentials) | `https://community.yanyn.cn/api/auth/google/callback` | `OAUTH_GOOGLE_CLIENT_ID`、`OAUTH_GOOGLE_CLIENT_SECRET` |
| [Microsoft Entra](https://entra.microsoft.com/) | `https://community.yanyn.cn/api/auth/microsoft/callback` | `OAUTH_MICROSOFT_CLIENT_ID`、`OAUTH_MICROSOFT_CLIENT_SECRET` |

Google 需设置 OAuth 同意屏幕；测试状态下只有测试名单内的账号可授权。Microsoft 请选择「任何组织目录中的帐户和个人 Microsoft 帐户」，在 Web 平台注册回调、允许 Microsoft Graph 委托权限 `User.Read`，并填写客户端密钥的**值**（不是密钥 ID）。组织租户可能要求管理员同意。Google / Microsoft 用户须先用邮箱注册并登录，在个人中心「账号安全」手动绑定；不会按第三方邮箱自动合并账号。

网站保存的 OAuth 配置优先，未在网站配置的提供方继续使用原 `.env`。密钥加密保存且不会回显；部署时请保管同一份至少 32 位的 `SESSION_SECRET`。如果更换 `SESSION_SECRET`，需重新保存网站配置中的 OAuth 密钥和邮件凭据。不要将密钥提交到 Git。

「网站配置 → Resend 邮件服务」填写已验证域名的发件地址和 Resend API Key，保存即将发件模式切换为 Resend。「邮件中心 → 发件配置」仍可使用，与网站配置共用同一份配置，也可切换回 SMTP 或环境变量模式。

页脚版权结束年份从微软时间服务器 `time.windows.com` 同步（出站 UDP 123，按香港时区计算年份）。等待同步或同步失败时显示 `© 晏阳技术组 版权所有`，不显示年份，也不会用机器本地年份代替。

## 角色与权限

四种角色，权限矩阵统一由 `config/roles.ts` 定义：

| 角色 | 说明 | 如何获得 |
|---|---|---|
| `owner`（站长） | 全部权限，唯一，负责资源审核、角色授予、站点维护 | 建站时 `npm run owner:create`（或容器 `YCOMM_OWNER_*` 引导）；**全站仅一个** |
| `admin`（管理员） | 论坛/下载内容管理、用户管理、站点设置 | 站长在后台授予 |
| `member`（会员） | 发帖、上传资源、下载 | 注册并通过邮箱验证后默认 |
| `guest`（访客） | 只读公开内容 | 未登录 |

**把某个用户设为管理员：** 站长登录 → 顶栏「管理」→「用户」→ 找到该用户 → 授予 `admin` 角色。

- 只有站长能授予/撤销角色（`USER_ROLE_ASSIGN`），防止管理员自行提权；管理员之间也不能互相操作。
- 站长身份不可通过角色授予产生，只能由现任站长走「转移站长身份」（`SYSTEM_OWNER_TRANSFER`）流程移交。
- 站长密码丢失：用 `npm run owner:recover -- --password <新密码>` 在服务器控制台重置（无需邮件、无需 Web 会话），同时撤销其全部会话。详见 [docs/DATABASE.md](docs/DATABASE.md)。

通知实时通道为 `wss://<host>/api/ws`，与 HTTP 共用 3000 端口。`npm run dev/start` 使用自定义 Node server；生产必须通过 HTTPS 反向代理或 Cloudflare Tunnel 访问。REST 仍是通知数据的权威来源；当前事件总线仅支持单实例。

## 文档

- REST / WebSocket 与 Flutter 接入：[docs/API.md](docs/API.md)

- 部署与运维：[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- 数据库命令（迁移/种子/站长引导/救急重置）：[docs/DATABASE.md](docs/DATABASE.md)
- 贡献指南（DCO 与提交规范）：[CONTRIBUTING.md](CONTRIBUTING.md)
- 安全政策：[SECURITY.md](SECURITY.md)

## License

[AGPL-3.0-or-later](https://www.gnu.org/licenses/agpl-3.0.txt) — 详见 [LICENSE](LICENSE)。
