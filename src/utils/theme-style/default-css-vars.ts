import { CORE_SEMANTIC_CSS_VARS_LIGHT } from '../theme-config/palette'
import type { ThemeStyleCssVars } from './types'

/**
 * 浅色核心语义 CSS 变量默认值，直接由单一色板真源 LIGHT_THEME_PALETTE 派生。
 * 历史兼容变量统一由 src/styles/tokens-compat.css 在 :root 以纯 var(...) 别名映射。
 */
export const defaultThemeCssVars: ThemeStyleCssVars = CORE_SEMANTIC_CSS_VARS_LIGHT
