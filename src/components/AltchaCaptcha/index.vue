<template>
  <altcha-widget
    v-if="open"
    ref="widgetRef"
    :class="{ 'is-loading': !ready }"
    :inert="!ready"
    :aria-busy="String(!ready)"
    class="altcha-captcha"
    data-testid="altcha-captcha"
  />
</template>

<script setup lang="ts">
import 'altcha/external'
import 'altcha/altcha.css'
import 'altcha/i18n/en'
import 'altcha/i18n/zh-cn'
import { useAltchaChallenge, type AltchaChallengeProps, type AltchaChallengeEvents } from './useAltchaChallenge'

const props = defineProps<AltchaChallengeProps>()
const emit = defineEmits<AltchaChallengeEvents>()
const { widgetRef, ready } = useAltchaChallenge(props, emit)
</script>

<style scoped>
.altcha-captcha {
  --altcha-max-width: 100%;
  display: block;
  margin: 0 auto;
  width: 100%;
}

.altcha-captcha :deep(.altcha-checkbox-wrap label) {
  white-space: nowrap;
}

.altcha-captcha.is-loading {
  pointer-events: none;
  opacity: 0.65;
}

@media (max-width: 30rem) {
  .altcha-captcha :deep(.altcha-checkbox-wrap label) {
    white-space: normal;
  }
}
</style>
