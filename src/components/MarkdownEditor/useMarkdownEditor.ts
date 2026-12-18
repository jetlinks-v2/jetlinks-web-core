import { fileUpload, getFileUrlById } from '@jetlinks-web-core/api/comm'
import { onlyMessage } from '@jetlinks-web/utils'
import { type ExposeParam, type ToolbarNames, type UploadImgCallBack } from 'md-editor-v3'
import { computed, ref, useSlots, watch } from 'vue'
import { useI18n } from 'vue-i18n'

export interface MarkdownEditorTexts {
  emptyDescription: string
  uploadHint: string
  uploading: string
  uploadFile: string
  dropTitle: string
  dropSubtitle: string
  uploadFailed: string
  uploadNoUrl: string
}

export interface SectionTemplate {
  key: string
  label: string
  template: string
}

export interface MarkdownEditorProps {
  modelValue?: string
  rows?: number
  placeholder?: string
  emptyDescription?: string
  disabled?: boolean
  language?: string
  theme?: 'light' | 'dark'
  previewTheme?: string
  codeTheme?: string
  inputBoxWidth?: string
  toolbars?: ToolbarNames[]
  texts?: Partial<MarkdownEditorTexts>
  showUploadFileToolbar?: boolean
  readonly?: boolean
  sectionTemplates?: SectionTemplate[]
  domainHint?: string
  sanitize?: (html: string) => string
}

export type MarkdownEditorEvents = {
  (e: 'update:modelValue', value: string): void
}

/** 同步编辑和预览，处理文件上传和错误提示。 */
export function useMarkdownEditor(
  props: Readonly<
    MarkdownEditorProps &
      Required<
        Pick<
          MarkdownEditorProps,
          | 'modelValue'
          | 'rows'
          | 'placeholder'
          | 'disabled'
          | 'theme'
          | 'previewTheme'
          | 'codeTheme'
          | 'showUploadFileToolbar'
          | 'readonly'
          | 'sectionTemplates'
          | 'domainHint'
        >
      >
  >,
  emit: MarkdownEditorEvents
) {
  let editorSeed = 0

  const defaultToolbars: ToolbarNames[] = [
    'bold',
    'underline',
    'italic',
    'strikeThrough',
    '-',
    'title',
    'quote',
    'unorderedList',
    'orderedList',
    'task',
    '-',
    'link',
    'image',
    0,
    'codeRow',
    'code',
    'table',
    '-',
    'revoke',
    'next',
    '=',
    'preview',
    'previewOnly',
    'fullscreen'
  ]

  const { locale, t } = useI18n()
  const slots = useSlots()

  const text = ref(props.modelValue ?? '')
  const editorRef = ref<ExposeParam>()
  const fileInputRef = ref<HTMLInputElement>()
  const uploadError = ref('')
  const uploading = ref(false)
  const dragActive = ref(false)
  const dragDepth = ref(0)

  const editorId = `j-md-editor-${++editorSeed}`
  const previewId = `${editorId}-preview`

  const editorLanguage = computed(() => {
    if (props.language?.trim()) return props.language.trim()
    const current = String(locale.value || '').toLowerCase()
    return current.startsWith('zh') ? 'zh-CN' : 'en-US'
  })

  const defaultTexts = computed<MarkdownEditorTexts>(() => ({
    emptyDescription: t('components.MarkdownEditor.emptyDescription'),
    uploadHint: t('components.MarkdownEditor.uploadHint'),
    uploading: t('components.MarkdownEditor.uploading'),
    uploadFile: t('components.MarkdownEditor.uploadFile'),
    dropTitle: t('components.MarkdownEditor.dropTitle'),
    dropSubtitle: t('components.MarkdownEditor.dropSubtitle'),
    uploadFailed: t('components.MarkdownEditor.uploadFailed'),
    uploadNoUrl: t('components.MarkdownEditor.uploadNoUrl')
  }))

  const isDisabled = computed(() => props.disabled || props.readonly)
  const sectionTemplates = computed(() => props.sectionTemplates ?? [])
  const domainHint = computed(() => props.domainHint?.trim() ?? '')
  const hasAddonToolbar = computed(
    () => !!sectionTemplates.value.length || !!domainHint.value || !!slots['toolbar-actions']
  )
  const editorHeight = computed(() => `${Math.max((props.rows ?? 12) * 24 + 120, 360)}px`)
  // 自定义工具栏索引 0 留给文件上传，1 承载右侧插槽；未传插槽时保持原配置。
  const mergedToolbars = computed(() => {
    const toolbars = props.toolbars?.length ? props.toolbars : defaultToolbars
    if (!slots['toolbar-right'] || toolbars.includes(1)) return toolbars
    const divider = toolbars.indexOf('=')
    if (divider < 0) return [...toolbars, '=', 1] satisfies ToolbarNames[]
    return [...toolbars.slice(0, divider + 1), 1, ...toolbars.slice(divider + 1)] satisfies ToolbarNames[]
  })
  const mergedTexts = computed<MarkdownEditorTexts>(() => ({
    ...defaultTexts.value,
    ...(props.texts || {}),
    emptyDescription:
      props.emptyDescription?.trim() || props.texts?.emptyDescription || defaultTexts.value.emptyDescription
  }))
  const inputBoxWidth = computed(() => {
    if (props.inputBoxWidth?.trim()) return props.inputBoxWidth.trim()
    return (props.rows ?? 12) >= 20 ? '52%' : '56%'
  })

  watch(
    () => props.modelValue,
    (value) => {
      const next = value ?? ''
      if (next !== text.value) {
        text.value = next
      }
    }
  )

  watch(text, (value) => {
    emit('update:modelValue', value)
  })

  function openFilePicker() {
    if (isDisabled.value || uploading.value) return
    fileInputRef.value?.click()
  }

  function resetInputValue(event: Event) {
    const input = event.target as HTMLInputElement | null
    if (input) {
      input.value = ''
    }
  }

  function escapeMarkdownLabel(value: string) {
    return String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/\[/g, '\\[')
      .replace(/\]/g, '\\]')
      .replace(/\r?\n/g, ' ')
  }

  function markdownUrl(url: string) {
    return `<${String(url || '').replace(/>/g, '%3E')}>`
  }

  function isImageFile(file: File) {
    return file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|ico|avif)$/i.test(file.name || '')
  }

  function buildMarkdownSnippet(file: File, url: string) {
    const name = escapeMarkdownLabel(file.name || (isImageFile(file) ? 'image' : 'file'))
    const target = markdownUrl(url)
    return isImageFile(file) ? `![${name}](${target})` : `[${name}](${target})`
  }

  function insertUploadedSnippets(snippets: string[]) {
    if (!snippets.length) return

    const content = snippets.join('\n')
    if (editorRef.value?.insert) {
      editorRef.value.insert(() => ({
        targetValue: content,
        select: false
      }))
      return
    }

    text.value = text.value?.trim() ? `${text.value}\n${content}` : content
  }

  function insertSection(template: SectionTemplate) {
    if (isDisabled.value) return
    const cursorOffset = template.template.indexOf('${cursor}')
    const targetValue = template.template.replace('${cursor}', '')

    if (editorRef.value?.insert) {
      editorRef.value.insert(() => ({
        targetValue,
        select: false,
        deviationStart: cursorOffset >= 0 ? cursorOffset - targetValue.length : 0
      }))
      return
    }

    text.value = text.value?.trim() ? `${text.value}\n${targetValue}` : targetValue
  }

  function resolveUploadUrl(result: Record<string, any>) {
    let url = String(result.accessUrl ?? result.path ?? result.url ?? result.location ?? '').trim()
    if (!url && result.id != null) {
      url = getFileUrlById(String(result.id))
    }
    return url
  }

  async function uploadSingleFile(file: File) {
    const formData = new FormData()
    formData.append('file', file)
    const res: any = await fileUpload(formData)

    if (!(res?.success || res?.status === 200)) {
      throw new Error(res?.message || mergedTexts.value.uploadFailed)
    }

    const url = resolveUploadUrl(res?.result || {})
    if (!url) {
      throw new Error(mergedTexts.value.uploadNoUrl)
    }

    return { file, url }
  }

  async function uploadMany(files: File[]) {
    const uploaded = [] as Array<{ file: File; url: string }>
    for (const file of files) {
      uploaded.push(await uploadSingleFile(file))
    }
    return uploaded
  }

  async function runUploadTask<T>(task: () => Promise<T>) {
    uploading.value = true
    uploadError.value = ''
    try {
      return await task()
    } catch (error: any) {
      const message = error?.message || mergedTexts.value.uploadFailed
      uploadError.value = message
      onlyMessage(message, 'error')
      return undefined
    } finally {
      uploading.value = false
      resetDragState()
    }
  }

  async function handleUploadImages(files: Array<File>, callback: UploadImgCallBack) {
    const uploaded = await runUploadTask(() => uploadMany(files))
    if (!uploaded?.length) return

    callback(
      uploaded
        .filter(({ file }) => isImageFile(file))
        .map(({ file, url }) => ({
          url,
          alt: file.name || 'image',
          title: file.name || 'image'
        }))
    )
  }

  async function uploadFiles(files: File[]) {
    const uploaded = await runUploadTask(() => uploadMany(files))
    if (!uploaded?.length) return
    insertUploadedSnippets(uploaded.map(({ file, url }) => buildMarkdownSnippet(file, url)))
  }

  async function handleFileInputChange(event: Event) {
    const files = Array.from((event.target as HTMLInputElement | null)?.files ?? [])
    resetInputValue(event)
    if (!files.length) return
    await uploadFiles(files)
  }

  function hasTransferFiles(dataTransfer?: DataTransfer | null) {
    return !!dataTransfer && Array.from(dataTransfer.types || []).includes('Files')
  }

  function resetDragState() {
    dragDepth.value = 0
    dragActive.value = false
  }

  function handleDragEnter(event: DragEvent) {
    if (isDisabled.value || !hasTransferFiles(event.dataTransfer)) return
    dragDepth.value += 1
    dragActive.value = true
  }

  function handleDragOver(event: DragEvent) {
    if (isDisabled.value || !hasTransferFiles(event.dataTransfer)) return
    dragActive.value = true
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy'
    }
  }

  function handleDragLeave(event: DragEvent) {
    if (isDisabled.value || !hasTransferFiles(event.dataTransfer)) return
    dragDepth.value = Math.max(0, dragDepth.value - 1)
    if (!dragDepth.value) {
      dragActive.value = false
    }
  }

  async function handleDrop(event: DragEvent) {
    if (isDisabled.value) return
    event.stopPropagation()
    const files = Array.from(event.dataTransfer?.files ?? [])
    resetDragState()
    if (!files.length) return
    await uploadFiles(files)
  }

  return {
    slots,
    text,
    editorRef,
    fileInputRef,
    uploadError,
    uploading,
    dragActive,
    previewId,
    editorLanguage,
    isDisabled,
    sectionTemplates,
    domainHint,
    hasAddonToolbar,
    editorHeight,
    mergedToolbars,
    mergedTexts,
    inputBoxWidth,
    openFilePicker,
    insertSection,
    handleUploadImages,
    handleFileInputChange,
    handleDragEnter,
    handleDragOver,
    handleDragLeave,
    handleDrop
  }
}
