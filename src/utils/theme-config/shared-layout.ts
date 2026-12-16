import type { ThemeStyleCssVars, ThemeStyleToken } from '../theme-style/types'

export const sharedLayout = {
  menuVariant: 'compact-search',
  showMenuSearch: false,
  siderWidth: 224
} satisfies ThemeStyleToken['layout']

export const sharedLayoutCssVars = {
  '--sidebar-w': '14rem',
  '--app-header-height': '56px',
  '--chrome-header-height': '56px',
  '--layout-menu-width': '10.875rem',
  '--layout-menu-collapsed-width': '64px',
  '--layout-menu-padding-x': '1rem',
  '--layout-menu-padding-y': '0.625rem',
  '--layout-menu-padding': 'var(--layout-menu-padding-y) var(--layout-menu-padding-x)',
  '--layout-menu-item-height': '2.25rem',
  '--layout-menu-item-gap': '0.25rem',
  '--layout-menu-item-padding-x': '0.5rem',
  '--layout-menu-item-padding-y': '0.5rem',
  '--layout-menu-item-padding': 'var(--layout-menu-item-padding-y) var(--layout-menu-item-padding-x)',
  '--layout-menu-item-icon-size': '1rem',
  '--layout-menu-item-font-size': '0.875rem',
  '--layout-menu-item-line-height': '1.25rem',
  '--layout-menu-item-radius': 'var(--r-3)',
  '--layout-menu-item-active-line-width': '2px',
  '--layout-menu-item-active-font-weight': '500',
  '--layout-menu-footer-height': '2.625rem',
  '--layout-menu-footer-padding-x': '0.75rem',
  '--layout-menu-footer-padding-y': '0.625rem',
  '--layout-menu-footer-padding': 'var(--layout-menu-footer-padding-y) var(--layout-menu-footer-padding-x)',
  '--layout-menu-footer-gap': '0.5rem',
  '--layout-menu-footer-icon-size': '1rem',
  '--layout-menu-footer-font-size': '0.875rem',
  '--layout-menu-footer-line-height': '1.375rem'
} satisfies ThemeStyleCssVars
