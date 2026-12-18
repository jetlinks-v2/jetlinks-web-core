import { h } from 'vue'
import DirectoryField from './DirectoryField.vue'
import type { DirectoryKind, DirectoryProps } from './useDirectoryField'

/** 历史标签固定数据源、菜单权限和禁用规则。外部属性不能切换资源类型。 */
export function createDirectoryField(kind: DirectoryKind) {
  return (props: DirectoryProps) => h(DirectoryField, { ...props, kind })
}
