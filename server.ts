// Dopame OS entry for Uptime Kuma 2.5.0.
// The original server is CommonJS; acdev bundles it together with this entry.
// Its relative file reads (./dist, ./db) are resolved by chdir to the web/ dir,
// where those directories are copied from public/ at build time.
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const webDir = join(here, '..', 'web')

process.env.NODE_ENV = 'production'
process.env.PORT ||= '3000'
process.env.DATA_DIR =
    process.env.ACDE_APP_DATA || join(homedir(), '.local', 'share', 'acde', 'apps', 'uptime-kuma')
process.chdir(webDir)

// The original app creates its own http server; acdev's preload turns listen()
// into a private AF_UNIX socket, so no TCP port is opened.
require('./upstream/server/server.js')
