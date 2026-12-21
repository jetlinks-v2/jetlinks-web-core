<template>
  <a-modal open :title="$t('BatchImport.index.250528-1')" :width="width" :mask-closable="false" @cancel="emits('close')">
    <slot name="alert">
      <div class="alert" v-if="message">
        <div>
          <AIcon type="InfoCircleFilled" style="color: var(--accent); margin-right: 0.625rem;"/>
        </div>
        <span v-html="message"></span>
      </div>
    </slot>
    <slot name="content"></slot>
    <p>{{ $t('BatchImport.index.250528-2') }}</p>
    <a-upload-dragger
        v-model:fileList="value"
        name="file"
        :action="FileStaticPath()"
        :headers="getUploadHeaders()"
        :maxCount="1"
        :showUploadList="false"
        @change="uploadChange"
        :accept="'.xlsx,.csv'"
        :before-upload="beforeUpload"
        :disabled="result.loading"
    >
      <div class="draggable-box">
        <AIcon class="icon" type="PlusCircleFilled"/>
        <span style="margin: 1rem 0 0.5rem 0">{{ $t('BatchImport.index.250528-3') }}</span>
        <span>{{ $t('BatchImport.index.250528-4') }}</span>
      </div>
    </a-upload-dragger>
    <a-alert v-if="result.failed" class="result" type="error" show-icon :message="result.failureMessage" />
    <div class="result" v-else-if="started">
      <div v-if="result.loading">
        <a-spin size="small" style="margin-right: 0.625rem"/>
        {{ $t('BatchImport.index.250528-5') }}
      </div>
      <div v-else>
        <AIcon style="color: var(--ok); margin-right: 0.625rem;font-size: var(--fs-16);" type="CheckCircleOutlined"/>
        {{ $t('BatchImport.index.250528-6') }}
      </div>
      <div>{{ $t('BatchImport.index.250528-7') }}{{ result.success }}</div>
      <div>
        {{ $t('BatchImport.index.250528-8') }}<span style="color: var(--err)">{{ result.error }}</span>
        <a
            v-if="result.errMessage && result.error > 0"
            style="margin-left: 1.25rem"
            @click="downError"
        >
          {{ $t('BatchImport.index.250528-9') }}
        </a>
      </div>
    </div>
    <div class="file-download" v-if="downloadUrlBuilder">
      <p>{{ $t('BatchImport.index.250528-10') }}</p>
      <a-space>
        <a-button :loading="templateLoading" ghost type="primary" @click="downTemplate('xlsx')">
          {{ $t('BatchImport.index.250528-11') }}
        </a-button>
        <a-button :loading="templateLoading" ghost type="primary" @click="downTemplate('csv')">
          {{ $t('BatchImport.index.250528-12') }}
        </a-button>
      </a-space>
    </div>

    <template #footer>
      <a-button :loading="result.loading" @click="emits('close')">{{ $t('Detail.index.551010-9') }}</a-button>
    </template>
  </a-modal>
</template>

<script setup lang="ts">
import { useBatchImport, type BatchImportProps } from './useBatchImport'

defineOptions({ name: 'BatchImport' })
const props = withDefaults(defineProps<BatchImportProps>(), { message: '', templateName: '', width: 600 })
const emits = defineEmits<{ close: []; save: [] }>()
const { value, result, started, templateLoading, uploadChange, beforeUpload, downTemplate,
  downError, getUploadHeaders, FileStaticPath } = useBatchImport(props, () => emits('save'))
</script>

<style scoped>
.alert {
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--line);
  border-radius: var(--r-1);
  margin-bottom: var(--space-4);
  background-color: var(--canvas);
  display: flex;
  align-items: center;
}
.draggable-box {
  margin: 2.875rem 0;
  display: flex;
  flex-direction: column;
  color: var(--ink-3);
  align-items: center;
}
.draggable-box .icon {
  font-size: var(--fs-30);
  color: var(--jet-theme-primary, var(--accent));
}
.result,
.file-download {
  margin-top: var(--space-4);
}</style>
