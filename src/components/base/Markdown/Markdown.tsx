import { defineComponent, h } from 'vue'
import { markdownProps, useMarkdown } from './useMarkdown'

export default defineComponent({
  name: 'JMarkdown',
  props: markdownProps,
  setup(props) {
    const html = useMarkdown(props)
    return () => h('div', { innerHTML: html.value, style: { height: '100%' } })
  }
})
