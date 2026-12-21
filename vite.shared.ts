/** Workspace entry for Vite configs that share the platform's build setup. */
export { hasMenuPlugin } from './configs/plugin/has-menu'
export { createLeanVueBuildSupport, stripBuildSourcemapPlugin } from './configs/plugin/buildOptimize'
export { default as monacoEditorPlugin } from './configs/plugin/monaco-editor'
export { registerModulesAlias } from './configs/plugin/modules'
export { getDefine, getMergedEnv, getThemeConfigPath, v3Token } from './vite.setting'
export { sharedUiAliases } from './configs/shared-ui'
