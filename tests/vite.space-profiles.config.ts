import { defineConfig, mergeConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import form from './vite.form.config'

export default mergeConfig(form, defineConfig({
  cacheDir: '/private/tmp/space-domain-vite-cache',
  server: { port: 8779, proxy: { '^/test(?:/|$)': 'http://127.0.0.1:18781' } },
  build: { outDir: '/private/tmp/space-domain-profile-preview', rollupOptions: { input: fileURLToPath(new URL('./space-profiles-preview.html', import.meta.url)) } },
}))
