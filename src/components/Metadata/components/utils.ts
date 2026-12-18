import { randomString } from '@jetlinks-web/utils'
import { nextTick, onActivated, onDeactivated, onMounted, onScopeDispose, ref, type Ref } from 'vue'
import i18n from '@jetlinks-web-core/locales'

export const maskNodeClassName = 'popover-mask'
interface MaskEntry { id: string; node: HTMLElement; overlay: HTMLElement; previousZIndex: string; zIndex: Ref<number> }
interface ScrollStyle { value: string; priority: string }
interface ScrollLock { overflow: ScrollStyle; width: ScrollStyle }
const masks: MaskEntry[] = []
const scrollLocks = new WeakMap<Document, ScrollLock>()

/** 只恢复遮罩修改的两项内联样式，保留宿主已有主题、布局和其它 body 样式。 */
function lockScroll(doc: Document) {
  if (scrollLocks.has(doc)) return
  const style = doc.body.style
  scrollLocks.set(doc, { overflow: { value: style.getPropertyValue('overflow'), priority: style.getPropertyPriority('overflow') },
    width: { value: style.getPropertyValue('width'), priority: style.getPropertyPriority('width') } })
  const width = (doc.defaultView?.innerWidth || 0) - doc.documentElement.clientWidth
  if (width > 0 && doc.body.scrollHeight > doc.body.clientHeight) style.width = `calc(100% - ${width}px)`
  style.overflow = 'hidden'
}
function unlockScroll(doc: Document) {
  if (masks.some(entry => entry.node.ownerDocument === doc)) return
  const saved = scrollLocks.get(doc)
  if (!saved) return
  for (const key of ['overflow', 'width'] as const) {
    if (saved[key].value) doc.body.style.setProperty(key, saved[key].value, saved[key].priority)
    else doc.body.style.removeProperty(key)
  }
  scrollLocks.delete(doc)
}
/** 最上层遮罩阻挡旧弹层，当前弹层始终位于其遮罩上方。 */
function refreshMasks() {
  const tops = new Map<Document, number>()
  masks.forEach((entry, index) => tops.set(entry.node.ownerDocument, index))
  masks.forEach((entry, index) => {
    entry.node.style.display = tops.get(entry.node.ownerDocument) === index ? 'block' : 'none'
    entry.node.style.zIndex = String(1069 + index * 2)
    entry.zIndex.value = 1070 + index * 2
    entry.overlay.style.zIndex = String(entry.zIndex.value)
  })
}

/** 旧物模型弹层兼容入口。遮罩挂到 body/全屏根节点，关闭、停用和卸载清理延迟任务。 */
export function useMask(propVisible: boolean, options: { visibleChange: (visible: boolean) => void }): {
  warpClassNames: string; visible: Ref<boolean>; zIndex: Ref<number>; hideMask: () => void; showMask: () => void; visibleChange: (visible: boolean) => void
} {
  const key = randomString(6), id = `${maskNodeClassName}-${key}`, warpClassNames = `${maskNodeClassName}-warp-${key}`
  const visible = ref(propVisible), zIndex = ref(1070)
  let timer: ReturnType<typeof setTimeout> | undefined, disposed = false, active = true, generation = 0
  const clearPending = () => { generation++; if (timer) clearTimeout(timer); timer = undefined }
  const hideMask = () => {
    clearPending()
    const index = masks.findIndex(entry => entry.id === id)
    if (index < 0) return
    const [entry] = masks.splice(index, 1)
    entry.node.remove()
    entry.overlay.style.zIndex = entry.previousZIndex
    zIndex.value = 1070
    refreshMasks()
    unlockScroll(entry.node.ownerDocument)
  }
  const showMask = () => {
    clearPending()
    if (disposed || !active || typeof document === 'undefined') return
    const version = generation
    // Ant Popover 先创建 Portal 再完成过渡，延迟任务必须属于本次可见会话。
    void nextTick(() => {
      if (disposed || version !== generation || !active || !visible.value) return
      timer = setTimeout(() => {
        timer = undefined
        if (disposed || version !== generation || !active || !visible.value) return
        const overlay = document.querySelector<HTMLElement>(`.${warpClassNames}`)
        if (!overlay) return
        const doc = overlay.ownerDocument, host = doc.fullscreenElement || doc.body
        let entry = masks.find(item => item.id === id)
        if (!entry) {
          const node = doc.createElement('div')
          node.id = id
          Object.assign(node.style, { position: 'fixed', inset: '0', backgroundColor: '#0003' })
          entry = { id, node, overlay, previousZIndex: overlay.style.zIndex, zIndex }
          masks.push(entry)
          lockScroll(doc)
        }
        host.appendChild(entry.node)
        refreshMasks()
      }, 150)
    })
  }
  const visibleChange = (value: boolean) => {
    const changed = value !== visible.value
    visible.value = value
    if (changed) options.visibleChange(value)
    if (value) showMask()
    else hideMask()
  }
  onMounted(() => { if (visible.value) showMask() })
  onActivated(() => { active = true; if (visible.value) showMask() })
  onDeactivated(() => { active = false; hideMask() })
  onScopeDispose(() => { disposed = true; hideMask() })
  return { warpClassNames, visible, zIndex, hideMask, showMask, visibleChange }
}

export const BooleanValueMap = () => ({
  trueText: i18n.global.t('Array.index.399995-3'), trueValue: 'true',
  falseText: i18n.global.t('Array.index.399995-4'), falseValue: 'false',
})
