import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mergeConfig } from 'vite'
import { federation } from '@jetlinks-web/vite'
import base from './vite.config.mjs'

export default mergeConfig(base, {
  plugins: [federation({ name: 'current_state_test', remotes: {}, enableDynamicRemotes: true, isHost: true, shared: [] })],
  resolve: { alias: { '@device-manager-ui': fileURLToPath(new URL('../../../modules/device-manager-ui', import.meta.url)) } },
  server: { port: 9523, fs: { allow: [fileURLToPath(new URL('../../..', import.meta.url))] } },
  build: { outDir: join(tmpdir(), 'jetlinks-current-state-build'), rollupOptions: { input: fileURLToPath(new URL('./current-state.html', import.meta.url)) } },
})
