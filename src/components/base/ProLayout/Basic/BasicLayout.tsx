import type {
  HeaderContentRender,
  HeaderRender,
  RightContentRender,
  LeftContentRender,
  CollapsedButtonRender,
  MenuExtraRender,
  SubMenuItemRender,
  MenuContentRender,
  MenuItemRender,
  MenuHeaderRender,
  LinksRender,
  LogoRender,
  HistoryRender,
  TopHeaderMenuRender
} from '../typings'
import SiderMenu from '../SiderMenu/SiderMenu'
import type { CSSProperties } from 'vue'
import { computed, defineComponent } from 'vue'
import { LayoutType } from '../defaultSettings'
import { getSlot } from '../util'
import { useLayout } from './useLayout'
import { Layout, LayoutContent, Breadcrumb, Tabs } from 'ant-design-vue'

import { basicLayoutProps } from './layoutProps'
export { basicLayoutProps, type BasicLayoutProps } from './layoutProps'

export default defineComponent({
  name: 'JProLayout',
  inheritAttrs: false,
  props: basicLayoutProps,
  emits: [
    'update:collapsed',
    'update:open-keys',
    'update:selected-keys',
    'update:active-key',
    'collapse',
    'openKeys',
    'select',
    'menuHeaderClick',
    'menuClick',
    'backClick',
    'historyTabClick',
    'historyTabEdit',
    'appMenuClick'
  ],
  setup(props, { emit, attrs, slots }) {
    const {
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
    } = useLayout(props, slots, emit)
    return () => {
      const {
        pure,
        onCollapse: propsOnCollapse,
        onOpenKeys: propsOnOpenKeys,
        onSelect: propsOnSelect,
        onMenuClick: propsOnMenuClick,
        ...restProps
      } = props

      const collapsedButtonRender = getSlot<CollapsedButtonRender>(slots, props, 'collapsedButtonRender')
      const headerContentRender = getSlot<HeaderContentRender>(slots, props, 'headerContentRender')
      const rightContentRender = getSlot<RightContentRender>(slots, props, 'rightContentRender')
      const leftContentRender = getSlot<LeftContentRender>(slots, props, 'leftContentRender')
      const customHeaderRender = getSlot<HeaderRender>(slots, props, 'headerRender')

      // menu
      const menuHeaderRender = getSlot<MenuHeaderRender>(slots, props, 'menuHeaderRender')
      const menuExtraRender = getSlot<MenuExtraRender>(slots, props, 'menuExtraRender')
      const menuContentRender = getSlot<MenuContentRender>(slots, props, 'menuContentRender')
      const menuItemRender = getSlot<MenuItemRender>(slots, props, 'menuItemRender')
      const subMenuItemRender = getSlot<SubMenuItemRender>(slots, props, 'subMenuItemRender')
      const linksRender = getSlot<LinksRender>(slots, props, 'linksRender')
      const logoRender = getSlot<LogoRender>(slots, props, 'logoRender')

      const historyRender = getSlot<HistoryRender>(slots, props, 'historyRender')

      const topHeaderMenuRender = getSlot<TopHeaderMenuRender>(slots, props, 'topHeaderMenuRender')

      const headerDom = computed(() => {
        return headerRender(
          {
            ...props,
            menuItemRender,
            subMenuItemRender,
            hasSiderMenu: hasSide.value,
            menuData: props.menuData,
            onCollapse,
            onOpenKeys,
            onSelect,
            onMenuHeaderClick,
            rightContentRender,
            leftContentRender,
            collapsedButtonRender,
            headerTitleRender: menuHeaderRender,
            menuExtraRender,
            menuContentRender,
            headerContentRender,
            logo: logoRender || props.logo,
            headerRender: customHeaderRender,
            topHeaderMenuRender: topHeaderMenuRender,
            theme: (props.theme || 'dark').toLocaleLowerCase().includes('dark') ? 'dark' : 'light'
          },
          props.matchMenuKeys
        )
      })
      const hasHeader = computed(() => !!headerDom.value)
      const siderHeaderHeight = computed(() => (hasHeader.value ? props.headerHeight : 0))

      if (pure) {
        return slots.default?.()
      }

      const siderProps = {
        ...restProps,
        logo: logoRender || restProps.logo,
        menuHeaderRender,
        menuExtraRender,
        menuContentRender,
        menuItemRender,
        subMenuItemRender,
        onCollapse,
        onSelect,
        onOpenKeys,
        onMenuClick,
        headerHeight: props.layoutType === LayoutType.LIST ? siderHeaderHeight.value : 0,
        ...(props.layoutType === LayoutType.CARD
          ? { siderWidth: props.cardSiderWidth, onAppMenuClick, linksRender }
          : {
              collapsedButtonRender,
              ...(props.layoutType === LayoutType.PAD ? { collapsedWidth: 0 } : { linksRender })
            })
      }
      if (props.layoutType === LayoutType.LIST) {
        return (
          <>
            <div class={className.value}>
              <Layout
                style={{
                  minHeight: '100vh',
                  ...((attrs.style as CSSProperties) || {})
                }}
              >
                {headerDom.value}
                <Layout
                  style={genLayoutStyle}
                  class={prefixCls.value}
                >
                  {!isTop.value && <SiderMenu {...siderProps} />}
                  <Layout>
                    <LayoutContent>{slots.default?.()}</LayoutContent>
                  </Layout>
                </Layout>
              </Layout>
            </div>
          </>
        )
      } else if (props.layoutType === LayoutType.PAD) {
        return (
          <div class={className.value}>
            <Layout
              style={{
                minHeight: '100vh',
                ...((attrs.style as CSSProperties) || {})
              }}
            >
              <SiderMenu {...siderProps} />

              <Layout
                style={genLayoutStyle}
                class={prefixCls.value}
              >
                {headerDom.value}
                <LayoutContent>{slots.default?.()}</LayoutContent>
              </Layout>
            </Layout>
          </div>
        )
      } else {
        return (
          <>
            <div class={className.value}>
              <Layout>
                <SiderMenu {...siderProps} />
                <Layout>
                  <Layout.Header
                    style={{
                      background: 'transparent',
                      padding: 0,
                      height: '40px',
                      ...(props.pageHeaderStyle || {})
                    }}
                  >
                    <Tabs
                      hide-add
                      type="editable-card"
                      class="history-tabs"
                      id="history-route-tabs"
                      tabBarStyle={{ margin: 0 }}
                      onTabClick={onTabClick}
                      onEdit={onTabEdit}
                      activeKey={props.historyActive}
                      onChange={onTabChange}
                    >
                      {historyRender
                        ? historyRender()
                        : props.historyRoutes.map((item) => (
                            <Tabs.TabPane
                              key={item.name}
                              tab={item.label}
                              closable={true}
                            />
                          ))}
                    </Tabs>
                  </Layout.Header>
                  <LayoutContent style={{ flex: '1 1 0', overflow: 'auto' }}>{slots.default?.()}</LayoutContent>
                  <Layout.Footer style={{ padding: '11px 24px', ...(props.pageFooterStyle || {}) }}>
                    <Breadcrumb
                      routes={breadcrumb.value.routes}
                      v-slots={{ itemRender: breadcrumb.value.itemRender }}
                    />
                  </Layout.Footer>
                </Layout>
              </Layout>
            </div>
          </>
        )
      }
    }
  }
})
