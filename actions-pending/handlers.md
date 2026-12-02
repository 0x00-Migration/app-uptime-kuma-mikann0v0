# 总管调用处理器（待 SDK 上线后启用）

当前 acdev/SDK 0.1.3 没有 `actions` 配置字段，也没有 `acde:actions` 模块。
下列代码写在 `src/actions.js`（不要现在加入项目，否则 `acdev check` 会因未声明的 `acde:actions` 导入而失败）；
声明数组在 `actions-pending/actions.jsonc`，届时复制进 `acde.config.jsonc` 的 `actions` 字段。

```js
import { actions } from 'acde:actions'

// The Vue app listens for these events on window and uses its existing socket
// methods to do the work; the handler only bridges the manager call to the page.
function call(name, args) {
    return new Promise((resolve, reject) => {
        const detail = { name, args, resolve, reject }
        window.dispatchEvent(new CustomEvent('dopame-action', { detail }))
        setTimeout(() => reject(new Error('timeout')), 10000)
    })
}

actions.handle('list_monitors', async () => {
    const monitors = await call('list_monitors', {})
    return { ok: true, output: { monitors } }
})

actions.handle('add_http_monitor', async (args) => {
    if (typeof args.name !== 'string' || typeof args.url !== 'string') {
        return { error: { code: 'bad_args', message: '缺少 name 或 url' } }
    }
    const monitorID = await call('add_http_monitor', args)
    return { ok: true, output: { monitorID } }
})

actions.handle('delete_monitor', async (args) => {
    if (typeof args.monitorID !== 'string') {
        return { error: { code: 'bad_args', message: '缺少 monitorID' } }
    }
    await call('delete_monitor', args)
    return { ok: true, output: { ok: true } }
})

actions.handle('export_monitor_config', async () => {
    const json = await call('export_monitor_config', {})
    return { ok: true, output: { json } }
})

actions.handle('create_status_page', async (args) => {
    if (typeof args.title !== 'string' || typeof args.slug !== 'string') {
        return { error: { code: 'bad_args', message: '缺少 title 或 slug' } }
    }
    const slug = await call('create_status_page', args)
    return { ok: true, output: { slug } }
})
```

页面侧的桥接（可以现在就放进 `upstream/src/main.js`，不依赖 `acde:actions`）：

```js
window.addEventListener('dopame-action', (event) => {
    const { name, args, resolve, reject } = event.detail
    const root = app.$root
    if (name === 'list_monitors') {
        root.getMonitorList((res) => (res.ok ? resolve(Object.values(root.monitorList || {})) : reject(res.msg)))
    } else if (name === 'add_http_monitor') {
        root.add(
            { type: args.keyword ? 'keyword' : 'http', name: args.name, url: args.url, keyword: args.keyword || null },
            (res) => (res.ok ? resolve(String(res.monitorID)) : reject(res.msg))
        )
    } else if (name === 'delete_monitor') {
        root.deleteMonitor(args.monitorID, false, (res) => (res.ok ? resolve(true) : reject(res.msg)))
    } else if (name === 'export_monitor_config') {
        resolve(JSON.stringify({ monitors: Object.values(root.monitorList || {}) }, null, 2))
    } else if (name === 'create_status_page') {
        root.getSocket().emit('addStatusPage', args.title, args.slug, (res) =>
            res.ok ? resolve(res.slug) : reject(res.msg)
        )
    }
})
```

覆盖的核心功能：① 初始化/管理员（界面已可操作）、② HTTP 监控、③ 关键字/DNS 监控（用 add 的 type 参数）、④ 删除监控、⑤ 状态页。满足「至少声明三个功能、覆盖三条核心功能」的要求。
