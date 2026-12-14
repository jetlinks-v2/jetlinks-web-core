import { defineConfig, mergeConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import form from './vite.form.config'

export default mergeConfig(form, defineConfig({
  server: { port: 8768, proxy: { '^/test(?:/|$)': 'http://127.0.0.1:18780' } },
  build: { outDir: '../dist/entity-form-verification', rollupOptions: { input: fileURLToPath(new URL('./entity-form-preview.html', import.meta.url)) } },
}))
