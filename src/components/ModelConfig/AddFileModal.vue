<template>
  <component
    :is="inline ? 'div' : Modal"
    v-bind="inline ? {} : {
      open, title: locale.addFile, width: 720, okText: locale.confirm, cancelText: locale.cancel,
      confirmLoading: confirming, cancelButtonProps: { disabled: confirming },
      maskClosable: !confirming, keyboard: !confirming,
    }"
    :class="{
      'add-file-modal--fixed-actions': inline && $slots['empty-content'],
      'add-file-modal--empty-editor': inline && form.createType === 'empty' && $slots['empty-content'],
    }"
    @ok="confirm"
    @cancel="cancel"
  >
    <a-form class="add-file-modal__form" layout="vertical" :disabled="confirming">
      <a-row :gutter="16">
        <a-col :span="isModelFilePath ? 8 : 10">
          <a-form-item :label="locale.filePath">
            <a-input
              v-if="fixedPathPrefix"
              v-model:value="pathAppend"
              :addon-before="`${fixedPathPrefix}/`"
              :placeholder="locale.appendPath"
            />
            <a-input
              v-else
              v-model:value="form.path"
              :placeholder="locale.rootDirectory"
              :disabled="pathReadonly"
            />
          </a-form-item>
        </a-col>
        <a-col v-if="isModelFilePath" :span="8">
          <a-form-item :label="locale.modelPurpose" required>
            <a-select
              v-model:value="modelPurpose"
              :options="modelPurposeOptions"
              style="width: 100%"
            />
          </a-form-item>
        </a-col>
        <a-col :span="isModelFilePath ? 8 : 14">
          <a-form-item required>
            <template #label>
              <span>{{ locale.fileOwner }}</span>
              <span class="add-file-modal__label-desc">{{ ownerDescription }}</span>
            </template>
            <a-auto-complete
              :key="`owner-${autocompleteResetKey}`"
              v-model:value="selectedOwnerInput"
              :options="ownerOptions"
              :placeholder="locale.selectFileOwner"
              :filter-option="filterFileOwnerOption"
              @select="keepSourceOwner = false"
              :disabled="confirming || form.createType === 'custom'"
              allow-clear
            />
          </a-form-item>
        </a-col>
      </a-row>
      <a-form-item v-if="!inline || !isModelFilePath" :class="{ 'add-file-modal__create-actions': $slots['create-actions'] }" required>
        <template #label>
          <span>{{ locale.createType }}</span>
          <span class="add-file-modal__label-desc">{{ createTypeDescription }}</span>
        </template>
        <a-radio-group :value="form.createType" @update:value="changeCreateType">
          <a-radio-button value="upload">{{ locale.uploadCreate }}</a-radio-button>
          <a-radio-button v-if="showBatchUpload" value="batch">
            {{ locale.batchUploadCreate }}
          </a-radio-button>
          <a-radio-button v-if="!isModelFilePath" value="extract">
            {{ locale.extractCreate }}
          </a-radio-button>
          <a-radio-button v-if="!isModelFilePath" value="empty">
            {{ locale.emptyCreate }}
          </a-radio-button>
          <a-radio-button v-if="showCustomCreate || customCreateAction" value="custom" :disabled="!!customCreateAction && confirming">
            <slot name="custom-create-option" />
          </a-radio-button>
        </a-radio-group>
        <slot name="create-actions" :disabled="confirming" />
      </a-form-item>
      <BatchFileUploadContent
        v-if="form.createType === 'batch'"
        ref="batchUploadRef"
        :path="form.path"
        :existing-files="existingFiles"
        :locale="locale"
        :disabled="confirming"
      />
      <template v-else>
        <slot
          v-if="form.createType === 'custom'"
          name="custom-create-content"
          :set-file-name="setFileName"
          :set-file-owner="setFileOwner"
        />
        <a-form-item v-if="form.createType === 'upload' || form.createType === 'extract'" :label="$slots['upload-actions'] ? locale.createType : locale.selectFile"
          :class="{ 'add-file-modal__upload-actions': $slots['upload-actions'] }" required>
          <a-upload
            v-model:file-list="uploadFiles"
            :open-file-dialog-on-click="!modelSource"
            :max-count="1"
            :before-upload="beforeUpload"
            @remove="removeFile"
          >
            <a-button :disabled="!!modelSource">
              <AIcon type="UploadOutlined" />
              {{ inline && isModelFilePath && $slots['upload-actions'] ? locale.uploadCreate : locale.selectFile }}
            </a-button>
          </a-upload>
          <slot name="upload-actions" :hasLocalFile="!!form.file" />
        </a-form-item>
        <a-form-item :label="locale.fileName" required>
          <a-input
            v-model:value="form.name"
            :placeholder="locale.pleaseEnterFileName"
            :addon-after="modelFileNameSuffix || undefined"
          />
        </a-form-item>
        <div v-if="form.createType === 'empty' && $slots['empty-content']" class="add-file-modal__empty-editor">
          <slot name="empty-content" :file-name="form.name" :disabled="confirming" />
        </div>
        <a-row v-if="isModelFilePath" :gutter="16">
          <a-col :span="8">
            <a-form-item :label="locale.businessType" required>
              <a-auto-complete
                :key="`business-${autocompleteResetKey}`"
                v-model:value="businessTypeInput"
                :options="businessTypeOptions"
                :filter-option="(_: string, option?: ModelFileOption) => filterModelFileOption(modelFileSearch.businessType, option)"
                @search="modelFileSearch.businessType = $event"
                @blur="modelFileSearch.businessType = ''"
                @dropdown-visible-change="!$event && (modelFileSearch.businessType = '')"
                :placeholder="locale.businessTypePlaceholder"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item :label="locale.modelBusiness" required>
              <a-auto-complete
                :key="`algorithm-${autocompleteResetKey}`"
                v-model:value="algorithmModelInput"
                :options="algorithmModelOptions"
                :filter-option="(_: string, option?: ModelFileOption) => filterModelFileOption(modelFileSearch.algorithmModel, option)"
                @search="modelFileSearch.algorithmModel = $event"
                @blur="modelFileSearch.algorithmModel = ''"
                @dropdown-visible-change="!$event && (modelFileSearch.algorithmModel = '')"
                :placeholder="locale.modelBusinessPlaceholder"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item :label="locale.modelFileFormat" required>
              <a-auto-complete
                :key="`format-${autocompleteResetKey}`"
                v-model:value="modelFileFormatInput"
                :options="modelFileFormatOptions"
                :filter-option="(_: string, option?: ModelFileOption) => filterModelFileOption(modelFileSearch.modelFileFormat, option)"
                @search="modelFileSearch.modelFileFormat = $event"
                @blur="modelFileSearch.modelFileFormat = ''"
                @dropdown-visible-change="!$event && (modelFileSearch.modelFileFormat = '')"
                :placeholder="locale.modelFileFormatPlaceholder"
              />
            </a-form-item>
          </a-col>
        </a-row>
      </template>
    </a-form>
    <a-space v-if="inline" class="add-file-modal__footer">
      <a-button v-if="!hideInlineCancel && (!isModelFilePath || showInlineModelCancel)" :disabled="confirming" @click="cancel">{{ locale.cancel }}</a-button>
      <a-button type="primary" :disabled="!canSubmitInline" :loading="confirming" @click="confirm">
        {{ locale.addFile }}
      </a-button>
    </a-space>
  </component>
</template>

<script setup lang="ts">
import { Modal } from 'ant-design-vue'
import BatchFileUploadContent from './BatchFileUploadContent.vue'
import { useModelFileDraft, type ModelFileOption, modelFileDraftProps, type ModelFileDraftEvents } from './useModelFileDraft'

const props = defineProps(modelFileDraftProps)
const emit = defineEmits<ModelFileDraftEvents>()
const {
  form, uploadFiles, keepSourceOwner, modelPurpose, businessTypeInput, algorithmModelInput,
  modelFileFormatInput, modelFileSearch, confirming, autocompleteResetKey, pathAppend, batchUploadRef,
  filterModelFileOption, filterFileOwnerOption, businessTypeOptions, algorithmModelOptions,
  modelFileFormatOptions, modelPurposeOptions, changeCreateType, setFileName, setFileOwner, beforeUpload,
  removeFile, isModelFilePath, pathReadonly, fixedPathPrefix, ownerOptions, selectedOwnerInput,
  modelFileNameSuffix, ownerDescription, createTypeDescription, cancel, canSubmitInline, confirm
} = useModelFileDraft(props, emit)
</script>

<style scoped lang="less">
.add-file-modal--fixed-actions {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  .add-file-modal__form { flex: 1; min-height: 0; overflow: hidden auto; padding-inline: var(--space-2); }
  .add-file-modal__footer { flex: none; padding: var(--space-3) var(--space-2) 0; }
}
.add-file-modal--empty-editor {
  .add-file-modal__form { display: flex; flex-direction: column; }
  .add-file-modal__form > :not(.add-file-modal__empty-editor) { flex: none; }
  .add-file-modal__empty-editor { flex: 1; min-height: 4rem; }
}
.add-file-modal__create-actions :deep(.ant-form-item-control-input-content) {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.add-file-modal__upload-actions {
  margin-block-end: var(--space-3);

  :deep(.ant-form-item-control-input-content) {
    display: flex;
    align-items: flex-start;
    flex-wrap: wrap;
    column-gap: var(--space-2);
  }

  :deep(.ant-upload-wrapper) { display: contents; }
  :deep(.ant-upload-list) { flex-basis: 100%; min-width: 0; order: 1; }
  :deep(.ant-upload-list:empty) { display: none; }
}
.add-file-modal__label-desc {
  margin-left: 8px;
  color: var(--ink-4);
  font-size: var(--fs-12);
  font-weight: 400;
}
</style>
