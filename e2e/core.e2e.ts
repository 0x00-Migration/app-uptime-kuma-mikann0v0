import { test, expect, afterAll } from 'acdev/test'

const testServer = Bun.serve({
    port: 0,
    fetch() {
        return new Response('<html><body>Directory listing</body></html>', {
            headers: { 'content-type': 'text/html; charset=utf-8' },
        })
    },
})
afterAll(() => testServer.stop())

const MONITOR_URL = `http://127.0.0.1:${testServer.port}/`

async function bootstrap(app: any) {
    // Fresh app data: the first run shows the database setup page.
    const needSetup = await app.evaluate("fetch('/setup-database-info').then(r=>r.json()).then(d=>d.needSetup)")
    if (needSetup) {
        await app.evaluate("fetch('/setup-database',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({dbConfig:{type:'sqlite'}})}).then(r=>r.text())")
        await app.reload()
        await expect(app.getByText('Create your admin account')).toBeVisible({ timeout: 30000 })
        await app.getByRole('textbox', { name: 'Username' }).fill('admin')
        await app.getByRole('textbox', { name: 'Password', exact: true }).fill('Testpass123!')
        await app.getByRole('textbox', { name: 'Repeat Password' }).fill('Testpass123!')
        await app.getByRole('button', { name: 'Create' }).click()
    }
    await expect(app.getByRole('link', { name: 'Add New Monitor' })).toBeVisible({ timeout: 30000 })
}

async function addHttpMonitor(app: any, name: string, url = MONITOR_URL) {
    await app.evaluate("document.querySelector('a[href=\"/add\"]').click()")
    await expect(app.getByRole('textbox', { name: 'Friendly Name' })).toBeVisible({ timeout: 15000 })
    await app.getByRole('textbox', { name: 'Friendly Name' }).fill(name)
    await app.getByRole('textbox', { name: 'URL' }).fill(url)
    await app.locator('#monitor-submit-btn').click()
    await expect(app.getByText(name).first()).toBeVisible({ timeout: 20000 })
}

test('1. 初始化 SQLite + 创建管理员 + HTTP 监控实时显示', async ({ app }) => {
    await bootstrap(app)
    await addHttpMonitor(app, 'HTTP Test')
    await expect(app.getByText('Up').first()).toBeVisible({ timeout: 20000 })
    await expect(app.getByText('200 - OK').first()).toBeVisible({ timeout: 30000 })
})

test('2. 暂停 / 恢复 / 删除监控', async ({ app }) => {
    await bootstrap(app)
    await addHttpMonitor(app, 'Delete Test')
    await app.getByRole('button', { name: 'Pause' }).click()
    await app.getByRole('button', { name: 'Yes' }).click()
    await expect(app.locator('.modal-backdrop')).toHaveCount(0, { timeout: 10000 })
    await expect(app.getByRole('button', { name: 'Resume' })).toBeVisible({ timeout: 10000 })
    await app.evaluate("window.scrollTo(0, 0)")
    await app.getByRole('button', { name: 'Resume' }).evaluate((el: HTMLElement) => el.click())
    await expect(app.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 10000 })
    const delBtn = app.getByRole('button', { name: 'Delete' })
    await delBtn.evaluate((el: HTMLElement) => el.scrollIntoView({ block: 'center' }))
    await new Promise((r) => setTimeout(r, 300))
    await delBtn.click()
    await app.getByRole('button', { name: 'Yes' }).click()
    await expect(app.getByRole('heading', { name: /Delete Test/ })).toHaveCount(0, { timeout: 10000 })
})

test('3. 关键字监控 + DNS 监控', async ({ app }) => {
    await bootstrap(app)

    // Keyword monitor against the local test HTTP server.
    await app.evaluate("document.querySelector('a[href=\"/add\"]').click()")
    await expect(app.getByRole('textbox', { name: 'Friendly Name' })).toBeVisible({ timeout: 15000 })
    await app.locator('#name').fill('Keyword Test')
    await app.locator('#type').selectOption('keyword')
    await app.locator('#url').fill(MONITOR_URL)
    await app.locator('#keyword').fill('Directory listing')
    await app.locator('#monitor-submit-btn').click()
    await expect(app.getByRole('heading', { name: /Keyword Test/ })).toBeVisible({ timeout: 20000 })

    // DNS monitor using the public resolver preset.
    await app.evaluate("document.querySelector('a[href=\"/add\"]').click()")
    await expect(app.locator('#type')).toBeVisible({ timeout: 15000 })
    await app.locator('#type').selectOption('dns')
    await app.locator('#name').fill('DNS Test')
    await app.locator('#hostname').fill('example.com')
    await app.locator('#monitor-submit-btn').click()
    await expect(app.getByRole('heading', { name: /DNS Test/ })).toBeVisible({ timeout: 20000 })
})

test('4. 新建状态页并测试复制链接', async ({ app }) => {
    await bootstrap(app)
    await app.evaluate("document.querySelector('a[href=\"/manage-status-page\"]').click()")
    await expect(app.getByRole('link', { name: 'New Status Page' })).toBeVisible({ timeout: 15000 })
    await app.evaluate("document.querySelector('a[href=\"/add-status-page\"]').click()")
    await expect(app.locator('#name')).toBeVisible({ timeout: 15000 })
    await app.locator('#name').fill('My Status')
    await app.locator('#slug').fill('my-status')
    await app.locator('#monitor-submit-btn').click()
    await expect(app.getByText('My Status').first()).toBeVisible({ timeout: 20000 })
    await app.evaluate("location.assign('/manage-status-page')")
    await new Promise((r) => setTimeout(r, 1000))
    const loginBtn = app.getByRole('button', { name: 'Log in' })
    const newPageLink = app.getByRole('link', { name: 'New Status Page' })
    await expect(loginBtn.or(newPageLink)).toBeVisible({ timeout: 15000 })
    if (await loginBtn.isVisible()) {
        await app.getByRole('textbox', { name: 'Username' }).fill('admin')
        await app.getByRole('textbox', { name: 'Password' }).fill('Testpass123!')
        await loginBtn.click()
    }
    const copyBtn = app.getByRole('button', { name: '复制链接' }).first()
    await expect(copyBtn).toBeVisible({ timeout: 15000 })
    await copyBtn.evaluate((el: HTMLElement) => el.scrollIntoView({ block: 'center' }))
    await new Promise((r) => setTimeout(r, 300))
    await copyBtn.click()
    await expect(app.locator('#copied-status-link')).toContainText('/status/my-status', { timeout: 10000 })
})

test('5. 新功能：一键导出监控配置', async ({ app }) => {
    await bootstrap(app)
    await addHttpMonitor(app, 'Export Test')
    await app.evaluate("document.querySelector('a[href=\"/dashboard\"]').click()")
    await expect(app.locator('#export-config-btn')).toBeVisible({ timeout: 15000 })
    await app.locator('#export-config-btn').click()
    await expect(app.locator('#export-config-text')).toHaveValue(/Export Test/, { timeout: 10000 })
    await expect(app.locator('#export-config-download')).toHaveAttribute('download', 'uptime-kuma-monitors.json')
})

test('6. 总管能操作：核心控件有可读名字', async ({ app }) => {
    await bootstrap(app)
    const snap = await app.snapshot()
    const text = JSON.stringify(snap)
    expect(text).toContain('Add New Monitor')
    expect(text).toContain('Search monitored sites')
    expect(text).toContain('导出监控配置')
})

test('7. 新功能：导出心跳历史 CSV', async ({ app }) => {
    await bootstrap(app)
    await addHttpMonitor(app, 'Heartbeat Test')
    await expect(app.getByText('200 - OK').first()).toBeVisible({ timeout: 30000 })
    await app.locator('#export-heartbeats-btn').click()
    await expect(app.locator('#export-heartbeats-text')).toBeVisible({ timeout: 10000 })
    await expect(app.locator('#export-heartbeats-text')).toHaveValue(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/, { timeout: 10000 })
    await expect(app.locator('#export-heartbeats-download')).toHaveAttribute('download', 'uptime-kuma-heartbeats.csv')
})
