<template>
  <label class="wb2-ask">
    <span class="wb2-ask__icon" aria-hidden="true">
      <AIcon type="MessageOutlined" />
    </span>
    <input
      ref="inputRef"
      type="text"
      class="wb2-ask__input"
      autocomplete="off"
      :value="modelValue"
      :placeholder="$t('projectWorkbench.ask.placeholder')"
      :aria-label="$t('projectWorkbench.ask.ariaLabel')"
      @input="handleInput"
      @keydown="handleKeydown"
    />
    <span class="wb2-ask__kbd" aria-hidden="true">/</span>
    <button
      type="button"
      class="wb2-ask__send"
      :class="{ 'is-disabled': !canSubmit }"
      :aria-label="$t('projectWorkbench.ask.send')"
      :title="$t('projectWorkbench.ask.send')"
      @click="emit('submit')"
    >
      <AIcon type="ArrowUpOutlined" />
    </button>
  </label>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'

defineOptions({ name: 'WorkbenchAskBar' })

const props = defineProps<{
  modelValue: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  submit: []
  'register-input': [el: HTMLInputElement | null]
}>()

const { t: $t } = useI18n()
const inputRef = ref<HTMLInputElement | null>(null)
const canSubmit = computed(() => props.modelValue.trim().length > 0)

const handleInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  emit('update:modelValue', target.value)
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.isComposing) return
  if (event.key === 'Enter' && canSubmit.value) {
    event.preventDefault()
    emit('submit')
  } else if (event.key === 'Escape') {
    inputRef.value?.blur()
  }
}

onMounted(() => emit('register-input', inputRef.value))
onBeforeUnmount(() => emit('register-input', null))
</script>
