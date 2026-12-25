import { defineConfig } from 'vite'
import { sharedUiAliases } from './configs/shared-ui'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import Components from 'unplugin-vue-components/vite'
import AutoImport from 'unplugin-auto-import/vite'
import { VueAmapResolver } from '@vuemap/unplugin-resolver'
import svgLoader from 'vite-svg-loader'
import monacoEditorPlugin from './configs/plugin/monaco-editor'
import progress from 'vite-plugin-progress'
import * as path from 'path'
import { readFile } from 'node:fs/promises'
import {
  registerModulesAlias,
  copyFile,
  loadViteModulesPlugins,
  buildTimePlugin,
  createLeanVueBuildSupport,
  stripBuildSourcemapPlugin
} from './configs/plugin'
import {
  getDefine,
  getThemeConfigPath,
  v3Token,
  getModulesName,
  getProxyUrl,
  getMergedEnv
} from './vite.setting'
import { moduleFilterPlugin } from './configs/plugin/moduleFilterPlugin'
import { hasMenuPlugin } from './configs/plugin/has-menu'
import { configureProxyLifecycle } from './configs/proxy'
import { dedupeWatchPlugin } from './configs/plugin/dedupe-watch'
import {
  WORKSPACE_WATCH_IGNORED,
  workspaceModulesWatchPlugin
} from './configs/plugin/workspace-modules-watch'

const searchHistoryFiles = /[/\\]@jetlinks-web[/\\]components[/\\]es[/\\]Search[/\\]Advanced[/\\](Save)?History\.js$/
const updateSearchPopover = (source: string) => source.replace('onVisibleChange: visibleChange', 'onOpenChange: visibleChange')

export default defineConfig(async ({ mode, command }) => {
  const envDir = path.resolve(__dirname, '..')
  const env = getMergedEnv(mode, envDir)
  const isDev = command === 'serve'
  const publicPath = (env.VITE_PUBLIC_PATH || '/').trim() || '/'
  const themeConfigPath = getThemeConfigPath(envDir)
  const themeV3Token = await v3Token(envDir)

  const { moduleName, moduleNames, excludedModules } = getModulesName()
  const backendUrl = getProxyUrl()

  const envDefine = getDefine(env, mode, isDev, moduleName, publicPath)
  const leanVueBuild = isDev ? null : createLeanVueBuildSupport()

  return {
    envDir,
    base: publicPath,
    resolve: {
      dedupe: [
        'vue',
        'vue-router',
        'pinia',
        'vue-i18n',
        'lodash-es',
        'echarts',
        'xgplayer',
        'markdown-it',
        'marked',
        'ant-design-vue',
        '@ant-design/icons-vue',
        'dayjs',
        'axios',
        '@jetlinks-web/core'
      ],
      alias: [
        ...sharedUiAliases(path.resolve(__dirname, 'src')),
        ...Object.entries({
          '@theme-config': themeConfigPath,
          '@jetlinks-web-core': path.resolve(__dirname, 'src'),
          '@': path.resolve(__dirname, 'src'),
          ...registerModulesAlias()
        }).map(([find, replacement]) => ({ find, replacement }))
      ]
    },
    define: envDefine,
    // 允许独立验证或临时脚本显式指定缓存目录，避免与长期运行的主 dev server 共享 deps 状态。
    // 未配置时保持 Vite 默认的 jetlinks-web-core/node_modules/.vite 位置。
    cacheDir: env.VITE_CACHE_DIR ? path.resolve(env.VITE_CACHE_DIR) : path.resolve(__dirname, 'node_modules/.vite'),
    build: {
      outDir: moduleName ? path.resolve(envDir, `modules/${moduleName}/dist`) : path.resolve(envDir, `dist`),
      assetsDir: 'assets',
      sourcemap: false,
      cssCodeSplit: false,
      // 沿用 esbuild 压缩 CSS，避免 lightningcss 严格校验拦住历史模块里的 // 注释。
      cssMinify: 'esbuild',
      emptyOutDir: true,
      manifest: true,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 2000,
      assetsInlineLimit: 1000,
      rolldownOptions: {
        experimental: {
          // 跳过未引用重导出桶文件（如大型图标/工具库）的冗余解析，减少模块图规模与内存占用。
          lazyBarrel: true
        },
        output: {
          entryFileNames: `assets/[name].${new Date().getTime()}.js`,
          chunkFileNames: `assets/[name].${new Date().getTime()}.js`,
          assetFileNames: (pre) => {
            const assetName = pre.name || pre.names?.[0] || ''
            const fileType = assetName.split('.').pop()
            if (fileType && ['png', 'svg', 'ico', 'jpg'].includes(fileType)) {
              return `assets/[name].[ext]`
            }
            return `assets/[name].${new Date().getTime()}.[ext]`
          }
        }
      }
    },
    plugins: [
      {
        name: 'jetlinks-search-popover',
        transform(source, id) {
          if (searchHistoryFiles.test(id)) return updateSearchPopover(source)
        }
      },
      dedupeWatchPlugin(),
      workspaceModulesWatchPlugin({
        workspaceRoot: envDir,
        moduleNames,
        excludedModules
      }),
      hasMenuPlugin(),
      vue({
        ...(leanVueBuild ? { compiler: leanVueBuild.compiler } : {}),
        template: {
          compilerOptions: {
            isCustomElement: (tag) => tag === 'altcha-widget',
          },
        },
      }),
      ...(leanVueBuild ? [leanVueBuild.cleanupPlugin] : []),
      svgLoader({
        defaultImport: 'url',
        svgoConfig: {
          plugins: [
            {
              name: 'preset-default',
              params: {
                overrides: {
                  cleanupIds: false,
                  removeViewBox: false,
                },
              },
            }
          ],
        },
      }),
      vueJsx(),
      monacoEditorPlugin({
        languageWorkers: ['editorWorkerService', 'json', 'typescript']
      }),
      Components({
        resolvers: [VueAmapResolver()],
        directoryAsNamespace: true,
        dts: isDev
      }),
      AutoImport({
        imports: ['vue', 'vue-router'],
        dts: isDev ? 'src/auto-imports.d.ts' : false,
        resolvers: [VueAmapResolver()]
      }),
      stripBuildSourcemapPlugin(),
      buildTimePlugin(),
      moduleFilterPlugin(moduleNames, excludedModules),
      // progress(),
      copyFile(moduleName),
      ...loadViteModulesPlugins()
    ],
    server: {
      host: '0.0.0.0',
      port: Number(env.VITE_PORT),
      cors: true,
      fs: { allow: [ envDir] },
      watch: {
        ignored: WORKSPACE_WATCH_IGNORED
      },
      allowedHosts: [
        '.local-host.cn', // 允许的自定义域名
        'assure-highly-pine-dictionaries.trycloudflare.com',
      ],
      proxy: {
        [env.VITE_APP_BASE_API]: {
          // 优先使用命令行参数，其次使用环境变量
          target: backendUrl || env.VITE_APP_DEV_PROXY_URL,
          ws: true,
          changeOrigin: true,
          configure: configureProxyLifecycle,
          rewrite: (path) => path.replace(new RegExp(`^${env.VITE_APP_BASE_API}`), '')
        }
      }
    },
    css: {
      preprocessorMaxWorkers: 2,
      preprocessorOptions: {
        less: {
          modifyVars: {
            'root-entry-name': 'variable',
            'font-gray-900': '#1f2429',
            'font-gray-600': '#646c73',
            'font-gray-500': '#8d9399',
            'font-gray-400': '#c3c7cb',
            'font-gray-300': '#e4e6e7',
            'font-gray-200': '#eff0f1',
            'font-gray-50': '#f8f9fa',
            'font-gray-0': '#ffffff',
            'border-base-color': '#d9d9d9',
            ...themeV3Token
          },
          javascriptEnabled: true
        }
      }
    },
    optimizeDeps: {
      entries: ['index.html'],
      // Vite 8/Rolldown 会误把 vue-router 警告字符串中的 import('./MyPage.vue') 示例
      // 当作真实动态依赖，写入不存在的 deps/MyPage.vue。路由包保持源码转换即可避免这类假依赖。
      exclude: ['vue-router'],
      include: ['pinia', 'axios', 'lodash-es', '@vueuse/core', 'dayjs', 'md-editor-v3', 'dayjs/plugin/duration'],
      rolldownOptions: {
        plugins: [{
          name: 'jetlinks-search-popover',
          async load(id) {
            if (searchHistoryFiles.test(id)) {
              return updateSearchPopover(await readFile(id, 'utf8'))
            }
          }
        }],
        transform: {
          define: envDefine
        }
      }
    }
  }
})
