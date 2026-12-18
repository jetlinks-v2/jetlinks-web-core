import type { CSSProperties } from 'vue'
import type { VueNode } from 'ant-design-vue/es/_util/type'
import { Tooltip } from 'ant-design-vue'
import { LayoutType } from '../defaultSettings'
import IconFont from '../../Icon'
import type { SiderMenuProps } from './SiderMenu'

export const defaultRenderLogo = (
  logo?: VueNode | (() => VueNode),
  logoStyle?: CSSProperties,
  application: Array<any> = [],
  props?: any
): VueNode => {
  if (!logo) {
    return null
  }

  if (typeof logo === 'function') {
    return logo()
  }

  if (typeof logo === 'string') {
    return application.length ? (
      <Tooltip
        placement="rightTop"
        color="#fff"
        arrowPointAtCenter={true}
        v-slots={{
          title: () => {
            return application.map((item) => {
              return (
                <div class="sider-app-menus">
                  <div
                    class="sider-app-menus-item"
                    onClick={() => props.onAppMenuClick(item)}
                  >
                    {item.label}
                  </div>
                </div>
              )
            })
          }
        }}
      >
        <img
          src={logo}
          alt="logo"
          style={logoStyle}
        />
      </Tooltip>
    ) : (
      <img
        src={logo}
        alt="logo"
        style={logoStyle}
      />
    )
  }

  return logo
}

export const defaultRenderLogoAndTitle = (
  props: SiderMenuProps & { baseClassName?: string },
  renderKey: string | undefined = 'menuHeaderRender'
): VueNode | null => {
  const { logo = 'http://demo.jetlinks.cn/static/logo.760eb65c.png', logoStyle, title, layout, apps } = props
  const logoDom = defaultRenderLogo(logo, logoStyle, apps, props)

  if (props.layoutType === LayoutType.CARD) {
    return <a> {logoDom}</a>
  }

  const renderFunction = (props as Record<string, VueNode | ((...args: unknown[]) => VueNode)>)[renderKey || '']
  const showTitle = props.layout === 'sider' || !props.collapsed

  if (layout === 'mix' && renderFunction === false) {
    return null
  }

  const titleDom = <h1>{title}</h1>
  if (renderKey === 'menuHeaderRender' && layout !== 'sider') {
    return null
  }
  if (renderFunction === false) {
    return null
  }
  // call menuHeaderRender
  if (typeof renderFunction === 'function') {
    return renderFunction(logoDom, showTitle ? titleDom : null, props)
  }
  if (Array.isArray(renderFunction)) {
    return <>{renderFunction}</>
  }

  return (
    <a>
      {logoDom}
      {showTitle ? titleDom : null}
    </a>
  )
}

export const defaultRenderCollapsedButton = (collapsed?: boolean): VueNode =>
  collapsed ? <IconFont type={'MenuUnfoldOutlined'} /> : <IconFont type={'MenuFoldOutlined'} />
