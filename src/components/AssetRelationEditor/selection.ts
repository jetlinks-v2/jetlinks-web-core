import { defineAsyncComponent, h } from 'vue'
import { useAuthStore } from '../../store'
import { changeRelatedSelection } from '../../api/relation-objects'
import type { ObjectRelationContext, ObjectRelationMaintenance, ObjectRelationMaintainer, RelationOperation } from '../../types/object-relation'

export type SelectionAction = { operation: RelationOperation; permissions: string[]; label: string; hint?: string }
export type SubmitSelection = (context: ObjectRelationContext, ids: string[], operation: RelationOperation) => Promise<void>

const Editor = defineAsyncComponent(() => import('./RelationChangeEditor.vue'))

/** 入口和编辑器共用同一组授权动作。业务来源负责声明可用操作，换绑必须由来源提供旧集合。 */
export function selectionMaintainer(
  permissions: { bind: string[]; unbind: string[] },
  options?: {
    submit: SubmitSelection
    legacy?: boolean
    transfer?: (declaration: ObjectRelationMaintenance) => { label: string; hint: string } | undefined
  },
): ObjectRelationMaintainer {
  function allowed(declaration: ObjectRelationMaintenance, reverse = false) {
    const auth = useAuthStore()
    const legacy = options?.legacy && !declaration.forward && !declaration.reverse && !reverse
    const declared = declaration[reverse ? 'reverse' : 'forward']
    const actions: SelectionAction[] = []
    if (legacy || declared?.includes('bind')) {
      actions.push({ operation: 'bind', permissions: permissions.bind, label: 'ObjectNavigator.bind' })
      const transfer = !reverse && options?.transfer?.(declaration)
      if (transfer) actions.push({ operation: 'transfer', permissions: permissions.bind, ...transfer })
    }
    if (legacy || declared?.includes('unbind')) {
      actions.push({ operation: 'unbind', permissions: permissions.unbind, label: 'ObjectNavigator.unbind' })
    }
    return actions.filter(item => auth.hasPermission(item.permissions))
  }
  return {
    directions: ['forward', 'reverse'],
    available: (declaration, reverse) => allowed(declaration, reverse).length > 0,
    component: (props: { context: ObjectRelationContext }) =>
      h(Editor, {
        ...props, actions: allowed(props.context.maintenance, props.context.reverse),
        submit: options?.submit || changeRelatedSelection,
      }),
  }
}
