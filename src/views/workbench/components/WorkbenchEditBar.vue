<template>
  <div class="wb-editbar" role="region" :aria-label="$t('projectWorkbench.edit.regionLabel')">
    <b>{{ $t('projectWorkbench.edit.customize') }}</b>
    <input
      :value="draftName"
      class="wb-editbar__name"
      maxlength="16"
      :aria-label="$t('projectWorkbench.edit.viewNameLabel')"
      @input="emit('update:draftName', ($event.target as HTMLInputElement).value)"
    />

    <div class="wb-editbar__actions">
      <button type="button" class="wb-pill" @click="emit('open-gallery')">
        <AIcon type="PlusOutlined" aria-hidden="true" />
        <span>{{ $t('projectWorkbench.edit.addCard') }}</span>
      </button>
      <button v-if="isDefaultView" type="button" class="wb-pill" @click="emit('restore-default')">
        {{ $t('projectWorkbench.edit.restoreDefault') }}
      </button>
      <button v-if="canDeleteView" type="button" class="wb-pill" @click="emit('delete-view')">
        {{ $t('projectWorkbench.edit.deleteView') }}
      </button>
      <button type="button" class="wb-pill" @click="emit('cancel')">
        {{ $t('projectWorkbench.edit.cancel') }}
      </button>
      <button type="button" class="wb-pill is-primary" @click="emit('save')">
        {{ $t('projectWorkbench.edit.done') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AIcon } from '@jetlinks-web/components'

defineOptions({ name: 'WorkbenchEditBar' })

defineProps<{
  draftName: string
  isDefaultView: boolean
  canDeleteView: boolean
}>()

const emit = defineEmits<{
  'update:draftName': [value: string]
  'open-gallery': []
  'restore-default': []
  'delete-view': []
  'cancel': []
  'save': []
}>()

const { t: $t } = useI18n()
</script>
