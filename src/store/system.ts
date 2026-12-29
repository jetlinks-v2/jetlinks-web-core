import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { defineStore } from 'pinia'
import { reactive, ref } from 'vue'
import { getDetails_api, preprocessorExists, settingDetail, systemVersion } from '@jetlinks-web-core/api/system/basis'
import { getTagsColor } from '@jetlinks-web-core/api/system/calendar'
import { getToken, LocalStore } from '@jetlinks-web/utils'
import { isSubApp } from '@jetlinks-web-core/utils/consts'
import { createFrontLanguageState, type FrontLanguageSource } from '@jetlinks-web-core/locales/frontLanguage'
import { withModuleStoreOverride } from './module-override'
import { getThemeStyle_api } from '@jetlinks-web-core/api/account/theme'
import { applyThemeColor, getInitialThemeColor, persistThemeColor } from '@jetlinks-web-core/utils/theme-color'
import {
  applyThemeStyle,
  getInitialThemeStyleConfig,
  getThemeStyleInitialColor,
  getThemeStylePrimaryColor,
  normalizeThemeStyle,
  persistThemeStyle,
  type ThemeStyleKey
} from '@jetlinks-web-core/utils/theme-style'
import { resolvePublicAssetUrl } from '@jetlinks-web-core/utils/public-asset'
import {
  getProjectCodeFromLocation,
  getProjectIdFromLocation,
  isApplicationRuntime,
  isProjectRuntime,
} from '@jetlinks-web-core/utils/project-runtime'
import { getProjectStorage } from '@jetlinks-web-core/utils/project-storage'
import { useBusinessApplicationContext } from './businessApplicationContext'

export type LayoutMode = 'mix' | 'side' | 'top'

export type SystemConfigProperties = Record<string, unknown>

export interface SystemConfigScope {
  scope: string
  properties: SystemConfigProperties
}

export interface SystemConfigResponse<T> {
  success: boolean
  result: T
}

/**
 * Shared system-store configuration boundary.
 *
 * Runtime modules may replace the source, but must keep the response semantics
 * used by the complete shared store so existing consumers retain one contract.
 */
export interface SystemConfigSource {
  queryScopes: (scopes: readonly string[]) => Promise<SystemConfigResponse<SystemConfigScope[]>>
  queryScope: (scope: string) => Promise<SystemConfigResponse<SystemConfigProperties>>
}

export const defaultSystemConfigSource: SystemConfigSource = {
  queryScopes: scopes => getDetails_api([...scopes]),
  queryScope: settingDetail,
}

export const layoutModes: readonly LayoutMode[] = ['mix', 'side', 'top']

// 历史 front 配置没有 layout，统一回退侧边导航，保持升级前的菜单行为。
export const normalizeLayoutMode = (value: unknown): LayoutMode => (
  layoutModes.includes(value as LayoutMode) ? value as LayoutMode : 'side'
)

// 与 normalizeLayoutMode 不同，非法值返回 undefined，便于调用方区分「未声明」和「显式 side」。
export const toLayoutMode = (value: unknown): LayoutMode | undefined => (
  layoutModes.includes(value as LayoutMode) ? value as LayoutMode : undefined
)

const resolveLayoutTitle = (frontTitle: unknown) => {
  const rawFrontTitle = typeof frontTitle === 'string' ? frontTitle : ''
  const normalizedFrontTitle = rawFrontTitle.trim()
  const applicationRuntime = isApplicationRuntime()
  const applicationName = applicationRuntime ? useBusinessApplicationContext().currentApplication?.name : undefined
  if (applicationName) return applicationName
  if (!applicationRuntime && !isProjectRuntime()) return rawFrontTitle

  // 应用路径使用应用 ID；固定 project scope 的项目 code 不能用于读取应用名称。
  const runtimeCode = applicationRuntime
    ? getProjectIdFromLocation()
    : getProjectCodeFromLocation()
  const runtimeStorage = getProjectStorage(runtimeCode)
  const runtimeName = applicationRuntime
    ? runtimeStorage?.name
    : runtimeStorage?.projectName || runtimeStorage?.name
  const cachedTitle = typeof runtimeName === 'string' ? runtimeName.trim() : ''

  if (applicationRuntime) {
    // 业务应用上下文未就绪时沿用应用缓存名称，再回退接口标题。
    return cachedTitle || normalizedFrontTitle
  }

  // 项目运行态优先使用 /system/config/scopes 返回的 front.title，浏览器本地缓存仅作为兜底。
  return normalizedFrontTitle || cachedTitle
}

interface LayoutType {
  siderWidth: number
  headerHeight: number
  collapsedWidth: number
  title: string
  logo: string
  layout: LayoutMode
}

export const createSystemStore = (source: SystemConfigSource) => defineStore('system', () => {
  const initialThemeStyle = getInitialThemeStyleConfig()
  const theme = ref<string>(initialThemeStyle.style === 'dark' ? 'dark' : 'light') // 主题色
  const themeStyle = ref<ThemeStyleKey>(initialThemeStyle.style)
  const themeStyleToken = ref(initialThemeStyle.token)
  const themeColor = ref<string>(applyThemeColor(getThemeStyleInitialColor(themeStyle.value, getInitialThemeColor())))
  const themeSyncRevision = ref(0)
  applyThemeStyle(themeStyle.value, themeColor.value)
  const ico = ref<string>(resolvePublicAssetUrl('favicon.ico')) // 浏览器标签页logo
  const systemInfo = ref<Record<string, any>>({})
  const microApp = ref<Record<string, any>>({})
  const calendarTagColor = new Map([
    ['holiday', 'rgb(161, 180, 204)'],
    ['weekend', 'rgb(149, 222, 100)'],
    ['workday', 'rgba(105,177,255)']
  ])
  const showThreshold = ref(true)
  // 业务应用只采用登录后按项目身份读取的配置，不能用登录页的公共配置覆盖项目语言。
  const supportsFrontLanguagePolicy = (source: FrontLanguageSource = 'public') =>
    !isSubApp && (!isApplicationRuntime() || (source === 'session' && !!getToken()))
  const { language, languageOptions, languageLabel, hasFrontLanguagePolicy, selectLanguage, applyFrontLanguages } =
    createFrontLanguageState(supportsFrontLanguagePolicy)
  const applySavedFrontLanguages = (value: unknown) => applyFrontLanguages(value, 'save')
  const sessionInitializedUserKey = ref('')

  const layout = reactive<LayoutType>({
    siderWidth: 208,
    headerHeight: 48,
    collapsedWidth: 48,
    title: '物联网平台', // 浏览器标签页title和系统名称
    logo: resolvePublicAssetUrl('images/login/logo.png'),
    layout: 'side'
  })

  /**
   * 切换主题色
   * @param type
   */
  const changeTheme = (type: string) => {
    theme.value = type
  }

  const changeThemeColor = (color: string) => {
    themeColor.value = persistThemeColor(color)
    const result = applyThemeStyle(themeStyle.value, themeColor.value)
    themeStyleToken.value = result.token
    themeSyncRevision.value += 1
  }

  const changeThemeStyle = (style: string, color?: string, persist = true) => {
    const themeStyleValue = normalizeThemeStyle(style)
    const apply = persist ? persistThemeStyle : applyThemeStyle
    const result = apply(themeStyleValue, color || getThemeStylePrimaryColor(themeStyleValue) || themeColor.value)
    theme.value = themeStyleValue === 'dark' ? 'dark' : 'light'
    themeStyle.value = result.style
    themeStyleToken.value = result.token
    themeColor.value = result.color
    themeSyncRevision.value += 1
  }

  const getUserThemeStyle = async () => {
    if (!getToken()) return undefined

    try {
      const resp = await getThemeStyle_api()
      return resp?.success === false
        ? undefined
        : normalizeThemeStyle(resp?.result?.content)
    } catch {
      return undefined
    }
  }

  /**
   * 修改其它配置项
   * @param code
   * @param value
   */
  const changeLayout = <K extends keyof LayoutType>(code: K, value: LayoutType[K]) => {
    layout[code] = value
  }

  /**
   * 修改浏览器标签ico
   * @param url
   */
  const changeIco = (url: string) => {
    const resolvedUrl = getFileReadUrl(resolvePublicAssetUrl(url))
    ico.value = resolvedUrl
    const icoDom: any = document.querySelector('link[rel="icon"]')!
    if (!icoDom) return
    icoDom.href = resolvedUrl
  }

  const changeTitle = (value: string) => {
    document.title = value
  }

  const handleFront = (
    _value: any,
    userThemeStyle?: ThemeStyleKey,
    persistPreferences = true,
    applyTheme = true,
  ) => {
    if (!_value) return
    const title = resolveLayoutTitle(_value.title)
    layout.title = title
    layout.logo = getFileReadUrl(resolvePublicAssetUrl(_value.logo))
    layout.layout = normalizeLayoutMode(_value.layout)
    if (applyTheme) {
      const frontThemeStyle = userThemeStyle || normalizeThemeStyle(_value.headerTheme)
      // localStorage 只负责接口返回前的首屏主题；登录后用户设置优先，系统设置兜底。
      changeThemeStyle(frontThemeStyle, getThemeStylePrimaryColor(frontThemeStyle), persistPreferences)
    }
    changeIco(_value.ico)
    changeTitle(title)
  }

  // 外链通过作品身份读取系统配置（包括地图 Key），无需读取浏览器账号的个人主题或覆盖本地偏好。
  const queryInfo = async (readSharedScopes?: SystemConfigSource['queryScopes']) => {
    const _keys = ['front', 'amap', 'paths']
    const userThemeStyle = readSharedScopes ? undefined : await getUserThemeStyle()
    const resp = await (readSharedScopes ?? source.queryScopes)(_keys)
    if (resp.success) {
      _keys.forEach((key: string) => {
        const _value = resp.result.find(item => item.scope === key)?.properties
        systemInfo.value[key] = _value ?? {}
        if (key === 'front') {
          if (!readSharedScopes) applyFrontLanguages(_value?.languages, 'session')
          handleFront(_value, userThemeStyle, !readSharedScopes)
        }
      })
    }
    return resp
  }

  const querySingleInfo = async (__keys: string, options?: { applyTheme?: boolean }) => {
    if (!__keys) return
    const applyTheme = options?.applyTheme ?? true
    const userThemeStyle = __keys === 'front' && applyTheme ? await getUserThemeStyle() : undefined
    const resp = await source.queryScope(__keys)
    if (resp.success) {
      const _value = resp.result
      systemInfo.value[__keys] = _value ?? {}
      if (__keys === 'front') {
        applyFrontLanguages(_value?.languages, 'public')
        handleFront(_value, userThemeStyle, true, applyTheme)
      }
    }
  }

  const setMircoData = () => {
    if (isSubApp) {
      microApp.value = (window as any).microApp.getData() // 获取主应用下发的数据
    }
  }

  const queryTagsColor = async () => {
    const answer: any = await getTagsColor()
    if (answer.success) {
      Object.keys(answer.result).forEach((i) => {
        calendarTagColor.set(i, answer.result[i])
      })
    }
  }

  const queryVersion = async () => {
    const resp = await systemVersion()
    if (resp.success && resp.result) {
      // const isCommunity = resp.result.edition === 'community'
      LocalStore.set('system_edition', resp.result.edition)
      LocalStore.set('system_version', resp.result.version)
    }
  }

  const getShowThreshold = async () => {
    const resp = await preprocessorExists()
    if (resp.success) {
      showThreshold.value = resp.result
    }
  }

  const isSessionInitializedFor = (userKey?: string) => {
    return !!userKey && sessionInitializedUserKey.value === userKey
  }

  const markSessionInitialized = (userKey?: string) => {
    sessionInitializedUserKey.value = userKey || ''
  }

  const resetSessionInitialization = () => {
    sessionInitializedUserKey.value = ''
  }

  return {
    systemInfo,
    theme,
    themeStyle,
    themeStyleToken,
    themeColor,
    themeSyncRevision,
    ico,
    layout,
    calendarTagColor,
    showThreshold,
    language,
    languageOptions,
    languageLabel,
    hasFrontLanguagePolicy,
    selectLanguage,
    supportsFrontLanguagePolicy,
    applySavedFrontLanguages,
    microApp,
    changeTheme,
    changeThemeStyle,
    changeThemeColor,
    changeLayout,
    changeIco,
    changeTitle,
    queryInfo,
    querySingleInfo,
    setMircoData,
    queryTagsColor,
    queryVersion,
    getShowThreshold,
    isSessionInitializedFor,
    markSessionInitialized,
    resetSessionInitialization
  }
})

const useSystemStoreBase = createSystemStore(defaultSystemConfigSource)

export const useSystemStore = withModuleStoreOverride(useSystemStoreBase)
