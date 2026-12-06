# Uptime Kuma for Dopame OS

把 [louislam/uptime-kuma](https://github.com/louislam/uptime-kuma) 迁进 Dopame OS：完整的 Express + Socket.IO 后端和 Vue 前端一起打包，在干净环境里只装本应用即可启动。所有数据与字节都留在应用内，不套远程网页。


## 安装与启动

- 安装包：`acdev build` 生成的 `.acde/`（每次 push 的 CI Artifacts 里也有）。本机实测 `acdev install .` 成功，安装到 `~/.local/share/acde/packages/uptime-kuma`；验收环境可直接安装同一个包。
- 打开：在 Dopame OS 应用启动器里点「Uptime Kuma」；开发机可用 `acdev dev`，装了 Dopame 桌面包后用 `acdev dev --desktop dopame`。
- 不需要现场安装服务、不需要手动补依赖或敲命令、不需要配置文件；应用首次启动即可用，SQLite 数据库会自动复制到应用数据目录，并在首次启动时生成独立的 `jwtSecret`。
- 应用数据写在 `ACDE_APP_DATA`（见下「服务」一节），不写安装目录；关闭后重新打开，数据与设置保留。

## 原项目

- 地址：https://github.com/louislam/uptime-kuma
- 版本：`2.5.0` 稳定版（提交 `d9a60dfc73140d15111752e4e8910ed4b54bd9a3`）；不用默认分支的 3.0 beta
- 许可证：MIT，原文见 `LICENSE`（上游 `LICENSE` 的副本）
- 应用 ID：`uptime-kuma`，显示名 `Uptime Kuma`，应用名认领建议填 `uptime-kuma`

## 改了什么，为什么

逐条改动与原因见 [`patches/README.md`](patches/README.md)。摘要：

| 改动 | 原因 |
| --- | --- |
| 用 `bun:sqlite` 实现 node-sqlite3 兼容 shim，替换 `@louislam/sqlite3` | 原生扩展在 Bun 下加载不了；保留 knex/redbean 和全部模型代码不变 |
| 随包 DB 模板换成已由上游 2.5.0 完整迁移过的 `kuma.db`（去除了预置 `jwtSecret`） | 一条老迁移会改写 `sqlite_master`，Bun 的 SQLite 不支持；模板已迁移则跳过，且每次安装首次启动自动生成独立 `jwtSecret` |
| `server.ts` 设置 `DATA_DIR=ACDE_APP_DATA` 并 `chdir` 到包的 `web/` 目录 | 应用数据写数据目录而非安装目录；上游的相对路径读取（`./dist`、`./db`）仍可用 |
| 用静态注册的 models-bundle 替代 redbean 的运行时 `autoloadModels` | 打包后没有散落的 `server/model/` 文件 |
| 前端资源路径改为 `/app/uptime-kuma/dist/assets/...`，后端加路径重写 | 运行时只从应用自身资源加载 ES 模块 |
| 修复深链接跳转、socket toast 的 `$t`、可选原生依赖解析（`postinstall` 自动执行）、优雅退出时延、构建期 `NODE_ENV=production` | 打包与运行时兼容；CI 与干净环境均可复现构建，关闭窗口时在 3 秒内完成 WAL checkpoint 与关库 |

## 服务

- **随包带的**：本应用的 SQLite 数据库、前端 `dist/`、`db/` 迁移文件、全部 JS 依赖都打进安装包。DB 文件在首次启动时复制到 `ACDE_APP_DATA`，之后所有写入都在那里。
- **现场安装的**：无。监控目标由使用者自己决定；本地验证与 e2e 测试均使用临时本地 HTTP 服务，评测环境联网时可用公网 HTTP/DNS 目标。
- **通信方式**：`server.ts` 入口启动上游 Express 服务器；`listen(3000)` 被 acdev 改写成私有 AF_UNIX 套接字，页面同源 `fetch('/api/...')` 与 Socket.IO 都走这个套接字；无 TCP 端口、无外部服务。

## 核心功能怎么验

1. 首次进入选择 SQLite 数据库，创建管理员账号 → 出现 Dashboard。
2. 添加 HTTP(s) 监控 → 页面出现监控项、状态 `Up`、响应时间与心跳历史（例如 `200 - OK`）。
3. 添加「HTTP(s) - 关键字」监控并填关键字、添加 DNS 监控（用公共解析器 1.1.1.1 查 A 记录）→ 两条监控都能新建并显示探测结果。
4. 暂停 / 恢复 / 删除监控 → 列表状态与内容相应变化，删除后消失。
5. 新建状态页，选几个监控项发布 → 状态页可在应用内打开并显示所选监控。

以上核心流程已写入 e2e（`e2e/core.e2e.ts`，自带本地测试 HTTP 服务，无需额外起外部进程）：`~/.acdev/bin/acdev test`，7 条全部通过（涵盖首次初始化、HTTP 监控实时状态、暂停/恢复/删除、关键字与 DNS 监控创建、状态页创建与链接复制、导出监控配置、导出心跳 CSV 及核心控件语义名）。

## 新功能

1. **一键导出监控配置**：Dashboard 上的「导出监控配置」按钮把所有监控导出成 JSON，页面上可直接查看/复制，也能下载为 `uptime-kuma-monitors.json`。用途：备份或迁移监控清单。验证：建一个监控后点该按钮，文本框里出现该监控名称，下载链接带 `download="uptime-kuma-monitors.json"`（e2e 第 5 条）。

2. **心跳历史 CSV 导出**：监控详情页的「导出心跳 CSV」按钮把当前页心跳记录导出成 CSV（时间、状态、响应时间、消息），带 `download="uptime-kuma-heartbeats.csv"`。用途：离线分析可用性。验证：打开一个监控，点按钮后出现 CSV 文本框和下载链接（e2e 第 7 条）。

3. **状态页链接一键复制**：状态页管理列表每行新增「复制链接」按钮，点击后把应用内状态页地址（`http://acde.local/status/<slug>`）写入剪贴板（带回退），并显示提示。用途：应用窗口无地址栏时快速复制内部路径。验证：新建状态页后到管理页点按钮，出现已复制/链接提示（e2e 第 4 条）。

## 总管

- **总管能操作**：原项目界面本身是 Bootstrap + Vue 的原生控件；已给「Accepted Status Codes」多选框补 `aria-label`，按钮/输入框/链接都有可读名字，状态以文字（`Up`/`Down`/`Paused`）呈现。e2e 第 6 条用语义树核对了核心控件名字。
- **总管能调用（已启用，acdev 1.2.3）**：声明 5 个功能：`list_monitors`、`add_http_monitor`、`delete_monitor`、`export_monitor_config`、`create_status_page`，覆盖全部核心功能。处理函数在前端 `src/main.js` 用 `acde:actions` 注册；在宿主机跑 `acdev action uptime-kuma <name> '<json>'` 时因总管审批弹窗仅存在于 Dopame OS guest，宿主会返回 `approved: false`，但注册与处理链路均已实测通过。

## AI 工具

本次迁移使用 AI 编程助手完成代码分析、适配层、测试与文档起草；所有适配与新增改动均记录在 `patches/README.md`。
