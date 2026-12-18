export interface AppIconConfigItem {
  code: string
  name?: string
  aliases?: string[]
  svg?: string
  color?: string
  fallbackIcon?: string
  scale?: number
  monochromeWhite?: boolean
}

export interface ResolvedAppIconPreset {
  code: string
  color?: string
  svgUrl?: string
  fallbackIcon?: string
  scale?: number
  monochromeWhite?: boolean
}

export interface AppIconLookupTarget {
  code?: string
  name?: string
}

export const APP_ICON_COLORS: {
  readonly green: string
  readonly orange: string
  readonly blue: string
  readonly cyan: string
  readonly purple: string
}

export const APP_ICON_PALETTE: readonly string[]

export const APP_ICON_CONFIG: AppIconConfigItem[]

export function resolveAppSvgUrl(
  svgRef?: string,
  svgModules?: Record<string, string>,
): string | undefined

export function findAppIconConfig(
  target?: string | AppIconLookupTarget | null,
  configList?: AppIconConfigItem[],
): AppIconConfigItem | undefined

export function resolveAppIconPreset(
  target?: string | AppIconLookupTarget | null,
  configList?: AppIconConfigItem[],
  svgModules?: Record<string, string>,
): ResolvedAppIconPreset | undefined
