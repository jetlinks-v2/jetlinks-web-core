import { defineComponent } from "vue";
import type { CSSProperties, PropType } from "vue";
import { Modal } from 'ant-design-vue'
import { VueCropper } from 'vue-cropper';
import { useCropUpload } from '../useCropUpload'
import 'vue-cropper/dist/index.css'

const CropperModalProps = {
  title: {
    type: String
  },
  img: {
    type: String
  },
  width: {
    type: Number,
    default: 400
  },
  bodyStyle: {
    type: Object as PropType<CSSProperties>,
    default: () => ({})
  },
  fixedBox: {
    type: Boolean,
    default: false
  },
  autoCrop: {
    type: Boolean,
    default: true
  },
  autoCropWidth: {
    type: Number,
    default: 200
  },
  autoCropHeight: {
    type: Number,
    default: 200
  },
  outputSize: {
    type: Number,
    default: 1
  },
  outputType: {
    type: String,
    default: 'jpg'
  },
  openServer: {
    type: Boolean,
    default: true
  },
  /** 高于可视化编辑器画布/弹窗，避免裁剪弹窗被挡住 */
  zIndex: {
    type: Number,
    default: 200000
  },
  /** 禁止滚轮缩放图片，以拖动裁剪框 / 拖动图片为主 */
  canScale: {
    type: Boolean,
    default: true
  },
  canMove: {
    type: Boolean,
    default: true
  },
  canMoveBox: {
    type: Boolean,
    default: false
  },
  fixed: {
    type: Boolean,
    default: true
  },
  fixedNumber: {
    type: Array as PropType<number[]>,
    default: () => [0.5, 0.5] as [number, number]
  },
  centerBox: {
    type: Boolean,
    default: false
  }
}

const CropperModal = defineComponent({
  name: 'CropperModal',
  props: CropperModalProps,
  emits: ['cancel', 'ok', 'change', 'processing-change'],
  setup( props, { emit }) {

    const { loading, cropper: cropperRef, cancel: onCancel, ok: onOk } = useCropUpload(() => props.openServer, {
      complete(result) {
        if (typeof result !== 'string') emit('change', result)
        emit('ok', result)
      },
      processing: active => emit('processing-change', active),
      cancel: () => emit('cancel')
    })

    const stopPointerStartEvent = (e: MouseEvent) => {
      e.stopPropagation()
    }

    // vue-cropper clears drag state from window mouseup; do not stop release events here.
    const renderModalContent = ({ originVNode }: { originVNode: any }) => (
      <div
        onMousedown={stopPointerStartEvent}
        onClick={stopPointerStartEvent}
      >
        {originVNode}
      </div>
    )

    return () => {
      const { title, width, bodyStyle, zIndex, ...cropper } = props
      return (
        <Modal
          open
          maskClosable={false}
          title={title}
          width={width}
          zIndex={zIndex}
          maskStyle={{ zIndex }}
          wrapClassName="image-cropper-modal-wrap"
          getContainer={() => document.body}
          modalRender={renderModalContent}
          confirmLoading={loading.value}
          onCancel={onCancel}
          onOk={onOk}
        >
          <div
            style={{
              height: '300px',
              width: '100%',
              ...(bodyStyle || {})
            }}
            onMousedown={stopPointerStartEvent}
            onClick={stopPointerStartEvent}
          >
            <VueCropper ref={cropperRef} {...cropper}/>
          </div>
        </Modal>
      )
    }
  }
})

export default CropperModal
