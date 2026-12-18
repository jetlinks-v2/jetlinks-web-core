import { withInstall } from 'ant-design-vue/es/_util/type'
import { Affix, Spin } from 'ant-design-vue'
import type { CSSProperties } from 'vue'
import { defineComponent, toRefs, computed } from 'vue'
import type { DefaultPropRender } from '../typings'
import { useRouteContext } from '../RouteContext'
import { getSlotVNode } from '../util'
import useProLayoutStyle from '../style'

import { pageContainerProps } from './props'
export * from './props'
import { ProPageHeader } from './ProPageHeader'

const PageContainer = defineComponent({
  name: 'JPageContainer',
  inheritAttrs: false,
  props: pageContainerProps,
  setup(props, { slots, attrs }) {
    const { loading, affixProps, ghost, childrenFullHeight } = toRefs(props)

    const value = useRouteContext()
    const { getPrefixCls } = value
    const prefixCls = props.prefixCls || getPrefixCls()

    const stylePrefixCls = computed(() => 'pro-layout')
    const [, hashId] = useProLayoutStyle(stylePrefixCls)
    const prefixedClassName = computed(() => `${prefixCls}-page-container`)
    const classNames = computed(() => {
      return {
        [hashId.value]: true,
        [prefixedClassName.value]: true,
        [`${prefixCls}-page-container-ghost`]: ghost.value
      }
    })

    const headerDom = computed(() => {
      // const tags = getSlotVNode<DefaultPropRender>(slots, props, 'tags');
      const headerContent = getSlotVNode<DefaultPropRender>(slots, props, 'content')
      const extra = getSlotVNode<DefaultPropRender>(slots, props, 'extra')
      const extraContent = getSlotVNode<DefaultPropRender>(slots, props, 'extraContent')
      const subTitle = getSlotVNode<DefaultPropRender>(slots, props, 'subTitle')
      const title = getSlotVNode<DefaultPropRender>(slots, props, 'title')

      return (
        <ProPageHeader
          {...props}
          prefixCls={undefined}
          prefixedClassName={prefixedClassName.value}
          ghost={ghost.value}
          title={title}
          subTitle={subTitle}
          content={headerContent}
          // tags={tags}
          extra={extra}
          extraContent={extraContent}
        />
      )
    })

    return () => {
      const { fixedHeader, pure } = props
      return (
        <>
          {pure ? (
            <div class={classNames.value}>{slots.default?.()}</div>
          ) : (
            <div
              class={classNames.value}
              style={{
                ...((attrs.style as CSSProperties) || {})
              }}
            >
              {fixedHeader && headerDom.value ? (
                <Affix
                  {...affixProps.value}
                  offsetTop={value.hasHeader && value.fixedHeader ? value.headerHeight : 0}
                >
                  {headerDom.value}
                </Affix>
              ) : (
                headerDom.value
              )}
              <div class={`${prefixedClassName.value}-grid-content`}>
                {loading.value ? (
                  <Spin />
                ) : slots.default ? (
                  <div>
                    <div
                      class={`${prefixedClassName.value}-children-content ${
                        childrenFullHeight.value ? 'children-full-height' : ''
                      } ${hashId.value}`}
                      style={{
                        ...((props.contentStyle as CSSProperties) || {})
                      }}
                    >
                      {slots.default()}
                    </div>
                    {value.hasFooterToolbar && (
                      <div
                        style={{
                          height: 48,
                          marginTop: 24
                        }}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </>
      )
    }
  }
})

export default withInstall(PageContainer)
