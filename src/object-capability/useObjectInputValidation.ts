import { computed, onBeforeUnmount, ref } from 'vue'

/** Transient editor errors never become part of the host's draft or persisted value. */
export function useObjectInputValidation(emit: (error: string | undefined) => void) {
  const errors = ref<Record<string, string>>({})
  const error = computed(() => Object.values(errors.value)[0])
  function validation(key: string, message?: string) {
    const next = { ...errors.value }
    if (message) next[key] = message
    else delete next[key]
    errors.value = next
    emit(error.value)
  }
  onBeforeUnmount(() => emit(undefined))
  return { error, validation }
}
