import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'

export interface ShellMenuSliderOptions {
  /** 同组内切换菜单项时触发平滑滑动的依赖（路由、选中键、展开键、语言等） */
  deps: () => unknown[]
  /** 切换应用或折叠侧栏等需要直接落位（不跨组飞移）的依赖 */
  snapDeps?: () => unknown[]
  /** 侧栏折叠状态，用于在折叠态兼容父级菜单图标高亮 */
  collapsed: Ref<boolean>
}

interface SliderChannel {
  className: string
  host: HTMLElement | null
  menu: HTMLElement | null
  slider: HTMLSpanElement | null
  animated: boolean
  rafId: number
  resizeObserver: ResizeObserver | null
  mutationObserver: MutationObserver | null
}

const createChannel = (className: string): SliderChannel => ({
  className,
  host: null,
  menu: null,
  slider: null,
  animated: false,
  rafId: 0,
  resizeObserver: null,
  mutationObserver: null,
})

const isElementVisible = (el: HTMLElement): boolean => {
  const rect = el.getBoundingClientRect()
  if (rect.width < 2 || rect.height < 2) return false
  const style = window.getComputedStyle(el)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  return parseFloat(style.opacity || '1') > 0.1
}

const findVisibleMatch = (menu: HTMLElement, selectors: string[]): HTMLElement | null => {
  for (const selector of selectors) {
    const candidates = menu.querySelectorAll<HTMLElement>(selector)
    for (const el of candidates) {
      if (isElementVisible(el)) return el
    }
  }
  return null
}

/**
 * 为 ProLayout 原生顶部应用菜单与左侧二级菜单挂载平滑滑动的高亮胶囊指示器。
 * 滑块挂在菜单外层宿主容器中，不修改 ant-menu 的 <ul> 子节点，避免干扰 rc-overflow 计算。
 */
export function useShellMenuSlider(
  rootRef: Ref<HTMLElement | undefined>,
  options: ShellMenuSliderOptions,
) {
  const topChannel = createChannel('shell-menu-slider--horizontal')
  const siderChannel = createChannel('shell-menu-slider--vertical')
  let settleTimer = 0
  let observerRafId = 0

  const scheduleObserverSync = () => {
    if (typeof window === 'undefined' || observerRafId) return
    observerRafId = window.requestAnimationFrame(() => {
      observerRafId = 0
      syncAll(false)
    })
  }

  const detachChannel = (channel: SliderChannel) => {
    if (channel.rafId) {
      window.cancelAnimationFrame(channel.rafId)
      channel.rafId = 0
    }
    channel.resizeObserver?.disconnect()
    channel.resizeObserver = null
    channel.mutationObserver?.disconnect()
    channel.mutationObserver = null
    if (channel.menu?.classList.contains('has-shell-menu-slider')) {
      channel.menu.classList.remove('has-shell-menu-slider')
    }
    channel.slider?.remove()
    channel.host = null
    channel.menu = null
    channel.slider = null
    channel.animated = false
  }

  const hideSlider = (channel: SliderChannel) => {
    if (channel.menu?.classList.contains('has-shell-menu-slider')) {
      channel.menu.classList.remove('has-shell-menu-slider')
    }
    if (channel.slider) {
      channel.slider.style.opacity = '0'
      channel.slider.classList.remove('is-animated')
    }
    channel.animated = false
  }

  const syncChannel = (
    channel: SliderChannel,
    host: HTMLElement | null,
    menu: HTMLElement | null,
    selectors: string[],
    snapWithoutAnimation = false,
  ) => {
    if (!host || !menu) {
      detachChannel(channel)
      return
    }

    if (channel.host !== host || channel.menu !== menu) {
      detachChannel(channel)
      const slider = document.createElement('span')
      slider.className = `shell-menu-slider ${channel.className}`
      slider.setAttribute('aria-hidden', 'true')
      host.appendChild(slider)
      channel.host = host
      channel.menu = menu
      channel.slider = slider

      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => scheduleObserverSync())
        ro.observe(host)
        ro.observe(menu)
        channel.resizeObserver = ro
      }
      if (typeof MutationObserver !== 'undefined') {
        const mo = new MutationObserver((records) => {
          // 忽略菜单根节点自身 class 变更（如 has-shell-menu-slider），避免微任务自触发死循环。
          if (records.some(record => record.target !== menu)) {
            scheduleObserverSync()
          }
        })
        mo.observe(menu, {
          subtree: true,
          attributes: true,
          attributeFilter: ['class'],
        })
        channel.mutationObserver = mo
      }
    }

    const activeEl = findVisibleMatch(menu, selectors)
    const slider = channel.slider
    if (!activeEl || !slider) {
      hideSlider(channel)
      return
    }

    const hostRect = host.getBoundingClientRect()
    const activeRect = activeEl.getBoundingClientRect()
    if (activeRect.width < 2 || activeRect.height < 2) {
      hideSlider(channel)
      return
    }

    const left = Math.round((activeRect.left - hostRect.left + host.scrollLeft) * 10) / 10
    const top = Math.round((activeRect.top - hostRect.top + host.scrollTop) * 10) / 10
    const width = Math.round(activeRect.width * 10) / 10
    const height = Math.round(activeRect.height * 10) / 10

    if (snapWithoutAnimation) {
      slider.classList.remove('is-animated')
      channel.animated = false
    }

    slider.style.width = `${width}px`
    slider.style.height = `${height}px`
    slider.style.transform = `translate3d(${left}px, ${top}px, 0)`
    slider.style.opacity = '1'
    if (!menu.classList.contains('has-shell-menu-slider')) {
      menu.classList.add('has-shell-menu-slider')
    }

    if (!channel.animated) {
      if (channel.rafId) window.cancelAnimationFrame(channel.rafId)
      channel.rafId = window.requestAnimationFrame(() => {
        channel.rafId = 0
        if (channel.slider && channel.menu?.classList.contains('has-shell-menu-slider')) {
          channel.slider.classList.add('is-animated')
          channel.animated = true
        }
      })
    }
  }

  const syncAll = (snapWithoutAnimation = false) => {
    const root = rootRef.value
    if (!root || typeof window === 'undefined') {
      detachChannel(topChannel)
      detachChannel(siderChannel)
      return
    }

    const topHost = root.querySelector<HTMLElement>('.ant-pro-top-nav-header-menu')
    const topMenu = topHost?.querySelector<HTMLElement>('.ant-menu-horizontal') ?? null
    syncChannel(
      topChannel,
      topHost,
      topMenu,
      [':scope > .ant-menu-item-selected', ':scope > .ant-menu-submenu-selected'],
      snapWithoutAnimation,
    )

    const siderHost = root.querySelector<HTMLElement>('.ant-pro-sider-body')
    const siderMenu = siderHost?.querySelector<HTMLElement>('.ant-menu-inline') ?? null
    const siderSelectors = options.collapsed.value
      ? [
          '.ant-menu-item-selected',
          ':scope > .ant-menu-submenu-selected > .ant-menu-submenu-title',
        ]
      : ['.ant-menu-item-selected']
    syncChannel(siderChannel, siderHost, siderMenu, siderSelectors, snapWithoutAnimation)
  }

  const scheduleSync = (snapWithoutAnimation = false) => {
    void nextTick(() => {
      syncAll(snapWithoutAnimation)
      if (settleTimer) window.clearTimeout(settleTimer)
      // Ant Design 菜单展开/收起及折叠宽变约 200ms，结束后补测一次确保精确对齐。
      settleTimer = window.setTimeout(() => {
        settleTimer = 0
        syncAll(false)
      }, 240)
    })
  }

  watch(options.deps, () => scheduleSync(false), { flush: 'post' })
  watch(options.collapsed, () => scheduleSync(true), { flush: 'post' })
  if (options.snapDeps) {
    watch(options.snapDeps, () => scheduleSync(true), { flush: 'post' })
  }

  onMounted(() => {
    scheduleSync(true)
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => syncAll(true))
    }
  })

  onBeforeUnmount(() => {
    if (settleTimer) window.clearTimeout(settleTimer)
    if (observerRafId) {
      window.cancelAnimationFrame(observerRafId)
      observerRafId = 0
    }
    detachChannel(topChannel)
    detachChannel(siderChannel)
  })
}
