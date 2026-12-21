// 注入键与 hooks 及宿主共享，避免同名 Symbol 无法取得配置。
export { ComponentsEnum, MAPConfig, PermissionButtonConfig, SearchConfig } from '@jetlinks-web/constants'
export const FullPageConfig = Symbol('full-page')
export const TableConfig = Symbol('table-config')
