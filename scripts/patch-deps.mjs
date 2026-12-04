// Remove requires for native drivers that the bundled backend never uses.
// Uptime Kuma connects through our bun:sqlite shim, so knex's nested
// sqlite3/better-sqlite3 dialects are dead code. Their bare requires make
// acdev's bundler look for packages that cannot ship on Dopame OS.
import { readFileSync, writeFileSync } from 'node:fs'

const targets = [
    ['node_modules/knex/lib/dialects/sqlite3/index.js', "require('sqlite3')"],
    ['node_modules/knex/lib/dialects/better-sqlite3/index.js', "require('better-sqlite3')"],
    [
        'node_modules/redbean-node/node_modules/knex/lib/dialects/sqlite3/index.js',
        "require('sqlite3')",
    ],
    [
        'node_modules/redbean-node/node_modules/knex/lib/dialects/better-sqlite3/index.js',
        "require('better-sqlite3')",
    ],
    ['node_modules/http-cookie-agent/dist/utils/create_cookie_header_value.js', "require('deasync')"],
    ['node_modules/http-cookie-agent/dist/utils/save_cookies_from_header.js', "require('deasync')"],
    ['node_modules/playwright-core/lib/server/electron/loader.js', "require('electron')"],
]

for (const [file, needle] of targets) {
    try {
        const src = readFileSync(file, 'utf8')
        if (!src.includes(needle)) continue
        writeFileSync(file, src.replaceAll(needle, '({})'))
        console.log('patched', file)
    } catch {
        // optional file not installed: nothing to do
    }
}
