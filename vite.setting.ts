import { theme } from 'ant-design-vue/lib'
import convertLegacyToken from 'ant-design-vue/lib/theme/convertLegacyToken'
import { build } from 'esbuild'
import fs from 'fs'
import path from 'path'
import { loadEnv } from 'vite'
import dotenv from 'dotenv'

const defaultThemeConfigPath = path.resolve(__dirname, 'configs/theme/index.ts')

export const getThemeConfigPath = (envDir: string) => {
  const customThemeConfigPath = path.resolve(envDir, 'configs/theme/index.ts')

  if (fs.existsSync(customThemeConfigPath)) {
    return customThemeConfigPath
  }

  return defaultThemeConfigPath
}

export const loadThemeConfig = async (envDir: string) => {
  const themeConfigPath = getThemeConfigPath(envDir)
  const result = await build({
    entryPoints: [themeConfigPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node22'
  })
  const code = result.outputFiles[0]?.text

  if (!code) {
    return {}
  }

  const themeModule = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

  return themeModule.default || {}
}

// 全仓 Less 实际引用的 Ant Design v3 兼容变量子集；避免向 3300+ Less 编译实例重复注入 920 个未使用变量。
const USED_V3_LESS_TOKEN_KEYS = new Set([
  'ant-prefix',
  'primary-color',
  'primary-color-hover',
  'primary-color-active',
  'primary-color-outline',
  'primary-1',
  'primary-2',
  'primary-5',
  'primary-6',
  'primary-7',
  'success-color',
  'success-color-hover',
  'success-color-active',
  'success-color-deprecated-bg',
  'warning-color',
  'warning-color-hover',
  'warning-color-active',
  'error-color',
  'error-color-hover',
  'error-color-active',
  'error-color-outline',
  'error-color-deprecated-bg',
  'info-color',
  'text-color',
  'text-color-secondary',
  'disabled-color',
  'disabled-bg',
  'disabled-active-bg',
  'border-color-base',
  'border-color-split',
  'border-radius-base',
  'modal-border-radius',
  'item-hover-bg',
  'shadow-1-down',
  'screen-md-min',
  'blue',
  'green',
  'red',
  'gold',
])

export const v3Token = async (envDir: string) => {
  const customTheme = await loadThemeConfig(envDir)
  const { defaultAlgorithm, defaultSeed } = theme
  const mapToken = defaultAlgorithm({ ...defaultSeed, ...customTheme })
  const legacyTokens = convertLegacyToken(mapToken) as Record<string, unknown>
  // 自动补齐被保留 token 值内部引用的上游 Less 变量（如 primary-color-outline -> @outline-fade、screen-md-min -> @screen-md）
  const requiredKeys = new Set(USED_V3_LESS_TOKEN_KEYS)
  const queue = [...requiredKeys]
  while (queue.length > 0) {
    const key = queue.pop()!
    const val = legacyTokens[key]
    if (typeof val !== 'string') continue
    const refs = val.match(/@[a-zA-Z][a-zA-Z0-9_-]*/g)
    if (!refs) continue
    for (const ref of refs) {
      const refKey = ref.slice(1)
      if (refKey in legacyTokens && !requiredKeys.has(refKey)) {
        requiredKeys.add(refKey)
        queue.push(refKey)
      }
    }
  }
  return Object.fromEntries(
    Object.entries(legacyTokens).filter(([key]) => requiredKeys.has(key)),
  )
}

const parseEnvFile = (envPath: string): Record<string, string> => {
  if (!fs.existsSync(envPath)) {
    return {}
  }

  return dotenv.parse(fs.readFileSync(envPath))
}

const getRootEnvOverride = (envDir: string, mode: string) => {
  const rootEnvPath = path.resolve(envDir, '.env')
  const fallbackEnvPath = path.resolve(envDir, '.env.development')
  const modeEnvPath = path.resolve(envDir, `.env.${mode}`)
  const envFiles = fs.existsSync(rootEnvPath)
    ? [rootEnvPath]
    : [fallbackEnvPath]

  if (modeEnvPath !== envFiles[envFiles.length - 1]) {
    envFiles.push(modeEnvPath)
  }

  return envFiles.reduce<Record<string, string>>((acc, envPath) => ({
    ...acc,
    ...parseEnvFile(envPath)
  }), {})
}

export const getMergedEnv = (mode: string, envDir: string) => {
  const rootEnvOverride = getRootEnvOverride(envDir, mode)

  return {
    // 部署方式独立于 saas/cloud 业务环境，未配置时沿用 SaaS 部署。
    ...loadEnv(mode, __dirname, ''),
    ...rootEnvOverride,
    ...getRuntimeAppEnv()
  } as Partial<ImportMetaEnv>
}

export const getDefine = (
  env: Partial<ImportMetaEnv>,
  mode: string,
  isDev: boolean,
  mavenName: string,
  publicPath: string
) => {

  const envDefine = Object.entries(env).reduce((acc, [key, val]) => {
    if (key.startsWith('VITE_')) {
      acc[`import.meta.env.${key}`] = JSON.stringify(val)
    }
    return acc
  }, {} as Record<string, string>)

  envDefine['import.meta.env.BASE_URL'] = JSON.stringify(publicPath)
  envDefine['import.meta.env.MODE'] = JSON.stringify(mode)
  envDefine['import.meta.env.DEV'] = String(isDev)
  envDefine['import.meta.env.PROD'] = String(!isDev)
  envDefine['import.meta.env.SSR'] = 'false'
  envDefine['import.meta.env.VITE_MODULE_NAME'] = JSON.stringify(mavenName)

  return envDefine
}

const parseCliAppEnv = () => {
  const cliEnv: Record<string, string> = {}

  for (let i = 0; i < process.argv.length; i += 1) {
    const arg = process.argv[i]
    if (!arg.startsWith('--VITE_APP_')) {
      continue
    }

    const rawArg = arg.slice(2)
    const equalIndex = rawArg.indexOf('=')

    if (equalIndex !== -1) {
      const key = rawArg.slice(0, equalIndex)
      const value = rawArg.slice(equalIndex + 1)
      cliEnv[key] = value
      continue
    }

    const nextArg = process.argv[i + 1]
    if (typeof nextArg === 'string' && !nextArg.startsWith('--')) {
      cliEnv[rawArg] = nextArg
      i += 1
    }
  }

  return cliEnv
}

export const getRuntimeAppEnv = () => {
  const processAppEnv = Object.entries(process.env).reduce((acc, [key, value]) => {
    if (key.startsWith('VITE_APP_') && value !== undefined) {
      acc[key] = value
    }
    return acc
  }, {} as Record<string, string>)

  return {
    ...processAppEnv,
    ...parseCliAppEnv()
  }
}

/** 解析模块白名单和排除列表；排除列表不改变宿主构建入口和输出目录。 */
export const getModulesName = (): { moduleNames: string[] | null, moduleName: string | null, excludedModules: string[] } => {
  const moduleNameIndex = process.argv.indexOf('--module-name')
  const excludeModulesIndex = process.argv.indexOf('--exclude-modules')
  const excludeModulesArg = excludeModulesIndex !== -1 ? process.argv[excludeModulesIndex + 1] : undefined
  const excludedModules = excludeModulesArg && !excludeModulesArg.startsWith('--')
    ? excludeModulesArg.split(',').map(name => name.trim()).filter(Boolean)
    : []
  let moduleNames: string[] | null = null

  if (moduleNameIndex !== -1) {
    const moduleNameStr = process.argv[moduleNameIndex + 1]
    // 支持逗号分隔的多个模块名
    moduleNames = moduleNameStr ? moduleNameStr.split(',').map(name => name.trim()) : null
  }

  // 兼容单个模块名的场景（向后兼容）
  // 如果是单个模块，传递模块名；如果是多个模块，传递null使用默认host配置
  const moduleName = moduleNames && moduleNames.length === 1 ? moduleNames[0] : null

  return {
    moduleNames,
    moduleName,
    excludedModules
  }
}

export const getProxyUrl = () => {
  let backendUrl: string | null = null
  const backendUrlFlag = '--backend-url'
  const inlineBackendUrl = process.argv.find((arg) => arg.startsWith(`${backendUrlFlag}=`))

  if (inlineBackendUrl) {
    backendUrl = inlineBackendUrl.slice(backendUrlFlag.length + 1)
  } else {
    const backendUrlIndex = process.argv.indexOf(backendUrlFlag)

    if (backendUrlIndex !== -1) {
      for (let i = backendUrlIndex + 1; i < process.argv.length; i += 1) {
        const arg = process.argv[i]

        if (!arg || arg === '--') {
          continue
        }

        if (arg.startsWith('--')) {
          continue
        }

        backendUrl = arg
        break
      }
    }
  }

  // 自动添加 http:// 前缀（如果用户未输入）
  if (backendUrl && !backendUrl.match(/^https?:\/\//)) {
    backendUrl = `http://${backendUrl}`
  }
  console.log('backendUrl', backendUrl)

  return backendUrl
}
