import { defineComponent, h } from 'vue'
import { configProps } from './context'
import { useComponentConfig } from './useComponentConfig'
import { ConfigProvider } from 'ant-design-vue'
import LocaleProvider from '../LocaleProvider/index.vue'
import { omit } from 'lodash-es'
import Empty from '../Empty'
import type { App } from 'vue'
import zh from '../locale/zh-CN'

const JConfigProvider = defineComponent({
  name: 'JConfigProvider',
  inheritAttrs: false,
  props: {
    ...configProps()
  },
  setup(props, { slots }) {
    // 作为 prop 传入 Ant Design Vue，确保其组件与 ProTable 共享同一个全局空状态。
    const renderEmpty = (componentName?: string) =>
      props.renderEmpty?.(componentName) || slots.renderEmpty?.({ componentName }) || <Empty />

    useComponentConfig(props)

    return () => {
      return h(
        ConfigProvider,
        {
          ...omit(props, [
            'IconConfig',
            'MapConfig',
            'SearchConfig',
            'PermissionButtonConfig',
            'FullPageConfig',
            'TableConfig',
            'componentsLocale'
          ]),
          renderEmpty
        },
        {
          default: () => h(LocaleProvider, { locale: props.componentsLocale || zh }, { default: slots.default })
        }
      )
    }
  }
})

JConfigProvider.config = ConfigProvider.config

JConfigProvider.install = function (app: App) {
  app.component('JConfigProvider', JConfigProvider)
}

export default JConfigProvider
