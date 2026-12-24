import { fileURLToPath } from 'node:url'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'

const cacheDir = await mkdtemp(join(tmpdir(), 'jetlinks-preview-table-actions-'))
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL('..', import.meta.url)),
  cacheDir,
  optimizeDeps: { entries: ['tests/tableActions/main.ts'] },
  plugins: [vue(), {
    name: 'table-actions-fixture',
    configureServer(server) {
      server.middlewares.use('/', async (request, response, next) => {
        if (request.url !== '/') return next()
        const html = await server.transformIndexHtml('/', '<!doctype html><html><head><meta charset="utf-8"><title>TableActions tests</title></head><body><main id="app"></main><script type="module" src="/tests/tableActions/main.ts"></script></body></html>')
        response.setHeader('Content-Type', 'text/html')
        response.end(html)
      })
    },
  }],
  server: { host: '127.0.0.1', port: 5187, strictPort: true },
})
await server.listen()
server.printUrls()

const close = async () => {
  await server.close()
  await rm(cacheDir, { recursive: true, force: true })
}
process.once('SIGINT', () => void close().finally(() => process.exit(0)))
process.once('SIGTERM', () => void close().finally(() => process.exit(0)))
