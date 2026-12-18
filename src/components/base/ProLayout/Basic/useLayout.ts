import {
  computed,
  h,
  provide,
  reactive,
  toRefs,
  watchEffect,
  type CSSProperties,
  type Slots,
  type ExtractPropTypes
} from 'vue'
import { pick, isObject } from 'lodash-es'
import useConfigInject from 'ant-design-vue/es/config-provider/hooks/useConfigInject'
import type { VueNode } from 'ant-design-vue/es/_util/type'
import { getMenuFirstChildren, getSlot } from '../util'
import {
  defaultRouteContext,
  routeContextInjectKey,
  type BreadcrumbProps,
  type RouteContextProps
} from '../RouteContext'
import { LayoutType } from '../defaultSettings'
import type {
  BreadcrumbRender,
  HeaderRender,
  LeftContentRender,
  RightContentRender,
  TopHeaderMenuRender
} from '../typings'
import useProLayoutStyle from '../style'
import Header from './Header'
import type { basicLayoutProps, BasicLayoutProps } from './layoutProps'

/** 统一维护导航状态和页面容器注入的布局上下文。 */
export function useLayout(
  props: Readonly<ExtractPropTypes<typeof basicLayoutProps>>,
  slots: Slots,
  emit: (name: LayoutEvent, ...args: any[]) => void
) {
  const { prefixCls } = useConfigInject('layout', {})
  const isTop = computed(() => props.layout === 'top')
  const hasSide = computed(() => props.layout === 'mix' || props.layout === 'side' || props.layout === 'sider' || false)
  const hasSplitMenu = computed(() => props.layout === 'mix' && props.splitMenus)
  const hasFlatMenu = computed(() => {
    return hasSide.value && hasSplitMenu.value
  })
  const siderWidth = computed(() => {
    if (props.layoutType === LayoutType.PAD) {
      return props.collapsed ? 0 : props.siderWidth
    }
    return props.collapsed ? props.collapsedWidth : props.siderWidth
  })

  const stylePrefixCls = computed(() => 'pro-layout')
  const [, hashId] = useProLayoutStyle(stylePrefixCls)
  const onCollapse = (collapsed: boolean) => {
    emit('update:collapsed', collapsed)
    emit('collapse', collapsed)
  }
  const onOpenKeys = (openKeys: string[] | false) => {
    emit('update:open-keys', openKeys)
    emit('openKeys', openKeys)
  }
  const onSelect = (selectedKeys: string[] | false) => {
    emit('update:selected-keys', selectedKeys)
    emit('select', selectedKeys)
  }
  const onMenuHeaderClick = (e: MouseEvent) => {
    emit('menuHeaderClick', e)
  }
  const onMenuClick = (args: any) => {
    emit('menuClick', args)
  }
  const onBack = (args: any) => {
    emit('backClick', args)
  }

  const onTabClick = (args: any) => {
    emit('historyTabClick', args)
  }

  const onTabEdit = (args: any) => {
    emit('historyTabEdit', args)
  }

  const onAppMenuClick = (args: any) => {
    emit('appMenuClick', args)
  }

  const onTabChange = (key: string | number) => {
    emit('update:active-key', key)
  }

  const baseClassName = computed(() => `${props.prefixCls}-basicLayout`)

  const className = computed(() => {
    return {
      [baseClassName.value]: true,
      [`${baseClassName.value}-top-menu`]: isTop.value,
      [`${baseClassName.value}-is-children`]: props.isChildrenLayout,
      [`${baseClassName.value}-fix-siderbar`]: props.fixSiderbar,
      [`${baseClassName.value}-${props.layout}`]: props.layout,
      [`${baseClassName.value}-${props.layoutType}`]: props.layoutType,
      [hashId.value]: true,
      ...(isObject(props.classNames) ? props.classNames || {} : {})
    }
  })

  const genLayoutStyle = reactive<CSSProperties>({
    position: 'relative'
  })

  watchEffect(() => {
    if (props.isChildrenLayout || (props.contentStyle && props.contentStyle.minHeight)) {
      genLayoutStyle.minHeight = 0
    }
  })

  const headerRender = (
    p: BasicLayoutProps & {
      hasSiderMenu: boolean
      headerRender: HeaderRender
      rightContentRender: RightContentRender
      leftContentRender: LeftContentRender
      topHeaderMenuRender: TopHeaderMenuRender
    },
    matchMenuKeys?: string[]
  ): VueNode | null => {
    if (p.headerRender === false || p.pure || p.layout === 'sider') {
      return null
    }
    return h(Header, { ...p, matchMenuKeys: matchMenuKeys || [] })

    // <Header {...p} matchMenuKeys={matchMenuKeys || []} />;
  }

  const breadcrumb = computed<BreadcrumbProps>(() => ({
    ...props.breadcrumb,
    itemRender: getSlot<BreadcrumbRender>(slots, props, 'breadcrumbRender') as BreadcrumbRender
  }))

  const flatMenuData = computed(
    () => (hasFlatMenu.value && props.selectedKeys && getMenuFirstChildren(props.menuData, props.selectedKeys[0])) || []
  )

  const layoutType = computed(() => {
    return props.layoutType
  })

  const routeContext = reactive<RouteContextProps>({
    ...defaultRouteContext,
    ...(pick(toRefs(props), [
      'pure',
      'locale',
      'menuData',
      'openKeys',
      'selectedKeys',
      'contentWidth',
      'disableMobile',
      'fixSiderbar',
      'fixedHeader',
      'headerHeight',
      'collapsedWidth',
      'headerLeftWidth'
    ]) as any),
    siderWidth,
    breadcrumb,
    flatMenuData,
    hasSide,
    back: onBack,
    hasHeader: computed(() => props.headerRender !== false && !props.pure && props.layout !== 'sider'),
    flatMenu: hasFlatMenu,
    layoutType
  })

  provide(routeContextInjectKey, routeContext)

  return {
    prefixCls,
    isTop,
    hasSide,
    className,
    genLayoutStyle,
    headerRender,
    breadcrumb,
    onCollapse,
    onOpenKeys,
    onSelect,
    onMenuHeaderClick,
    onMenuClick,
    onTabClick,
    onTabEdit,
    onTabChange,
    onAppMenuClick
  }
}

type LayoutEvent =
  | 'update:collapsed'
  | 'collapse'
  | 'update:open-keys'
  | 'openKeys'
  | 'update:selected-keys'
  | 'select'
  | 'menuHeaderClick'
  | 'menuClick'
  | 'backClick'
  | 'historyTabClick'
  | 'historyTabEdit'
  | 'appMenuClick'
  | 'update:active-key'
