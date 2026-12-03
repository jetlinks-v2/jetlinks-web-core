<script setup lang="ts">
import { toRef, watch } from 'vue'
import { Button, Tour } from 'ant-design-vue'
import { QuestionCircleOutlined } from '@ant-design/icons-vue'
import { useFeatureTour, type FeatureTourStep } from './useFeatureTour'
const props = defineProps<{ scope?: HTMLElement; steps: FeatureTourStep[]; disabled?: boolean }>()
const { label, open, current, steps, popupAlign, start, close } = useFeatureTour(toRef(props, 'scope'), toRef(props, 'steps'))
watch(() => props.disabled, value => { if (value) void close() })
</script>
<template>
  <Button type="text" size="small" :disabled="disabled" :aria-label="label" :title="label" :aria-expanded="open" @click="start"><QuestionCircleOutlined /></Button>
  <Tour v-model:current="current" :open="open" :steps="steps" :popup-align="popupAlign" @close="close" @finish="close" />
</template>
