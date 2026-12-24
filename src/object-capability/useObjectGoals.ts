import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { useDataCapabilityRequest } from '../data-capability/request'
import type { ObjectGoalNavigation } from '../types/object-presentation'
import { objectCapabilitiesApi } from './api'
import { goalSummaries, goalUsage, type GoalSummary } from './objectGoals'
import { useAssociationPage } from './useAssociationPage'
import { useObjectPresentationRegistry } from './useObjectPresentationRegistry'
import type { ObjectAssociationEndpoint, ObjectReference } from './types'

export function useGoalSources() {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const sources = shallowRef<ObjectAssociationEndpoint[]>([])
  const busy = ref(false), failed = ref(false)
  let controller: AbortController | undefined
  async function discover() {
    controller?.abort()
    const request = new AbortController()
    controller = request
    busy.value = true
    failed.value = false
    sources.value = []
    try {
      const endpoints = await api.associationEndpoints(request.signal)
      if (!request.signal.aborted) sources.value = endpoints.filter(endpoint => endpoint.usageId === goalUsage)
    } catch {
      if (!request.signal.aborted) failed.value = true
    } finally {
      if (!request.signal.aborted) busy.value = false
    }
  }
  onScopeDispose(() => controller?.abort())
  void discover()
  return { sources, busy, failed, discover }
}

export function useObjectGoals(object: Readonly<Ref<ObjectReference>>, source: Readonly<Ref<ObjectAssociationEndpoint>>) {
  const api = objectCapabilitiesApi({ request: useDataCapabilityRequest() })
  const registry = useObjectPresentationRegistry()
  const presentation = computed(() => registry.value.get(source.value.ownerType))
  const navigation = shallowRef<ObjectGoalNavigation>()
  const target = computed(() => ({ type: object.value.type, id: object.value.id }))
  const page = useAssociationPage(api, target, source)
  const { busy, cursor, load, rows, error } = page
  const goals = computed(() => {
    try { return goalSummaries(rows.value, object.value, source.value.ownerType) }
    catch { return undefined }
  })
  const failed = computed(() => !!error.value || !goals.value)
  const opening = ref(false), navigationFailed = ref(false)
  watch([() => object.value.type, () => object.value.id, source], () => {
    navigationFailed.value = false
    void load()
  }, { immediate: true, flush: 'sync' })
  watch([presentation, () => object.value.type, () => object.value.id], async (_, __, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    navigation.value = undefined
    try {
      const actions = await presentation.value?.goals?.(object.value)
      if (current) navigation.value = actions
    } catch {
      if (current) navigationFailed.value = true
    }
  }, { immediate: true })
  const canOpen = computed(() => !!(navigation.value?.open || presentation.value?.open))
  async function navigate(goal?: GoalSummary) {
    if (opening.value || failed.value) return false
    opening.value = true
    navigationFailed.value = false
    try {
      if (goal && navigation.value?.open) await navigation.value.open(goal.owner, goal.key)
      else if (goal && presentation.value?.open) await presentation.value.open({ ...goal.owner })
      else if (!goal && navigation.value?.create) await navigation.value.create()
      else return false
      return true
    } catch {
      navigationFailed.value = true
      return false
    } finally {
      opening.value = false
    }
  }
  return { goals, navigation, failed, busy, cursor, load, navigate, opening, navigationFailed, canOpen }
}
