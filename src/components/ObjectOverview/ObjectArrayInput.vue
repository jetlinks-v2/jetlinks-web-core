<template>
  <div
    ref="container"
    class="object-array-input"
    :class="{ 'is-compact': compact }"
  >
    <Table
      v-if="properties.length && !compact"
      :columns="columns"
      :data-source="records"
      :pagination="false"
      :scroll="{ x: 'max-content' }"
      size="small"
      row-key="key"
    >
      <template #bodyCell="{ column, record }">
        <ObjectDataView
          v-if="properties[Number(column.key)]"
          :value="record.value?.[properties[Number(column.key)].id]"
          :metadata="properties[Number(column.key)].valueType"
          :context="
            childValueContext(
              childValueContext(context, record.key),
              properties[Number(column.key)].id,
              properties[Number(column.key)]
            )
          "
          compact
        />
        <div
          v-else
          class="object-array-input__actions"
        >
          <Button
            type="text"
            :disabled="editing !== undefined"
            :aria-label="t('editRow', { index: record.key + 1 })"
            @click="edit(record.key)"
          >
            {{ t('edit') }}
          </Button>
          <Button
            type="text"
            danger
            :disabled="editing !== undefined"
            :aria-label="t('removeRow', { index: record.key + 1 })"
            @click="remove(record.key)"
          >
            {{ t('removeItem') }}
          </Button>
        </div>
      </template>
    </Table>
    <div
      v-else
      class="object-array-input__rows"
    >
      <section
        v-for="(value, index) in rows"
        :key="index"
        class="object-array-input__row"
      >
        <header>
          <strong>{{ t('rowNumber', { index: index + 1 }) }}</strong>
          <div class="object-array-input__actions">
            <Button
              type="text"
              :disabled="editing !== undefined"
              @click="edit(index)"
            >
              {{ t('edit') }}
            </Button>
            <Button
              type="text"
              danger
              :disabled="editing !== undefined"
              @click="remove(index)"
            >
              {{ t('removeItem') }}
            </Button>
          </div>
        </header>
        <ObjectDataView
          :value="value"
          :metadata="element"
          :context="childValueContext(context, index)"
          compact
        />
      </section>
    </div>
    <section
      v-if="editing !== undefined"
      class="object-array-input__editor"
    >
      <strong>{{ t('rowNumber', { index: editing + 1 }) }}</strong>
      <ObjectInputValue
        :field="editorField"
        :context="childValueContext(context, editing)"
        :model-value="draft"
        @update:model-value="updateDraft"
        @validation="validation('row', $event)"
      />
      <div class="object-array-input__actions">
        <Button
          type="text"
          @click="cancel"
        >
          {{ t('cancel') }}
        </Button>
        <Button
          type="primary"
          :disabled="!!error"
          @click="confirm"
        >
          {{ t('confirmRow') }}
        </Button>
      </div>
    </section>
    <Button
      v-else
      type="dashed"
      block
      @click="add"
    >
      {{ t('addRow') }}
    </Button>
  </div>
</template>
<script setup lang="ts">
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { Button, Table } from 'ant-design-vue'
import ObjectInputValue from './ObjectInputValue.vue'
import ObjectDataView from './ObjectDataView.vue'
import { objectOverviewMessages } from './messages'
import { childValueContext } from '../../object-capability/valueDisplay'
import { useObjectArrayInput } from '../../object-capability/useObjectArrayInput'
import { useObjectInputValidation } from '../../object-capability/useObjectInputValidation'
import type { ObjectPropertyMetadata, ObjectValueContext } from '../../object-capability/types'
const props = defineProps<{ field: ObjectPropertyMetadata; modelValue?: unknown; context?: ObjectValueContext }>()
const emit = defineEmits<{ 'update:modelValue': [value: unknown[]]; validation: [error: string | undefined] }>()
const { error, validation } = useObjectInputValidation(message => emit('validation', message))
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const {
  container,
  compact,
  element,
  rows,
  properties,
  columns,
  records,
  editorField,
  editing,
  draft,
  edit,
  add,
  cancel,
  confirm,
  updateDraft,
  remove
} = useObjectArrayInput(toRef(props, 'field'), toRef(props, 'modelValue'), (value) => emit('update:modelValue', value))
</script>
<style scoped>
.object-array-input {
  display: grid;
  gap: 12px;
  min-width: 0;
}
.object-array-input__rows {
  display: grid;
  gap: 12px;
}
.object-array-input__row {
  border-bottom: 1px solid var(--line);
  padding-bottom: 12px;
}
.object-array-input__row > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.object-array-input__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}
.object-array-input__editor {
  display: grid;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-2);
}
.object-array-input.is-compact .object-array-input__actions :deep(.ant-btn) {
  min-height: 44px;
}
</style>
