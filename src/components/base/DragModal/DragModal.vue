<template>
  <div
    ref="dialog"
    :style="styles"
    :class="['jetlinks-drag-modal', hashId]"
  >
    <Transition name="dialog">
      <div
        class="jetlinks-drag-modal-sprite"
        ref="header"
      >
        <div
          :class="['header']"
          v-if="title !== false"
        >
          <span>{{ title }}</span>
          <a-button
            size="small"
            type="text"
            @click.stop="onCancel"
          >
            <AIcon type="CloseOutlined" />
          </a-button>
        </div>
        <div
          :class="['jetlinks-drag-modal-body']"
          :style="bodyStyle"
        >
          <slot></slot>
        </div>
        <div
          :class="['jetlinks-drag-modal-footer']"
          v-if="footer !== false"
        >
          <slot name="footer">
            <a-space>
              <Button @click.stop="onCancel">{{ contextLocale.cancel }}</Button>
              <Button
                type="primary"
                @click.stop="onOk"
              >
                {{ contextLocale.confirm }}
              </Button>
            </a-space>
          </slot>
        </div>
      </div>
    </Transition>

    <div
      :class="['jetlinks-drag-modal-range', 'drag-bottom-right']"
      @mousedown.stop="rangeMove"
    ></div>
  </div>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'
import { Button } from 'ant-design-vue'
import { useLocaleReceiver } from '../LocaleReciver/index'
import genDragModalStyle from './style'
import { useDragModal } from './useDragModal'

defineOptions({
  name: 'JDragModal'
})

const props = defineProps({
  title: {
    type: [String, Boolean],
    default: ''
  },
  width: {
    type: Number,
    default: 400
  },
  height: {
    type: Number,
    default: 100
  },
  dragRang: {
    type: [Array, Number] as PropType<[number, number] | number>,
    default: () => [400, 200]
  },
  bodyStyle: {
    type: Object,
    default: () => ({})
  },
  footer: {
    type: Boolean,
    default: true
  }
})
const emits = defineEmits(['cancel', 'heightChange', 'ok', 'visibleChange'])
const [contextLocale] = useLocaleReceiver('DragModal')
const [, hashId] = genDragModalStyle(computed(() => 'jetlinks-drag-modal'))
const { dialog, header, styles, rangeMove } = useDragModal(props, (height) => emits('heightChange', height))

const onCancel = () => {
  emits('cancel')
  emits('visibleChange', false)
}

const onOk = () => {
  emits('ok')
  emits('visibleChange', true)
}
</script>
