<template>
  <div
    ref="container"
    class="object-array-input"
    :class="{ 'is-compact': compact }"
  >
    <DefineActions v-slot="{ index }">
      <div class="object-array-input__actions">
        <template v-if="editing === index">
          <Button
            type="link"
            size="small"
            :disabled="!!error"
            @click="confirm"
          >
            {{ t('confirmRow') }}
          </Button>
          <Button
            type="text"
            size="small"
            @click="cancel"
          >
            {{ t('cancel') }}
          </Button>
        </template>
        <template v-else>
          <Button
            type="text"
            size="small"
            :disabled="editing !== undefined"
            :aria-label="t('editRow', { index: index + 1 })"
            @click="edit(index)"
          >
            {{ t('edit') }}
          </Button>
          <Button
            type="text"
            size="small"
            danger
            :disabled="editing !== undefined"
            :aria-label="t('removeRow', { index: index + 1 })"
            @click="remove(index)"
          >
            {{ t('removeItem') }}
          </Button>
        </template>
      </div>
    </DefineActions>
    <DefineEditor>
      <ObjectInputValue
        v-if="editing !== undefined"
        :field="editorField"
        :context="childValueContext(context, editing)"
        :model-value="draft"
        @update:model-value="updateDraft"
        @validation="validation('row', $event)"
      />
    </DefineEditor>
    <Table
      v-if="rows.length && properties.length && !compact"
      :columns="columns"
      :data-source="records"
      :pagination="false"
      table-layout="fixed"
      size="small"
      row-key="key"
    >
      <template #bodyCell="{ column: { key, title }, record, text }">
        <RowActions
          v-if="!properties[Number(key)]"
          :index="record.key"
        />
        <ObjectDataView
          v-else-if="record.key !== editing"
          :value="text"
          :metadata="properties[Number(key)].valueType"
          :context="cellContext(record.key, properties[Number(key)])"
          compact
        />
        <label
          v-else-if="inline"
          class="object-array-input__cell"
        >
          <span class="object-array-input__label">{{ title }}</span>
          <ObjectInputValue
            :field="properties[Number(key)]"
            :context="cellContext(record.key, properties[Number(key)])"
            :model-value="text"
            @update:model-value="updateCell(properties[Number(key)].id, $event)"
            @validation="validation('cell:' + properties[Number(key)].id, $event)"
          />
        </label>
        <RowEditor v-else-if="key === 0" />
      </template>
    </Table>
    <template v-else>
      <section
        v-for="(value, index) in rows"
        :key="index"
        class="object-array-input__row"
      >
        <header>
          <strong>{{ t('rowNumber', { index: index + 1 }) }}</strong>
          <RowActions
            v-if="index !== editing"
            :index="index"
          />
        </header>
        <template v-if="index === editing">
          <RowEditor />
          <RowActions :index="index" />
        </template>
        <ObjectDataView
          v-else
          :value="value"
          :metadata="element"
          :context="childValueContext(context, index)"
          compact
        />
      </section>
    </template>
    <Button
      v-if="editing === undefined"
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
import { createReusableTemplate } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { Button, Table } from 'ant-design-vue'
import ObjectInputValue from './ObjectInputValue.vue'
import ObjectDataView from './ObjectDataView.vue'
import { objectOverviewMessages } from './messages'
import { childValueContext } from '../../object-capability/valueDisplay'
import { useObjectArrayInput } from '../../object-capability/useObjectArrayInput'
import { useObjectInputValidation } from '../../object-capability/useObjectInputValidation'
import type { ObjectPropertyMetadata, ObjectValueContext } from '../../object-capability/types'
const [DefineActions, RowActions] = createReusableTemplate<{ index: number }>({ inheritAttrs: false })
const [DefineEditor, RowEditor] = createReusableTemplate()
const props = defineProps<{ field: ObjectPropertyMetadata; modelValue?: unknown; context?: ObjectValueContext }>()
const cellContext = (index: number, field: ObjectPropertyMetadata) =>
  childValueContext(childValueContext(props.context, index), field.id, field)
const emit = defineEmits<{ 'update:modelValue': [value: unknown[]]; validation: [error: string | undefined] }>()
const { error, validation } = useObjectInputValidation((message) => emit('validation', message))
const { t } = useI18n({ useScope: 'local', messages: objectOverviewMessages })
const {
  container,
  compact,
  inline,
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
  updateCell,
  remove
} = useObjectArrayInput(toRef(props, 'field'), toRef(props, 'modelValue'), (value) => emit('update:modelValue', value))
</script>
<style scoped>
.object-array-input,
.object-array-input__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  min-width: 0;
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
  flex-wrap: wrap;
  gap: 4px;
}
.object-array-input__cell {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
.object-array-input__label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.object-array-input.is-compact .object-array-input__actions :deep(.ant-btn) {
  min-height: 44px;
}
</style>
