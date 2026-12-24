<template>
  <span @click="showConfirm" :class="className" v-show="show"><slot /></span>
</template>

<script setup lang="ts">
import { useConfirmation, type ConfirmationProps } from './useConfirmation'

const props = withDefaults(defineProps<ConfirmationProps>(), { title: '', show: true })
const showConfirm = useConfirmation(props)
</script>
