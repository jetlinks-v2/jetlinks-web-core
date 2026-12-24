import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CapabilityVersionOption } from './types'
import { renderCapabilityMarkdown } from './markdownRender'

export interface ResourceVersionProps {
  record: any
  /** 是否展示选中态（资源选择场景） */
  selectable?: boolean
  selected?: boolean
  /** 启用/禁用文案，默认中英文由业务传入 labels */
  enabledLabel?: string
  disabledLabel?: string
  /** 选中且开启能力市场版本选择时，在底部页脚区（原时间 `--` 位置）展示 */
  showVersionSelect?: boolean
  version?: string | null
  versionOptions?: CapabilityVersionOption[]
  versionsLoading?: boolean
  versionLabel?: string
  versionPlaceholder?: string
  /** 查看发布说明 */
  viewReleaseNotes?: string
  /** 抽屉标题前缀 */
  releaseNotesTitle?: string
  /** 资源文档入口 */
  viewDocument?: string
  /** 资源文档标题前缀 */
  resourceDocumentTitle?: string
  /** 当前版本摘要标题 */
  versionSummaryLabel?: string
}

export type ResourceVersionEvents = {
  click: []
  'update:version': [v: string | undefined]
}

/** 派生资源摘要，管理版本和说明抽屉。 */
export function useResourceVersion(
  props: Readonly<
    ResourceVersionProps &
      Required<
        Pick<
          ResourceVersionProps,
          'selectable' | 'selected' | 'showVersionSelect' | 'versionOptions' | 'versionsLoading'
        >
      >
  >,
  emit: import('vue').SetupContext<ResourceVersionEvents>['emit']
) {
  const { t: $t } = useI18n()

  const versionBinding = computed({
    get: () => (props.version == null || props.version === '' ? undefined : String(props.version)),
    set: (v: string | undefined) => emit('update:version', v)
  })

  const releaseNotesDrawerOpen = ref(false)
  const documentDrawerOpen = ref(false)
  const versionDropdownOpen = ref(false)

  const currentVersionMeta = computed<CapabilityVersionOption | null>(() => {
    const v = props.version == null || props.version === '' ? undefined : String(props.version)
    if (!v || !props.versionOptions?.length) return null
    return props.versionOptions.find((o) => o.value === v) ?? null
  })

  const currentVersionValue = computed(() => versionBinding.value)
  const currentVersionSummary = computed(() => {
    const summary = currentVersionMeta.value?.summary
    return typeof summary === 'string' ? summary.trim() : ''
  })
  const hasVersionOptions = computed(() => (props.versionOptions?.length ?? 0) > 0)
  const hasDisplayedVersion = computed(() => !!currentVersionMeta.value?.label || !!currentVersionValue.value)
  const canOpenVersionDropdown = computed(() => (props.versionOptions?.length ?? 0) > 1 && !props.versionsLoading)
  const versionPlaceholderText = computed(
    () => props.versionPlaceholder ?? $t('components.MarketplaceResourcePicker.versionPlaceholder')
  )
  const viewReleaseNotesText = computed(
    () => props.viewReleaseNotes ?? $t('components.MarketplaceResourcePicker.viewReleaseNotes')
  )
  const viewDocumentText = computed(() => props.viewDocument ?? $t('components.MarketplaceResourcePicker.viewDocument'))
  const releaseNotesTitleText = computed(
    () => props.releaseNotesTitle ?? $t('components.MarketplaceResourcePicker.releaseNotesTitle')
  )
  const resourceDocumentTitleText = computed(
    () => props.resourceDocumentTitle ?? $t('components.MarketplaceResourcePicker.resourceDocumentTitle')
  )
  const versionSummaryLabelText = computed(
    () => props.versionSummaryLabel ?? $t('components.MarketplaceResourcePicker.versionSummary')
  )
  const currentVersionText = computed(() => {
    if (currentVersionMeta.value?.label) return currentVersionMeta.value.label
    if (currentVersionValue.value) return currentVersionValue.value
    return versionPlaceholderText.value
  })
  const versionLoadingText = computed(() => {
    if (currentVersionValue.value) return currentVersionValue.value
    return versionPlaceholderText.value
  })

  const releaseNotesHtml = computed(() => {
    const md = currentVersionMeta.value?.releaseNotes ?? ''
    return md ? renderCapabilityMarkdown(md) : ''
  })

  function optionalText(value: unknown): string {
    return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
  }

  const documentText = computed(() =>
    optionalText(
      props.record?.document ??
        props.record?.info?.document ??
        props.record?.metadata?.document ??
        props.record?.metadata?.info?.document ??
        props.record?.capabilityPackage?.info?.document ??
        props.record?.packageInfo?.document
    )
  )

  const documentHtml = computed(() => (documentText.value ? renderCapabilityMarkdown(documentText.value) : ''))

  const releaseNotesDrawerTitle = computed(() => {
    const v = props.version == null || props.version === '' ? '' : String(props.version)
    const prefix = releaseNotesTitleText.value
    return v ? `${prefix} · ${v}` : prefix
  })

  const documentDrawerTitle = computed(() => {
    const name = optionalText(props.record?.name ?? props.record?.code)
    const prefix = resourceDocumentTitleText.value
    return name ? `${prefix} · ${name}` : prefix
  })

  watch(
    () => props.version,
    () => {
      releaseNotesDrawerOpen.value = false
      versionDropdownOpen.value = false
    }
  )

  const enabled = computed(() => {
    const st = props.record?.state
    const v = typeof st === 'object' ? st?.value : st
    return v === 'enabled'
  })

  const stateLabel = computed(() => {
    if (enabled.value) return props.enabledLabel ?? $t('components.MarketplaceResourcePicker.enabled')
    return props.disabledLabel ?? $t('components.MarketplaceResourcePicker.disabled')
  })

  const descriptionText = computed(() => {
    const description = props.record?.description
    return typeof description === 'string' ? description.trim() : ''
  })

  const tags = computed<any[]>(() => {
    const t = props.record?.tags
    return Array.isArray(t) ? t : []
  })

  const visibleTags = computed(() => tags.value.slice(0, 3))
  const hiddenTags = computed(() => tags.value.slice(3))
  const extraTagCount = computed(() => Math.max(0, tags.value.length - 3))

  function openDocumentDrawer() {
    if (!documentText.value) return
    documentDrawerOpen.value = true
  }

  function selectVersion(v: string) {
    versionBinding.value = v
    versionDropdownOpen.value = false
  }

  const openReleaseNotes = () => {
    releaseNotesDrawerOpen.value = true
  }
  const drawers = computed(() =>
    [
      {
        key: 'release',
        visible: props.showVersionSelect,
        open: releaseNotesDrawerOpen.value,
        title: releaseNotesDrawerTitle.value,
        content: releaseNotesHtml.value,
        width: 560,
        setOpen: (open: boolean) => {
          releaseNotesDrawerOpen.value = open
        }
      },
      {
        key: 'document',
        visible: documentText.value,
        open: documentDrawerOpen.value,
        title: documentDrawerTitle.value,
        content: documentHtml.value,
        width: 640,
        setOpen: (open: boolean) => {
          documentDrawerOpen.value = open
        }
      }
    ].filter((drawer) => drawer.visible)
  )

  return {
    $t,
    drawers,
    versionDropdownOpen,
    currentVersionMeta,
    currentVersionValue,
    currentVersionSummary,
    hasVersionOptions,
    hasDisplayedVersion,
    canOpenVersionDropdown,
    viewReleaseNotesText,
    viewDocumentText,
    versionSummaryLabelText,
    currentVersionText,
    versionLoadingText,
    documentText,
    enabled,
    stateLabel,
    descriptionText,
    visibleTags,
    hiddenTags,
    extraTagCount,
    openDocumentDrawer,
    openReleaseNotes,
    selectVersion
  }
}
