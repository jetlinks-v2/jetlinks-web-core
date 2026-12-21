import {
  computed, getCurrentInstance, hasInjectionContext, inject, onActivated, onDeactivated,
  onScopeDispose, provide, ref, shallowRef, toValue, watch,
  type ComputedRef, type InjectionKey, type MaybeRefOrGetter,
} from 'vue'

export interface ShellBackRegistration {
  label?: MaybeRefOrGetter<string | undefined>
  onBack?: () => void
}

export interface ShellBackContext {
  readonly active: ComputedRef<boolean>
  readonly label: ComputedRef<string | undefined>
  register: (entry: ShellBackRegistration) => () => void
  triggerBack: (fallback: () => void) => void
}

interface InternalShellBackEntry extends ShellBackRegistration {
  id: symbol
}

// 独立打包的模块与壳层共享注入键，注册栈仍由各自的布局实例持有。
const shellBackKey: InjectionKey<ShellBackContext> = Symbol.for('jetlinks-web-core.shellBack')

export function provideShellBack(active: ComputedRef<boolean>): ShellBackContext {
  const entries = shallowRef<InternalShellBackEntry[]>([])
  const top = computed(() => entries.value.at(-1))
  const context: ShellBackContext = {
    active,
    label: computed(() => toValue(top.value?.label)?.trim() || undefined),
    register(entry) {
      // 路由过渡期间新旧页面可能同时存在，卸载时只能移除自己的注册项。
      const id = Symbol()
      entries.value = [...entries.value, { ...entry, id }]
      return () => {
        entries.value = entries.value.filter(item => item.id !== id)
      }
    },
    triggerBack(fallback) {
      const back = top.value?.onBack ?? fallback
      back()
    },
  }
  if (getCurrentInstance()) provide(shellBackKey, context)
  return context
}

export function useShellBack(): ShellBackContext | undefined {
  return hasInjectionContext() ? inject(shellBackKey, undefined) : undefined
}

export function useShellBackDelegation(options: {
  enabled?: MaybeRefOrGetter<boolean>
  label?: MaybeRefOrGetter<string | undefined>
  onBack: () => void
}): ComputedRef<boolean> {
  const shellBack = useShellBack()
  if (!shellBack) return computed(() => false)

  const deactivated = ref(false)
  if (getCurrentInstance()) {
    onActivated(() => { deactivated.value = false })
    onDeactivated(() => { deactivated.value = true })
  }

  const enabled = computed(() => Boolean(toValue(options.enabled ?? true)))
  let unregister: (() => void) | undefined
  watch(
    () => enabled.value && !deactivated.value,
    register => {
      unregister?.()
      unregister = register ? shellBack.register({ label: options.label, onBack: options.onBack }) : undefined
    },
    { immediate: true },
  )
  onScopeDispose(() => unregister?.())

  return computed(() => shellBack.active.value && enabled.value)
}
