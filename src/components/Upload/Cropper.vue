<template>
  <a-modal
      :title="title"
      :open="true"
      :mask-closable="false"
      :width="400"
      @cancel="cancel"
      @ok="ok"
      :confirmLoading="loading"
  >
    <div style="height: 18.75rem; width: 100%" @mousedown.stop>
      <vue-cropper
          ref="cropper"
          :img="img"
          :fixed="true"
          :fixed-number="[1, 1]"
          :fixed-box="true"
          :center-box="false"
          :can-scale="true"
          :can-move="true"
          :can-move-box="true"
          :autoCrop="true"
          :auto-crop-width="200"
          :auto-crop-height="200"
          :full="true"
          :max-img-size="2560"
          :info-true="true"
          outputType="png"
      ></vue-cropper>
    </div>
  </a-modal>
</template>

<script setup lang="ts">
import 'vue-cropper/dist/index.css'
import { VueCropper } from 'vue-cropper';
import { useCropUpload } from './useCropUpload'
import i18n from '@jetlinks-web-core/locales';

defineOptions({ name: 'UploadCropper' })

defineProps({
  img: {
    type: String
  },
  title: {
    type: String,
    default: i18n.global.t('Upload.Cropper.282287-0')
  }
})

const emit = defineEmits(['cancel', 'ok'])

const { loading, cropper, cancel, ok } = useCropUpload(() => true, {
  complete: url => emit('ok', url),
  cancel: () => emit('cancel')
})
</script>
