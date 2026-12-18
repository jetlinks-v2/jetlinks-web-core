import { Button, PageHeader, Tabs } from 'ant-design-vue'
import { unref, type FunctionalComponent, type VNodeChild } from 'vue'
import { useRouteContext } from '../RouteContext'
import { LayoutType } from '../defaultSettings'
import { useLocaleReceiver } from '../../LocaleReciver'
import type { PageContainerProps } from './index'

const renderFooter = (props: Omit<PageContainerProps, 'title'>): VNodeChild | JSX.Element => {
  const { tabList, tabActiveKey, onTabChange, tabBarExtraContent, tabProps } = props
  const tabPane = (item: any) => {
    return <span class={item.class || `tab-pane-${item.key}`}>{item.tab}</span>
  }
  if (tabList && tabList.length) {
    return (
      <Tabs
        class={`page-container-tabs`}
        activeKey={tabActiveKey}
        onChange={(key: string | number) => {
          if (onTabChange) {
            onTabChange(key)
          }
        }}
        tabBarExtraContent={tabBarExtraContent}
        {...tabProps}
      >
        {tabList.map((item) => (
          <Tabs.TabPane
            {...item}
            tab={tabPane(item)}
            key={item.key}
          />
        ))}
      </Tabs>
    )
  }
  return null
}

const renderPageHeader = (
  content: VNodeChild | (() => VNodeChild),
  extraContent: VNodeChild | (() => VNodeChild),
  prefixedClassName: string
): VNodeChild | JSX.Element | null => {
  if (!content && !extraContent) {
    return null
  }
  return (
    <div class={`${prefixedClassName}-detail`}>
      <div class={`${prefixedClassName}-main`}>
        <div class={`${prefixedClassName}-row`}>
          {content && (
            <div class={`${prefixedClassName}-content`}>{(typeof content === 'function' && content()) || content}</div>
          )}
          {extraContent && (
            <div class={`${prefixedClassName}-extraContent`}>
              {(typeof extraContent === 'function' && extraContent()) || extraContent}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export const ProPageHeader: FunctionalComponent<PageContainerProps & { prefixedClassName: string }> = (props) => {
  const {
    title,
    tabList,
    tabActiveKey,
    content,
    pageHeaderRender,
    header,
    extraContent,
    prefixedClassName,
    prefixCls,
    fixedHeader: _,
    showBack,
    onBack,
    ...restProps
  } = props

  const value = useRouteContext()

  const [contextLocale] = useLocaleReceiver('ProLayout')
  if (pageHeaderRender === false) {
    return null
  }

  if (pageHeaderRender) {
    return pageHeaderRender({ ...props })
  }
  let pageHeaderTitle = title
  if (!title && title !== false) {
    pageHeaderTitle = value.title
  }

  const unrefBreadcrumb = unref(value.breadcrumb || {})
  const breadcrumb = (props as any).breadcrumb || {
    ...unrefBreadcrumb,
    routes: unrefBreadcrumb.routes,
    itemRender: unrefBreadcrumb.itemRender
  }

  const backProps: any = {}

  if (showBack) {
    backProps.backIcon = <Button>{contextLocale.value.pageContainer.back}</Button>
    backProps.onBack = () => {
      if (props.onBack) {
        props.onBack()
      } else {
        value.back?.()
      }
    }
  }

  const styles =
    value.layoutType === LayoutType.CARD
      ? {
          padding:
            props.extra ||
            props.subTitle ||
            pageHeaderTitle ||
            tabList ||
            props.extraContent ||
            props.showBack ||
            props.title
              ? '16px 24px'
              : '0px'
        }
      : {}

  return (
    <div class={`${prefixedClassName}-wrap`}>
      <PageHeader
        style={styles}
        {...backProps}
        {...restProps}
        // {...value}
        title={pageHeaderTitle}
        breadcrumb={value.layoutType === LayoutType.LIST ? breadcrumb : null}
        footer={renderFooter({
          ...restProps,
          tabList,
          tabActiveKey
        })}
        prefixCls={prefixCls}
      >
        {header || renderPageHeader(content, extraContent, prefixedClassName)}
      </PageHeader>
    </div>
  )
}
