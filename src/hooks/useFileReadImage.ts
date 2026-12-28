import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { getFileReadFallbackUrl, getFileReadUrl, type FileReadSource } from '@jetlinks-web-core/services/file-address'

export type FileReadImageState = 'primary' | 'fallback' | 'failed'
export function useFileReadImage(rawUrl: MaybeRefOrGetter<string | null | undefined>, source: MaybeRefOrGetter<FileReadSource | undefined> = 'platform') {
  const normalizedRaw = computed(() => typeof toValue(rawUrl) === 'string' ? toValue(rawUrl)!.trim() : '')
  const normalizedSource = computed<FileReadSource>(() => toValue(source) ?? 'platform')
  const phase = ref<FileReadImageState>('primary')
  watch([normalizedRaw, normalizedSource], () => { phase.value = 'primary' }, { flush: 'sync' })
  const primarySrc = computed(() => getFileReadUrl(normalizedRaw.value, normalizedSource.value))
  const fallbackSrc = computed(() => typeof getFileReadFallbackUrl === 'function' ? getFileReadFallbackUrl(normalizedRaw.value, normalizedSource.value) : '')
  const src = computed(() => (!normalizedRaw.value || phase.value === 'failed') ? '' : (phase.value === 'fallback' ? fallbackSrc.value : primarySrc.value))
  const isExternal = computed(() => normalizedSource.value === 'external' || phase.value === 'fallback')
  const referrerpolicy = computed<'no-referrer' | undefined>(() => isExternal.value ? 'no-referrer' : undefined)
  const failed = computed(() => phase.value === 'failed')
  function handleError(): boolean {
    if (phase.value === 'primary' && fallbackSrc.value) { phase.value = 'fallback'; return false }
    phase.value = 'failed'; return true
  }
  return { phase, src, isExternal, referrerpolicy, failed, handleError }
}
