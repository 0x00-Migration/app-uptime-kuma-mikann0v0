# Patches applied to Uptime Kuma 2.5.0

All changes are in `upstream/` (a vendored copy of the tag `2.5.0`, commit `d9a60dfc73140d15111752e4e8910ed4b54bd9a3`). The upstream source is not rewritten in place without a record: every change is listed here.

## 1. `upstream/server/database.js`

Upstream:
```js
const Dialect = require("knex/lib/dialects/sqlite3/index.js");
Dialect.prototype._driver = () => require("@louislam/sqlite3");
```
Patched:
```js
Dialect.prototype._driver = () => require("../sqlite3-bun-shim");
```
**Why**: `@louislam/sqlite3` is a V8/native addon that Bun cannot load. The shim implements the small node-sqlite3 API that knex's sqlite3 dialect uses, backed by `bun:sqlite`.

## 2. `upstream/sqlite3-bun-shim.js` (new)

A node-sqlite3-compatible `Database` (`run`/`all`/`get`/`exec`/`serialize`/`close`, `OPEN_*` flags, callback style with `this.lastID`/`this.changes`). Uses `db.prepare()` + `finalize()`, converts JS `Date` bindings to Unix ms timestamps, and detects multi-statement migration SQL to run via `Database.exec()`.

**Why**: keeps knex/redbean-node and all model code unchanged.

## 3. `public/db/kuma.db`

Replaced the upstream `db/kuma.db` template with a database that was fully migrated by Uptime Kuma 2.5.0 itself (running upstream with Node + the original sqlite3 driver, then `PRAGMA wal_checkpoint(TRUNCATE)`).

**Why**: one migration (`patch-monitor-tls-info-add-fk.sql`) rewrites `sqlite_master`, which Bun's SQLite refuses even with `writable_schema`. Starting from an already-migrated template means the patch list is skipped at runtime. Pre-generated `jwtSecret` and WAL `-shm`/`-wal` companion files are stripped (`journal_mode = DELETE`) so each installation generates its own `jwtSecret` on first startup.

## 4. `server.ts` (new Dopame entry)

- sets `NODE_ENV=production`, `PORT ||= '3000'`, `DATA_DIR=ACDE_APP_DATA`;
- `process.chdir()` to the built package's `web/` directory so upstream's relative reads (`./dist/index.html`, `./db/...`) work;
- `require("./upstream/server/server.js")`.

**Why**: Dopame backends run with the app data directory as CWD and do not open TCP ports. acdev's preload converts the original `listen(3000)` into a private AF_UNIX socket.

## 5. `upstream/src/util.js`

`exports.isDev = false;`

**Why**: bundling evaluates modules before the entry's assignments run; in `acdev dev` `NODE_ENV` was `development`, which made Uptime Kuma open a Node inspector on port 9229. Production behavior is required in the competition environment.

## 6. `upstream/server/server.js` & `upstream/server/database.js` & `upstream/server/uptime-kuma-server.js`

- `process.env.NODE_ENV = "production";` (unconditional)
- `prometheusAPIMetrics` replaced with a 404 middleware (the real module reads `module.parent.filename`, which does not exist in the bundled CommonJS output)
- Express static path rewrite mapping `/app/uptime-kuma/dist/...`, `/app/uptime-kuma/...`, and deep-link `.../assets/...` back to `dist/`
- `shutdownFunction()` and `Database.close()` sleep reduced from 2000 ms to 150 ms so WAL checkpoint and DB close complete well within Dopame's 3 s `SIGKILL` window
- `uptime-kuma-server.js` resolves `index.html` candidate paths cleanly relative to `web/`.

**Why**: bundle compatibility, scoped asset URLs on deep links, and reliable graceful shutdown without `SIGKILL` data risk.

## 7. `upstream/config/vite.config.js` & `public/dist/`

Configured Vite with `base: "/app/uptime-kuma/dist/"` and `build.rollupOptions.external: ["acde:actions"]`, then rebuilt `public/dist/` cleanly.

**Why**: the runtime only loads ES modules from an app's own scoped web assets (`/app/uptime-kuma/dist/...`), and `acde:actions` is a virtual runtime module provided by Dopame OS.

## 8. Optional dependency stubs (`stubs/`) & `scripts/patch-deps.mjs`

`deasync`, `sqlite3`, `better-sqlite3`, `mysql`, `pg-query-stream`, `electron` are replaced by tiny local packages exporting `{}`. `scripts/patch-deps.mjs` runs via `package.json` `postinstall` (and in CI) to strip optional `require(...)` calls inside `knex` / `http-cookie-agent` / `playwright-core`.

**Why**: Bun's bundler resolves every `require()` in transitive dependencies, including optional database drivers and Playwright's Electron loader. Running `patch-deps.mjs` automatically on `bun install` guarantees clean builds on fresh checkouts.

## 9. `acde.config.jsonc`

`entry: "/"` (the page comes from the original backend), `framework: "none"`, backend entry `server.ts`.

**Why**: acdev must not treat the `build` script in `package.json` as a framework builder (it would recurse), and the original Express server owns routing and the SPA.

## 10. `upstream/server/models-bundle.js` + `upstream/server/database.js`

`R.autoloadModels("./server/model")` is replaced by registering statically imported model classes:
```js
const models = require("./models-bundle");
for (const [name, Model] of Object.entries(models)) R.modelList[name] = Model;
```
**Why**: acdev bundles the backend into one file, so there is no loose `server/model/` directory at runtime. Without this, `R.store()` returns a plain Bean without `validate()` and adding a monitor fails with `bean.validate is not a function`.

## 11. `upstream/src/pages/Entry.vue`

The redirect to `/dashboard` now happens only when the current path is `/` or `/empty`.

**Why**: the app entry is `/`; direct loads of `/add`, `/manage-status-page`, `/status/<slug>` were bounced back to the dashboard, breaking deep links in an app windows without an address bar.

## 12. `upstream/src/mixins/socket.js`

`applyTranslation` / `toastSuccess` / `toastError` fall back to the raw message when `this.$t` is absent.

**Why**: some socket callbacks are invoked with `this` bound to the socket rather than a Vue component, producing `TypeError: this.$t is not a function` after saving a monitor.

## 13. Build-time `NODE_ENV=production`

`package.json` scripts and `.github/workflows/check.yml` set `NODE_ENV=production` for `acdev build`.

**Why**: Bun's bundler folds `process.env.NODE_ENV` at build time. Building as development bakes in `isDev = true`, which makes Uptime Kuma open a Node inspector on port 9229.

## 14. `upstream/src/main.js` (`acde:actions`)

Registered the 5 manager actions (`list_monitors`, `add_http_monitor`, `delete_monitor`, `export_monitor_config`, `create_status_page`) with socket/login readiness waits, sanitized outputs, full HTTP monitor defaults, and structured error handling.

## 15. `upstream/src/pages/EditMonitor.vue`

给三处「Accepted Status Codes」`VueMultiselect` 增加 `:aria-label="$t('Accepted Status Codes')"`。

**Why**: 该多选框在语义树里没有可读名字，总管 AI 无法可靠识别；补名字后 e2e 第 6 条可核对核心控件都有语义名称。

## 16. `upstream/src/pages/Dashboard.vue` & `upstream/src/pages/Details.vue`

- `Dashboard.vue`：新增「导出监控配置」按钮，导出监控列表 JSON 并提供 `download="uptime-kuma-monitors.json"` 下载链接。
- `Details.vue`：新增「导出心跳 CSV」按钮，使用 `dayjs.utc()` 将当前页心跳记录（time/status/ping/message）导出为标准 UTC ISO 时间戳的 CSV 文本，并提供 `download="uptime-kuma-heartbeats.csv"` 下载链接。

**Why**: 新功能，便于备份监控配置与离线分析监控可用性；不影响上游逻辑。

## 17. `upstream/src/pages/ManageStatusPage.vue` & `upstream/server/socket-handlers/status-page-socket-handler.js`

- 状态页列表每行新增始终可见的「复制链接」按钮：调用剪贴板 API（带 `execCommand('copy')` 回退）复制 `http://acde.local/status/<slug>` 并显示结果提示。
- `status-page-socket-handler.js`：在 `addStatusPage` 保存后调用 `StatusPage.sendStatusPageList(...)`，使新建状态页立即同步到列表。

**Why**: 新功能，应用窗口没有地址栏，用户无法直接复制状态页地址；保持操作按钮始终可见也便于总管识别操作。
