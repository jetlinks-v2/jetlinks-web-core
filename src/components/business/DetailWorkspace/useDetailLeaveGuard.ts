import { getCurrentScope, inject, onScopeDispose, provide } from 'vue'
import {
  DETAIL_LEAVE_GUARD_KEY,
  type DetailLeaveGuardContext,
  type DetailLeaveGuardFn,
} from './types'

export function provideDetailLeaveGuard(): DetailLeaveGuardContext {
  const guards = new Set<DetailLeaveGuardFn>()

  const register = (guard: DetailLeaveGuardFn) => {
    guards.add(guard)
    return () => {
      guards.delete(guard)
    }
  }

  const confirmLeave = async () => {
    for (const guard of [...guards]) {
      if (!guards.has(guard)) continue
      const allowed = await guard()
      if (allowed === false) return false
    }
    return true
  }

  const context: DetailLeaveGuardContext = { register, confirmLeave }
  provide(DETAIL_LEAVE_GUARD_KEY, context)
  return context
}

export function useRegisterDetailLeaveGuard(guard: DetailLeaveGuardFn) {
  const context = inject(DETAIL_LEAVE_GUARD_KEY, null)
  if (!context) return () => {}
  const unregister = context.register(guard)
  if (getCurrentScope()) {
    onScopeDispose(unregister)
  }
  return unregister
}
