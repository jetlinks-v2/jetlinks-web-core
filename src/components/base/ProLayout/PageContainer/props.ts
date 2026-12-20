import { TabPaneProps } from 'ant-design-vue'
import type { ExtractPropTypes, PropType } from 'vue'
import { pageHeaderProps } from 'ant-design-vue/es/page-header'
import type { DefaultPropRender, PageHeaderRender } from '../typings'
import type { AffixProps, TabBarExtraContent } from './typings'

export const pageHeaderTabConfig = {
  /**
   * @name tabs 的列表
   */
  tabList: {
    type: [Object, Function, Array] as PropType<(Omit<TabPaneProps, 'id'> & { key?: string; class: string })[]>,
    default: () => undefined
  },
  /**
   * @name 当前选中 tab 的 key
   */
  tabActiveKey: String, //PropTypes.string,
  /**
   * @name tab 上多余的区域
   */
  tabBarExtraContent: {
    type: [Object, Function] as PropType<TabBarExtraContent>,
    default: () => undefined
  },
  /**
   * @name tabs 的其他配置
   */
  tabProps: {
    type: Object, //as PropType<TabsProps>,
    default: () => undefined
  },
  /**
   * @name 固定 PageHeader 到页面顶部
   */
  fixedHeader: Boolean, //PropTypes.looseBool,
  // events
  onTabChange: Function, //PropTypes.func,
  pure: Boolean
}
export type PageHeaderTabConfig = Partial<ExtractPropTypes<typeof pageHeaderTabConfig>>

export const pageContainerProps = {
  ...pageHeaderTabConfig,
  ...pageHeaderProps,
  prefixCls: {
    type: String,
    default: 'ant-pro'
  }, //PropTypes.string.def('ant-pro'),
  title: {
    type: [Object, String, Boolean, Function] as PropType<DefaultPropRender>,
    default: () => null
  },
  subTitle: {
    type: [Object, String, Boolean, Function] as PropType<DefaultPropRender>,
    default: () => null
  },
  content: {
    type: [Object, String, Boolean, Function] as PropType<DefaultPropRender>,
    default: () => null
  },
  extra: {
    type: [Object, String, Boolean, Function] as PropType<DefaultPropRender>,
    default: () => null
  },
  extraContent: {
    type: [Object, String, Boolean, Function] as PropType<DefaultPropRender>,
    default: () => null
  },
  header: {
    type: [Object, String, Boolean, Function] as PropType<DefaultPropRender>,
    default: () => null
  },
  pageHeaderRender: {
    type: [Object, Function, Boolean] as PropType<PageHeaderRender>,
    default: () => undefined
  },
  affixProps: {
    type: [Object, Function] as PropType<AffixProps>
  },
  ghost: {
    type: Boolean,
    default: () => false
  }, //PropTypes.looseBool,
  loading: {
    type: Boolean,
    default: () => undefined
  }, //PropTypes.looseBool,
  childrenFullHeight: {
    type: Boolean,
    default: () => true
  },
  pure: {
    type: Boolean,
    default: false
  },
  showBack: {
    type: Boolean,
    default: false
  },
  contentStyle: {
    type: Object,
    default: () => ({})
  },
  onBack: {
    type: Function
  }
}

export type PageContainerProps = Partial<ExtractPropTypes<typeof pageContainerProps>>
