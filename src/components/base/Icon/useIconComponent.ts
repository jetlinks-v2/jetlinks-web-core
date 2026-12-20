import { computed, inject, type Component } from 'vue'
import * as icons from '@ant-design/icons-vue'
import { ComponentsEnum } from '../utils/constants'

/** 自定义字体只读取当前提供者的配置，避免覆盖其他应用的图标。 */
export function useIconComponent(props: { type?: string; scriptUrl?: string | string[] }) {
  const config = inject<{ scriptUrl?: string | string[] }>(ComponentsEnum.Icon, {})
  const font = computed(() => {
    const scriptUrl = props.scriptUrl || config.scriptUrl
    return scriptUrl && icons.createFromIconfontCN({ scriptUrl })
  })
  return computed(() => {
    if (!props.type) return
    if (Object.hasOwn(icons, props.type)) return icons[props.type as keyof typeof icons] as Component
    return font.value || undefined
  })
}
