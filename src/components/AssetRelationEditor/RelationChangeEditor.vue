<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { ObjectRelationContext, ObjectRelationChange, RelationOperation } from '../../types/object-relation'
import type { SelectionAction, SubmitSelection } from './selection'
import RelationObjectCandidates from './RelationObjectCandidates.vue'

const props = defineProps<{ context: ObjectRelationContext; actions: SelectionAction[]; submit: SubmitSelection }>()
const emit = defineEmits<{ changed: [change?: ObjectRelationChange]; busy: [value: boolean]; close: [] }>()
const operation = ref<RelationOperation>()
const current = computed(() => props.actions.find(item => item.operation === operation.value))
const remove = computed(() => operation.value === 'unbind')
const selection = ref<string[]>([])
const busy = ref(false)
const failed = ref(false)
watch(() => props.context, () => {
  operation.value = props.actions[0]?.operation
  selection.value = []
  failed.value = false
}, { immediate: true })

async function apply() {
  if (busy.value || !selection.value.length || !current.value) return
  busy.value = true
  failed.value = false
  emit('busy', true)
  const ids = [...selection.value]
  const action = current.value.operation
  try {
    await props.submit(props.context, ids, action)
    emit('changed', action === 'unbind' ? undefined : { added: ids })
  } catch {
    failed.value = true
  } finally {
    busy.value = false
    emit('busy', false)
  }
}
</script>

<template>
  <a-space direction="vertical" style="width: 100%">
    <a-radio-group v-model:value="operation" :disabled="busy" @change="selection = []; failed = false">
      <a-radio-button v-for="item in actions" :key="item.operation" :value="item.operation">
        {{ $t(item.label) }}
      </a-radio-button>
    </a-radio-group>
    <a-alert v-if="current?.hint" type="info" :message="$t(current.hint, { name: context.subject.name })" />
    <a-spin :spinning="busy">
      <RelationObjectCandidates :key="String(remove)" v-model:value="selection" :context="context" :options="[]"
                                :selected-only="remove" style="height: 330px" />
    </a-spin>
    <a-alert v-if="failed" type="error" :message="$t('ObjectNavigator.changeFailed')" />
    <a-space>
      <a-button :disabled="busy" @click="emit('close')">{{ $t('I18n.cancel') }}</a-button>
      <j-permission-button v-if="current" :hasPermission="current.permissions"
                           :disabled="!selection.length" :loading="busy" type="primary" @click="apply">
        {{ $t(current.label) }}
      </j-permission-button>
    </a-space>
  </a-space>
</template>
