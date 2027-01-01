<script setup lang="ts">
import { isConditionFieldNullaryTermType } from './schema'
import ConditionEditorPanel from './ConditionEditorPanel.vue'
import ConditionFieldHelp from './ConditionFieldHelp.vue'
import FieldSelectPanel from './FieldSelectPanel.vue'
import OperatorSelectPanel from './OperatorSelectPanel.vue'
import { isConditionGroup } from './utils'
import type { useConditionFilter } from './useConditionFilter'

const props = defineProps<{ editor: ReturnType<typeof useConditionFilter>; disabled: boolean }>()
// 每个筛选器只创建一个会话，子视图使用同一批 ref，不复制编辑草稿。
const {
  resolvedPlaceholder, logicOptions, logicCompactLabelMap, termsModel, editorMode, editingTermKey,
  fieldKeyword, onFieldCompositionStart, valueKeyword, fieldPanelOpen, operatorPanelTermKey,
  valuePanelTermKey, valuePanelOpenVersion, valueEditorSeedMap, fieldSuggestionsLoading,
  fieldSuggestionsError, fieldSuggestionsHasMore, loadMoreFields, fieldOptions, activeFieldOption,
  getTermKey, getTermColumn, getTermTypeOptions, isPopupValueTerm, getFieldLabel, getGroupLabel,
  isLogicTypeSelected, getTermTypeReadableText, showTermOperator, getTermTypeTooltip,
  getValuePlaceholder, getValueTooltip, setValueDraft, getValuePanelKeyword, getDisplayValueLabel,
  fieldPanelVisible, startFieldEdit, startValueEdit, onSelectField, onChangeLogic, onTermTypeChange,
  onApplyPanelValue, onFieldOptionHover, onTokenKeydown, onFieldInput, onFieldBlur, onFieldKeydown,
  onValueInput, onOperatorChipMouseDown, onValueBlur, onValueKeydown, onFieldPanelOpenChange,
  onOperatorPanelOpenChange, onValuePanelOpenChange, onClearTermValue, onFieldCompositionEnd
} = props.editor
</script>

<template>
  <div
    v-for="(term, index) in termsModel"
    :key="getTermKey(term) || `${term.column}-${index}`"
    class="condition-filter__term"
    :class="{ 'condition-filter__term--or': index && (term.type || 'and') === 'or' }"
    :data-term-key="getTermKey(term)"
  >
    <a-dropdown
      v-if="index"
      trigger="click"
      placement="bottomLeft"
    >
      <button
        class="condition-filter__chip condition-filter__chip--logic"
        type="button"
        :disabled="disabled"
        data-condition-focusable="true"
        @click.stop
        @keydown="(event) => onTokenKeydown(event, getTermKey(term), 'logic')"
      >
        <span class="condition-filter__chip-text">{{ logicCompactLabelMap[term.type === 'or' ? 'or' : 'and'] }}</span>
      </button>
      <template #overlay>
        <div class="condition-filter__dropdown-panel" @mousedown.prevent>
          <button
            v-for="option in logicOptions"
            :key="option.value"
            class="condition-filter__dropdown-option condition-filter__chip condition-filter__chip--logic"
            :class="[
              { 'condition-filter__dropdown-option--active': isLogicTypeSelected(term, option.value) },
              option.value === 'or' ? 'condition-filter__chip--logic-or' : '',
            ]"
            type="button"
            @click.stop="onChangeLogic(index, option.value)"
          >
            <span class="condition-filter__chip-text">{{ option.label }}</span>
          </button>
        </div>
      </template>
    </a-dropdown>

    <div class="condition-filter__term-main">
      <template v-if="isConditionGroup(term)">
        <button
          class="condition-filter__chip condition-filter__chip--group"
          type="button"
          :disabled="disabled"
          data-condition-focusable="true"
          @click.stop
          @keydown="(event) => onTokenKeydown(event, getTermKey(term), 'value')"
        >
          <span class="condition-filter__chip-text">{{ getGroupLabel(term) }}</span>
          <span
            class="condition-filter__chip-close"
            @click.stop="onClearTermValue(getTermKey(term))"
          >
            <AIcon type="CloseOutlined" />
          </span>
        </button>
      </template>

      <template v-else>
      <a-dropdown
        v-if="editorMode === 'field' && editingTermKey === getTermKey(term)"
        :open="fieldPanelVisible"
        trigger="click"
        placement="bottomLeft"
        @openChange="onFieldPanelOpenChange"
      >
        <div class="condition-filter__editor condition-filter__editor--field" @click.stop>
          <input
            :key="`field:${getTermKey(term)}`"
            class="condition-filter__text-input"
            :value="fieldKeyword"
            :placeholder="getFieldLabel(term.column) || resolvedPlaceholder"
            data-condition-focusable="true"
            @blur="onFieldBlur"
            @click="fieldPanelOpen = true"
            @focus="fieldPanelOpen = true"
            @input="onFieldInput"
            @compositionstart="onFieldCompositionStart"
            @compositionend="onFieldCompositionEnd"
            @keydown="onFieldKeydown"
          />
        </div>
        <template #overlay>
          <FieldSelectPanel
            :fields="fieldOptions"
            :active-key="activeFieldOption?.optionKey || activeFieldOption?.dataIndex"
            :loading="fieldSuggestionsLoading"
            :error="fieldSuggestionsError"
            :has-more="fieldSuggestionsHasMore"
            :keyword="fieldKeyword"
            :showSearch="false"
            @hover="onFieldOptionHover"
            @select="onSelectField"
            @load-more="loadMoreFields"
          />
        </template>
      </a-dropdown>

      <ConditionFieldHelp v-else :field="getTermColumn(term)" v-slot="{ onKeydown, setTrigger }">
      <button
        :ref="setTrigger"
        class="condition-filter__chip condition-filter__chip--field"
        type="button"
        :disabled="disabled"
        data-condition-focusable="true"
        data-token-kind="field"
        @click.stop="startFieldEdit(getTermKey(term))"
        @keydown="(event) => { if (!onKeydown(event)) onTokenKeydown(event, getTermKey(term), 'field') }"
      >
        <span class="condition-filter__chip-text">{{ getFieldLabel(term.column) }}</span>
      </button>
      </ConditionFieldHelp>

      <a-dropdown
        v-if="showTermOperator(term)"
        :open="operatorPanelTermKey === getTermKey(term)"
        trigger="click"
        placement="bottomLeft"
        @openChange="(visible) => onOperatorPanelOpenChange(getTermKey(term), visible)"
      >
        <a-tooltip :title="getTermTypeTooltip(term.termType, getTermColumn(term)) || undefined">
          <button
            class="condition-filter__chip condition-filter__chip--operator"
            type="button"
            :disabled="disabled"
            data-condition-focusable="true"
            @mousedown="onOperatorChipMouseDown"
            @click.stop
            @keydown="(event) => onTokenKeydown(event, getTermKey(term), 'operator')"
          >
            <span class="condition-filter__chip-text">{{ getTermTypeReadableText(term.termType, getTermColumn(term)) }}</span>
            <span
              v-if="isConditionFieldNullaryTermType(getTermColumn(term)?.search, term.termType)"
              class="condition-filter__chip-close"
              @click.stop="onClearTermValue(getTermKey(term))"
            >
              <AIcon type="CloseOutlined" />
            </span>
          </button>
        </a-tooltip>
        <template #overlay>
          <OperatorSelectPanel :options="getTermTypeOptions(getTermColumn(term))" :selected="term.termType" :field="getTermColumn(term)"
            @mousedown.prevent @select="value => onTermTypeChange(getTermKey(term), value)" />
        </template>
      </a-dropdown>

      <template v-if="!isConditionFieldNullaryTermType(getTermColumn(term)?.search, term.termType)">
        <div
          v-if="editorMode === 'value' && editingTermKey === getTermKey(term)"
          class="condition-filter__editor condition-filter__editor--value"
          @click.stop
        >
          <input
            :key="`value:${getTermKey(term)}`"
            class="condition-filter__text-input"
            :value="valueKeyword"
            :placeholder="getValuePlaceholder(term)"
            data-condition-focusable="true"
            @blur="onValueBlur"
            @input="onValueInput"
            @keydown="onValueKeydown"
          />
        </div>

        <a-dropdown
          v-else-if="isPopupValueTerm(getTermColumn(term), term.termType)"
          :open="valuePanelTermKey === getTermKey(term)"
          :destroy-popup-on-hide="true"
          trigger="click"
          placement="bottomLeft"
          @openChange="(visible) => onValuePanelOpenChange(getTermKey(term), visible)"
        >
          <a-tooltip :title="getValueTooltip(term) || undefined">
            <button
              class="condition-filter__chip condition-filter__chip--value"
              :class="{ 'condition-filter__chip--placeholder': !getDisplayValueLabel(term) }"
              type="button"
              :disabled="disabled"
              data-condition-focusable="true"
              @click.stop="valuePanelTermKey = getTermKey(term)"
              @keydown="(event) => onTokenKeydown(event, getTermKey(term), 'value')"
            >
              <span class="condition-filter__chip-text">
                {{ getDisplayValueLabel(term) || getValuePlaceholder(term) }}
              </span>
              <span
                v-if="!disabled"
                class="condition-filter__chip-close"
                @click.stop="onClearTermValue(getTermKey(term))"
              >
                <AIcon type="CloseOutlined" />
              </span>
            </button>
          </a-tooltip>
          <template #overlay>
            <ConditionEditorPanel
              :key="`${getTermKey(term)}:${valuePanelOpenVersion}`"
              :column="term.column"
              :term="term"
              :seed-value="valueEditorSeedMap[getTermKey(term)]"
              :keyword="getValuePanelKeyword(getTermKey(term))"
              @draft-change="(value) => setValueDraft(getTermKey(term), value)"
              @apply="(value, options) => onApplyPanelValue(getTermKey(term), value, options)"
            >
              <template v-if="$slots['value-editor']" #value="slotProps">
                <slot
                  name="value-editor"
                  v-bind="{
                    ...slotProps,
                    panelKeyword: getValuePanelKeyword(getTermKey(term)),
                  }"
                />
              </template>
            </ConditionEditorPanel>
          </template>
        </a-dropdown>

        <a-tooltip v-else :title="getValueTooltip(term) || undefined">
          <button
            class="condition-filter__chip condition-filter__chip--value"
            :class="{ 'condition-filter__chip--placeholder': !getDisplayValueLabel(term) }"
            type="button"
            :disabled="disabled"
            data-condition-focusable="true"
            @click.stop="startValueEdit(getTermKey(term))"
            @keydown="(event) => onTokenKeydown(event, getTermKey(term), 'value')"
          >
            <span class="condition-filter__chip-text">
              {{ getDisplayValueLabel(term) || getValuePlaceholder(term) }}
            </span>
            <span
              v-if="!disabled"
              class="condition-filter__chip-close"
              @click.stop="onClearTermValue(getTermKey(term))"
            >
              <AIcon type="CloseOutlined" />
            </span>
          </button>
        </a-tooltip>
      </template>
      </template>
    </div>
  </div>
</template>

<style scoped lang="less" src="./condition-filter.less"></style>
