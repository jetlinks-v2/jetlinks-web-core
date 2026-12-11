import { defineConfig, mergeConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import form from './vite.form.config'
import AutoImport from 'unplugin-auto-import/vite'

export default mergeConfig(form, defineConfig({
  cacheDir: '/private/tmp/space-domain-vite-cache',
  plugins: [AutoImport({ imports: ['vue', 'vue-router'], dts: false })],
  resolve: { alias: { '@jetlinks-web-core': fileURLToPath(new URL('../src', import.meta.url)) } },
  server: { port: 8779, proxy: { '^/test(?:/|$)': 'http://127.0.0.1:18781' } },
  build: { outDir: '/private/tmp/space-domain-profile-preview', rollupOptions: { input: fileURLToPath(new URL('./space-profiles-preview.html', import.meta.url)) } },
}))
