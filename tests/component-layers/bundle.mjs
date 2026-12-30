import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import auto from 'unplugin-auto-import/vite'
import { resolve } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'

const root = resolve(import.meta.dirname, '../..')
const mocks = {
  '../../utils/comm': 'export const filterSelectNode = () => true',
  '../../utils/request-context': 'export const getUploadHeaders = () => ({})',
  '../../services/file-address': 'export const FileStaticPath = () => "/upload", getFileDownloadUrl = value => value, getFileReadUrl = value => value',
  '../../hooks/useTabSaveSuccess': 'export const useTabSaveSuccess = () => ({ onOpen: () => {} })',
  '../../api/system/user': `
    export const getDepartmentList_api = async () => ({ success: true, result: [{ id:"dept", name:"生产部" }] })
    export const getRoleList = async () => ({ success:true, result:[{groupId:"g",groupName:"角色组",roles:[{id:"viewer",name:"观察员"}]}] })
  `,
  '../../api/system/positions':
    'export const queryPageNoPage = async () => ({success:true, result:[{orgName:"生产部", name:"岗位", id:"post"}]})',
  '@jetlinks-web/core': 'export const request = { get: () => { throw Error("unexpected request") } }',
  '../../api/system/calendar':
    'export const queryEvents = async () => ({ success: true, result: [] }); export const saveEvents = () => { throw Error("unexpected save") }',
  '../../store':
    'export const useMenuStore = () => ({}); export const useSystemStore = () => ({ calendarTagColor: new Map([["id","red"]]) })'
}

/** 使用真实 Vue、Ant、表单、筛选条和日历。只替换宿主启动、网络以及日历存储。 */
export async function bundle(entry = 'fixture.ts', overrides = {}) {
  const dependencies = { ...mocks, ...overrides }
  const output = await build({
    root,
    configFile: false,
    logLevel: 'error',
    resolve: {
      alias: [
        { find: '@jetlinks-web-core/locales', replacement: resolve(import.meta.dirname, 'locale.ts') },
        { find: '@jetlinks-web/utils', replacement: resolve(root, 'src/utils/shared/util.ts') },
        { find: '@jetlinks-web-core', replacement: resolve(root, 'src') }
      ]
    },
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [
      {
        name: 'fixture-dependencies',
        enforce: 'pre',
        resolveId(id) {
          if (id.replaceAll('\\', '/').endsWith('/services/file-address')) return '\0../../services/file-address'
          if (Object.hasOwn(dependencies, id)) return '\0' + id
        },
        load(id) {
          if (id.startsWith('\0')) return dependencies[id.slice(1)]
        }
      },
      vue(),
      vueJsx(),
      auto({ imports: ['vue'], dts: false })
    ],
    build: {
      write: false,
      cssCodeSplit: false,
      lib: { entry: resolve(import.meta.dirname, entry), formats: ['iife'], name: 'ComponentLayers' },
      rollupOptions: { output: { inlineDynamicImports: true } }
    }
  })
  const assets = [output].flat().flatMap((group) => group.output)
  const css = assets
    .filter((item) => item.fileName.endsWith('.css'))
    .map((item) => item.source)
    .join('\n')
  const js = assets.find((item) => item.type === 'chunk').code
  return (
    '<!doctype html><html lang="zh"><meta charset="utf-8"><style>main{max-width:880px;margin:24px auto} section,button{margin:8px 0} output{display:block}' +
    css +
    '</style><div id="app"></div><script>' +
    js.replace(/<\/script/gi, '<\\/script') +
    '</script></html>'
  )
}

if (process.argv[1] === import.meta.filename && process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true })
  writeFileSync(resolve(process.argv[2], 'index.html'), await bundle())
}
