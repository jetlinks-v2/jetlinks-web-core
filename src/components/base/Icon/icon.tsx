import { defineComponent, h, type PropType } from 'vue'
import { useIconComponent } from './useIconComponent'

export default defineComponent({
  name: 'AIcon',
  inheritAttrs: false,
  props: { type: String, scriptUrl: [String, Array] as PropType<string | string[]> },
  setup(props, { attrs }) {
    const icon = useIconComponent(props)
    return () => (icon.value ? h(icon.value, { ...attrs, type: props.type }) : null)
  }
})
