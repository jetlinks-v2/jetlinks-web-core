/**
 * 应用图标（SVG）与 DOM 底色集中维护配置
 *
 * 修改指南：
 * 1. 将 SVG 图标上传到 `jetlinks-web-core/src/assets/app-icons/`（直接放到 `src/assets/` 下也支持自动识别）；
 * 2. 在下方 `APP_ICON_CONFIG` 中修改对应应用的：
 *    - `svg`：直接填 SVG 文件名（如 `'device-ops.svg'`），或在文件顶部 `import xxx from './xxx.svg'` 后填变量；
 *    - `color`：圆角方块底色（由组件 DOM + CSS 纯色渲染，可引用 `APP_ICON_COLORS` 或直接填 `'#48BA61'`）；
 *    - `code` / `name` / `aliases`：匹配菜单 `options.app.code` 或应用名称（忽略大小写）；
 *    - `scale`（可选）：内部 SVG 占圆角方块比例，默认 `0.54`；
 *    - `monochromeWhite`（可选）：若上传的是黑色单色 SVG，设为 `true` 可通过 CSS 自动反白。
 */

export const APP_ICON_COLORS = {
  green: '#48BA61', // 绿：设备运维、巡检
  orange: '#E5813B', // 橙：门店运营、告警
  blue: '#317CE7', // 蓝：资源、AI、开放与集成、系统设置
  cyan: '#32ADE2', // 青蓝：视频、规则引擎、算法
  purple: '#6F67E1', // 紫：运维
}

export const APP_ICON_PALETTE = [
  APP_ICON_COLORS.blue,
  APP_ICON_COLORS.green,
  APP_ICON_COLORS.cyan,
  APP_ICON_COLORS.orange,
  APP_ICON_COLORS.purple,
]

export const APP_ICON_CONFIG = [
  {
    code: 'device-ops',
    name: '设备运维',
    aliases: ['device', 'device-operation', 'device-maintenance', 'device-manager', '设备管理'],
    svg: 'device-ops.svg',
    color: APP_ICON_COLORS.green,
    fallbackIcon: 'DatabaseOutlined',
  },
  {
    code: 'store-ops',
    name: '门店运营',
    aliases: ['store', 'store-operation', 'shop', 'retail'],
    svg: 'store-ops.svg',
    color: APP_ICON_COLORS.orange,
    fallbackIcon: 'ShopOutlined',
  },
  {
    code: 'resources',
    name: '资源',
    aliases: ['resource', 'res-app', '资源中心', '资源管理'],
    svg: 'resources.svg',
    color: APP_ICON_COLORS.blue,
    fallbackIcon: 'BlockOutlined',
  },
  {
    code: 'video',
    name: '视频',
    aliases: ['media', 'video-app', 'video-center', '视频中心', '视联中心'],
    svg: 'video.svg',
    color: APP_ICON_COLORS.cyan,
    fallbackIcon: 'VideoCameraOutlined',
  },
  {
    code: 'alarm',
    name: '告警',
    aliases: ['alarms', 'alarm-center', 'app-alarm-center', '告警中心'],
    svg: 'alarm.svg',
    color: APP_ICON_COLORS.orange,
    fallbackIcon: 'AlertOutlined',
  },
  {
    code: 'inspection',
    name: '巡检',
    aliases: ['patrol', 'patrol-app', '巡检管理', '巡检中心'],
    svg: 'inspection.svg',
    color: APP_ICON_COLORS.green,
    fallbackIcon: 'EnvironmentOutlined',
  },
  {
    code: 'ai',
    name: 'AI',
    aliases: ['agent', 'ai-center', 'ai-hub', 'ai-search-hub', 'AI中心', 'AI 中心'],
    svg: 'ai.svg',
    color: APP_ICON_COLORS.blue,
    fallbackIcon: 'RobotOutlined',
  },
  {
    code: 'rule-engine',
    name: '规则引擎',
    aliases: ['rule', 'rules', 'scene'],
    svg: 'rule-engine.svg',
    color: APP_ICON_COLORS.cyan,
    fallbackIcon: 'ApartmentOutlined',
  },
  {
    code: 'ops',
    name: '运维',
    aliases: ['link', 'operation', 'operations', 'maintenance', 'infrastructure', '运维中心'],
    svg: 'ops.svg',
    color: APP_ICON_COLORS.purple,
    fallbackIcon: 'ToolOutlined',
  },
  {
    code: 'open-integration',
    name: '开放与集成',
    aliases: ['open', 'integration', 'application-center', '开放平台'],
    svg: 'open-integration.svg',
    color: APP_ICON_COLORS.blue,
    fallbackIcon: 'ShareAltOutlined',
  },
  {
    code: 'algorithm',
    name: '算法',
    aliases: ['algo', 'algorithms', 'model', '算法中心', '算法管理'],
    svg: 'algorithm.svg',
    color: APP_ICON_COLORS.cyan,
    fallbackIcon: 'DeploymentUnitOutlined',
  },
  {
    code: 'system',
    name: '系统设置',
    aliases: ['settings', 'system-settings', '系统管理'],
    svg: 'system.svg',
    color: APP_ICON_COLORS.blue,
    fallbackIcon: 'SettingOutlined',
  },
  {
    code: 'default',
    name: '默认应用',
    aliases: [' Default App '],
    svg: 'default.svg',
    color: APP_ICON_COLORS.blue,
    fallbackIcon: 'AppstoreOutlined',
  },
]

/* ---------------- 以下为自动解析逻辑，日常修改图标与底色无需改动 ---------------- */

const localSvgModules = import.meta.glob(['./**/*.svg', '../*.svg'], {
  eager: true,
  import: 'default',
})

const normalizeKey = value => (typeof value === 'string' ? value.trim().toLowerCase() : '')

const isDirectAssetUrl = (value) => {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return false
  return /^(https?:\/\/|data:image\/|blob:|\/)/i.test(raw)
}

export const resolveAppSvgUrl = (svgRef, svgModules = localSvgModules) => {
  const raw = typeof svgRef === 'string' ? svgRef.trim() : ''
  if (!raw) return undefined
  if (isDirectAssetUrl(raw)) return raw

  const cleaned = raw.replace(/^\.?\//, '')
  const withExt = /\.svg$/i.test(cleaned) ? cleaned : `${cleaned}.svg`
  const baseName = withExt.split('/').pop()?.toLowerCase() || ''

  const directCandidates = [
    raw,
    `./${cleaned}`,
    `./${withExt}`,
    `../${cleaned}`,
    `../${withExt}`,
  ]

  for (const key of directCandidates) {
    if (typeof svgModules[key] === 'string' && svgModules[key]) {
      return svgModules[key]
    }
  }

  for (const [modulePath, assetUrl] of Object.entries(svgModules)) {
    if (typeof assetUrl !== 'string' || !assetUrl) continue
    const normalizedPath = modulePath.replace(/^\.\.?\//, '').toLowerCase()
    const fileName = normalizedPath.split('/').pop() || ''
    if (normalizedPath === withExt.toLowerCase() || (baseName && fileName === baseName)) {
      return assetUrl
    }
  }

  return undefined
}

export const findAppIconConfig = (target, configList = APP_ICON_CONFIG) => {
  if (!target) return undefined
  const codeKey = normalizeKey(typeof target === 'string' ? target : target.code)
  const nameKey = normalizeKey(typeof target === 'string' ? '' : target.name)
  if (!codeKey && !nameKey) return undefined

  const matchByKey = (key) => {
    if (!key) return undefined
    return configList.find((entry) => {
      if (normalizeKey(entry.code) === key) return true
      if (normalizeKey(entry.name) === key) return true
      return Array.isArray(entry.aliases) && entry.aliases.some(alias => normalizeKey(alias) === key)
    })
  }

  return matchByKey(codeKey) || matchByKey(nameKey)
}

export const resolveAppIconPreset = (
  target,
  configList = APP_ICON_CONFIG,
  svgModules = localSvgModules,
) => {
  const matched = findAppIconConfig(target, configList)
  if (!matched) return undefined

  return {
    code: matched.code,
    name: typeof matched.name === 'string' && matched.name.trim() ? matched.name.trim() : undefined,
    color: typeof matched.color === 'string' && matched.color.trim() ? matched.color.trim() : undefined,
    svgUrl: resolveAppSvgUrl(matched.svg, svgModules),
    fallbackIcon: typeof matched.fallbackIcon === 'string' ? matched.fallbackIcon.trim() : undefined,
    scale: typeof matched.scale === 'number' && matched.scale > 0 ? matched.scale : undefined,
    monochromeWhite: matched.monochromeWhite === true,
  }
}
