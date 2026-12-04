import { computed, shallowReactive, watch, type Ref } from 'vue'
import { selectionKey } from './dashboard'
import type { ObjectMemberSelection, ObjectReference } from './types'

/** Reading groups own visibility; the host retains only demands from its current layout and object. */
export function useObjectReadDemand(available: Readonly<Ref<ObjectMemberSelection[]>>, object: Readonly<Ref<ObjectReference | undefined>>) {
  const groups = shallowReactive(new Map<string, ObjectMemberSelection[]>())
  watch(() => [object.value?.type, object.value?.id], () => groups.clear())
  const selections = computed(() => {
    const keys = new Set(available.value.map(selectionKey))
    return [...new Map([...groups.values()].flat().filter(item => keys.has(selectionKey(item))).map(item => [selectionKey(item), item])).values()]
  })
  function show(key: string, items: ObjectMemberSelection[]) {
    if (items.length) groups.set(key, items)
    else groups.delete(key)
  }
  return { selections, show }
}
