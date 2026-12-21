import type { BreadcrumbRender, FormatMessage, HeaderContentRender, WithFalse, HeaderRender } from '../typings'
import { siderMenuProps } from '../SiderMenu/SiderMenu'
import type { CSSProperties, ExtractPropTypes, PropType } from 'vue'
import { defaultSettingProps } from '../defaultSettings'
import { baseHeaderProps } from '../TopHeader'
import { headerViewProps } from './Header'
import type { VueNode } from 'ant-design-vue/es/_util/type'
import type { BreadcrumbProps } from '../RouteContext'

export const basicLayoutProps = {
  ...defaultSettingProps,
  ...siderMenuProps,
  ...baseHeaderProps,
  ...headerViewProps,
  classNames: {
    type: Object,
    default: () => ({})
  },
  pure: Boolean,
  loading: Boolean,
  locale: {
    type: [Function, Boolean] as PropType<WithFalse<FormatMessage>>,
    default() {
      return (s: string) => s
    }
  },
  /**
   * 是否禁用移动端模式，有的管理系统不需要移动端模式，此属性设置为true即可
   */
  disableMobile: {
    type: Boolean,
    required: false
  },
  isChildrenLayout: {
    type: Boolean,
    required: false
  },
  /**
   * 兼用 content 的 margin
   */
  disableContentMargin: {
    type: Boolean,
    required: false
  },
  colSize: {
    type: Number,
    required: false
  },
  contentStyle: {
    type: [String, Object] as PropType<CSSProperties>,
    default: () => {
      return null
    }
  },
  breadcrumb: {
    type: [Object, Function] as PropType<BreadcrumbProps>,
    default: () => null
  },
  collapsedButtonRender: {
    type: [Function, Object, Boolean] as PropType<WithFalse<(collapsed?: boolean) => VueNode>>,
    default: () => undefined
  },
  breadcrumbRender: {
    type: [Object, Function, Boolean] as PropType<BreadcrumbRender>,
    default() {
      return null
    }
  },
  headerContentRender: {
    type: [Function, Object, Boolean] as PropType<HeaderContentRender>,
    default: () => undefined
  },
  headerRender: {
    type: [Object, Function, Boolean] as PropType<HeaderRender>,
    default: () => undefined
  }
}

export type BasicLayoutProps = Partial<ExtractPropTypes<typeof basicLayoutProps>>
