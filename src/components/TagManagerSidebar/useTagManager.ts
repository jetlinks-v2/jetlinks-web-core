import { computed, onMounted, reactive, ref } from 'vue'
import type { PropType } from 'vue'
import type { FormInstance } from 'ant-design-vue'
import { Modal } from 'ant-design-vue'
import { onlyMessage } from '@jetlinks-web/utils'
import type {
  TagManagerSidebarCategoryItem,
  TagManagerSidebarClient,
  TagManagerSidebarTagItem,
  TagManagerSidebarTexts
} from './types'
import { type ExtractPropTypes } from 'vue'

export const tagManagerProps = {
  selectedTagIds: {
    type: Array as PropType<string[]>,
    default: () => []
  },
  permission: {
    type: String,
    default: ''
  },
  client: {
    type: Object as PropType<TagManagerSidebarClient>,
    required: true as const
  },
  texts: {
    type: Object as PropType<Partial<TagManagerSidebarTexts>>,
    default: () => ({})
  }
}

/** 管理标签排序、编辑草稿和 client 回调。 */
export function useTagManager(
  props: Readonly<ExtractPropTypes<typeof tagManagerProps>>,
  emit: (event: 'update:selectedTagIds' | 'change' | 'refresh', ...args: unknown[]) => void
) {
  const DEFAULT_TEXTS: TagManagerSidebarTexts = {
    tags: '标签',
    selectedTags: '已选标签',
    clearSelectedTags: '清空',
    edit: '编辑',
    finishEdit: '完成',
    dragSort: '拖动排序',
    addCategory: '新增分类',
    editCategory: '编辑分类',
    deleteCategory: '删除分类',
    emptyTags: '暂无标签',
    emptyTagCategory: '暂无标签分类',
    categoryName: '分类名称',
    categoryNamePlaceholder: '请输入分类名称',
    categoryNameRequired: '请输入分类名称',
    categoryCode: '分类编码',
    categoryCodePlaceholder: '请输入分类编码',
    categoryCodeRequired: '请输入分类编码',
    categoryCodeMaxLength: '分类编码最多64个字符',
    addTag: '新增标签',
    editTag: '编辑标签',
    deleteTag: '删除标签',
    tagName: '标签名称',
    tagNamePlaceholder: '请输入标签名称',
    tagNameRequired: '请输入标签名称',
    tagCategory: '所属分类',
    tagCategoryPlaceholder: '请选择所属分类',
    tagCategoryRequired: '请选择所属分类',
    state: '状态',
    enabled: '启用',
    disabled: '禁用',
    icon: '图标',
    codeFormat: '编码只能包含字母、数字、下划线和中划线',
    success: '操作成功',
    confirmDeleteCategory: '确认删除分类“{0}”？',
    confirmDeleteTag: '确认删除标签“{0}”？'
  }

  const loading = ref(false)
  const sorting = ref(false)
  const editing = ref(false)
  const categories = ref<TagManagerSidebarCategoryItem[]>([])
  const tagMap = ref<Record<string, TagManagerSidebarTagItem[]>>({})
  const draggingCategoryId = ref('')
  const dragOverCategoryId = ref('')
  const draggingTagCategoryId = ref('')
  const draggingTagId = ref('')
  const dragOverTagCategoryId = ref('')
  const dragOverTagId = ref('')

  const categoryFormRef = ref<FormInstance>()
  const tagFormRef = ref<FormInstance>()
  const categorySubmitting = ref(false)
  const tagSubmitting = ref(false)

  const mergedTexts = computed(() => ({
    ...DEFAULT_TEXTS,
    ...(props.texts || {})
  }))

  const updatePermission = computed(() => (props.permission ? `${props.permission}:update` : ''))
  const deletePermission = computed(() => (props.permission ? `${props.permission}:delete` : ''))
  const permission = computed(() => props.permission)

  const selectedTagIds = computed({
    get: () => props.selectedTagIds || [],
    set: (value: string[]) => emit('update:selectedTagIds', value)
  })

  const allTags = computed(() => {
    const result: TagManagerSidebarTagItem[] = []
    const existed = new Set<string>()

    categories.value.forEach((category) => {
      ;(tagMap.value[category.id] || []).forEach((tag) => {
        if (!existed.has(tag.id)) {
          existed.add(tag.id)
          result.push(tag)
        }
      })
    })

    return result
  })

  const categoryGroups = computed(() =>
    categories.value.map((category) => ({
      ...category,
      tags: tagMap.value[category.id] || []
    }))
  )

  const selectedTagItems = computed(() => {
    const tagMapById = allTags.value.reduce<Record<string, TagManagerSidebarTagItem>>((acc, item) => {
      acc[item.id] = item
      return acc
    }, {})

    return selectedTagIds.value.map((id) => tagMapById[id]).filter(Boolean)
  })

  const selectedTagTooltip = computed(() => selectedTagItems.value.map((item) => item.name).join('、'))

  const categoryOptions = computed(() =>
    categories.value.map((item) => ({
      label: item.name,
      value: item.id
    }))
  )

  const categoryDialog = reactive({
    visible: false,
    mode: 'add' as 'add' | 'edit'
  })

  const tagDialog = reactive({
    visible: false,
    mode: 'add' as 'add' | 'edit'
  })

  const categoryForm = reactive({
    id: '',
    name: '',
    code: '',
    parentId: undefined as string | undefined,
    icon: '',
    sortIndex: 0
  })

  const tagForm = reactive({
    id: '',
    name: '',
    categoryId: '',
    parentId: undefined as string | undefined,
    icon: '',
    state: 'enabled',
    sortIndex: 0
  })

  const categoryDialogTitle = computed(() =>
    categoryDialog.mode === 'add' ? mergedTexts.value.addCategory : mergedTexts.value.editCategory
  )

  const tagDialogTitle = computed(() =>
    tagDialog.mode === 'add' ? mergedTexts.value.addTag : mergedTexts.value.editTag
  )

  const categoryRules = computed(() => ({
    name: [{ required: true, message: mergedTexts.value.categoryNameRequired, trigger: 'blur' as const }],
    code: [
      { required: true, message: mergedTexts.value.categoryCodeRequired, trigger: 'blur' as const },
      { max: 64, message: mergedTexts.value.categoryCodeMaxLength, trigger: 'blur' as const },
      { pattern: /^[a-zA-Z0-9_-]+$/, message: mergedTexts.value.codeFormat, trigger: 'blur' as const }
    ]
  }))

  const tagRules = computed(() => ({
    name: [{ required: true, message: mergedTexts.value.tagNameRequired, trigger: 'blur' as const }],
    categoryId: [{ required: true, message: mergedTexts.value.tagCategoryRequired, trigger: 'change' as const }]
  }))

  const unwrapArray = <T = any>(response: any): T[] => {
    const result = response?.result ?? response
    if (Array.isArray(result)) {
      return result as T[]
    }
    if (Array.isArray(result?.data)) {
      return result.data as T[]
    }
    return []
  }

  const normalizeState = (value: any) => {
    if (typeof value === 'string') {
      return value
    }
    if (value && typeof value === 'object') {
      return value.value || value.text || 'enabled'
    }
    return 'enabled'
  }

  const formatText = (template: string, values: string[]) =>
    values.reduce((text, value, index) => text.replace(`{${index}}`, value), template)

  const flattenCategoryItems = (
    items: TagManagerSidebarCategoryItem[],
    result: TagManagerSidebarCategoryItem[] = []
  ) => {
    items.forEach((item) => {
      result.push({
        id: item.id,
        name: item.name,
        code: item.code,
        description: item.description,
        icon: item.icon,
        parentId: item.parentId,
        sortIndex: item.sortIndex
      })
      if (Array.isArray(item.children) && item.children.length) {
        flattenCategoryItems(item.children, result)
      }
    })
    return result
  }

  const flattenTagItems = (items: TagManagerSidebarTagItem[], result: TagManagerSidebarTagItem[] = []) => {
    items.forEach((item) => {
      result.push({
        id: item.id,
        name: item.name,
        categoryId: item.categoryId,
        description: item.description,
        icon: item.icon,
        parentId: item.parentId,
        sortIndex: item.sortIndex,
        state: item.state
      })
      if (Array.isArray(item.children) && item.children.length) {
        flattenTagItems(item.children, result)
      }
    })
    return result
  }

  const setSelectedTagIds = (ids: string[], triggerChange = true) => {
    selectedTagIds.value = ids
    if (triggerChange) {
      emit('change')
    }
  }

  const isTagSelected = (id: string) => selectedTagIds.value.includes(id)

  const sortBySortIndex = <T extends { sortIndex?: number }>(items: T[]) =>
    [...items].sort((left, right) => (left.sortIndex ?? 0) - (right.sortIndex ?? 0))

  const getNextSortIndex = <T extends { sortIndex?: number }>(items: T[]) => {
    if (!items.length) {
      return 0
    }
    return Math.max(...items.map((item) => item.sortIndex ?? 0)) + 1
  }

  const normalizeOrder = <T extends { sortIndex?: number }>(items: T[]) =>
    items.map((item, index) => ({
      ...item,
      sortIndex: index
    }))

  const moveItem = <T>(items: T[], fromIndex: number, toIndex: number) => {
    const nextItems = [...items]
    const [item] = nextItems.splice(fromIndex, 1)
    if (!item) {
      return items
    }
    nextItems.splice(Math.min(toIndex, nextItems.length), 0, item)
    return nextItems
  }

  const getTagChipClass = (categoryId: string, tag: TagManagerSidebarTagItem) => ({
    'tag-manager-sidebar__tag-chip--editable': editing.value,
    'tag-manager-sidebar__tag-chip--selected': !editing.value && isTagSelected(tag.id),
    'tag-manager-sidebar__tag-chip--dragging':
      draggingTagCategoryId.value === categoryId && draggingTagId.value === tag.id,
    'tag-manager-sidebar__tag-chip--drag-over':
      dragOverTagCategoryId.value === categoryId && dragOverTagId.value === tag.id
  })

  const toggleTag = (id: string) => {
    const nextIds = [...selectedTagIds.value]
    const index = nextIds.indexOf(id)
    if (index >= 0) {
      nextIds.splice(index, 1)
    } else {
      nextIds.push(id)
    }
    setSelectedTagIds(nextIds)
  }

  const handleTagClick = (tag: TagManagerSidebarTagItem) => {
    if (editing.value) {
      openTagDialog('edit', tag)
      return
    }
    toggleTag(tag.id)
  }

  const clearSelectedTagIds = () => {
    if (!selectedTagIds.value.length) {
      return
    }
    setSelectedTagIds([])
  }

  const enterEditMode = () => {
    editing.value = true
  }

  const exitEditMode = () => {
    editing.value = false
  }

  const resetCategoryForm = () => {
    Object.assign(categoryForm, {
      id: '',
      name: '',
      code: '',
      parentId: undefined,
      icon: '',
      sortIndex: 0
    })
  }

  const resetTagForm = () => {
    Object.assign(tagForm, {
      id: '',
      name: '',
      categoryId: '',
      parentId: undefined,
      icon: '',
      state: 'enabled',
      sortIndex: 0
    })
  }

  const buildCategoryPayload = (category: TagManagerSidebarCategoryItem, sortIndex = category.sortIndex ?? 0) => ({
    id: category.id || undefined,
    name: category.name,
    code: category.code,
    parentId: category.parentId || undefined,
    icon: category.icon || undefined,
    description: category.description || undefined,
    sortIndex
  })

  const buildTagPayload = (tag: TagManagerSidebarTagItem, sortIndex = tag.sortIndex ?? 0) => ({
    id: tag.id || undefined,
    name: tag.name,
    categoryId: tag.categoryId,
    parentId: tag.parentId || undefined,
    icon: tag.icon || undefined,
    description: tag.description || undefined,
    state: normalizeState(tag.state),
    sortIndex
  })

  const persistCategorySort = async (nextCategories: TagManagerSidebarCategoryItem[]) => {
    const sortedCategories = normalizeOrder(nextCategories)
    categories.value = sortedCategories
    sorting.value = true
    try {
      await Promise.all(sortedCategories.map((category) => props.client.updateCategory(buildCategoryPayload(category))))
      onlyMessage(mergedTexts.value.success)
      emit('refresh')
    } catch (error) {
      await loadData()
    } finally {
      sorting.value = false
    }
  }

  const persistTagSort = async (categoryId: string, nextTags: TagManagerSidebarTagItem[]) => {
    const sortedTags = normalizeOrder(nextTags).map((tag) => ({
      ...tag,
      categoryId
    }))
    tagMap.value = {
      ...tagMap.value,
      [categoryId]: sortedTags
    }
    sorting.value = true
    try {
      await Promise.all(sortedTags.map((tag) => props.client.updateTag(buildTagPayload(tag))))
      onlyMessage(mergedTexts.value.success)
      emit('refresh')
    } catch (error) {
      await loadData()
    } finally {
      sorting.value = false
    }
  }

  const loadData = async () => {
    loading.value = true
    try {
      const categoryTree = unwrapArray<TagManagerSidebarCategoryItem>(await props.client.queryCategories())

      const nextCategories = sortBySortIndex(flattenCategoryItems(categoryTree))
      const nextTagMap: Record<string, TagManagerSidebarTagItem[]> = {}

      await Promise.all(
        nextCategories.map(async (category) => {
          nextTagMap[category.id] = sortBySortIndex(
            flattenTagItems(unwrapArray<TagManagerSidebarTagItem>(await props.client.queryTags(category.id)))
          )
        })
      )

      categories.value = nextCategories
      tagMap.value = nextTagMap

      const availableIds = new Set(Object.values(nextTagMap).flatMap((items) => items.map((item) => item.id)))
      const filteredIds = selectedTagIds.value.filter((id) => availableIds.has(id))
      if (filteredIds.length !== selectedTagIds.value.length) {
        setSelectedTagIds(filteredIds)
      }
    } finally {
      loading.value = false
    }
  }

  const handleCategoryDragStart = (event: DragEvent, categoryId: string) => {
    if (!editing.value) {
      return
    }
    draggingCategoryId.value = categoryId
    event.dataTransfer?.setData('text/plain', categoryId)
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
    }
  }

  const handleCategoryDragOver = (categoryId: string) => {
    if (!draggingCategoryId.value || draggingCategoryId.value === categoryId) {
      return
    }
    dragOverCategoryId.value = categoryId
  }

  const handleCategoryDragLeave = (categoryId: string) => {
    if (dragOverCategoryId.value === categoryId) {
      dragOverCategoryId.value = ''
    }
  }

  const handleCategoryDragEnd = () => {
    draggingCategoryId.value = ''
    dragOverCategoryId.value = ''
  }

  const handleCategoryDrop = async (categoryId: string) => {
    const fromId = draggingCategoryId.value
    handleCategoryDragEnd()
    if (!fromId || fromId === categoryId) {
      return
    }

    const fromIndex = categories.value.findIndex((item) => item.id === fromId)
    const toIndex = categories.value.findIndex((item) => item.id === categoryId)

    if (fromIndex < 0 || toIndex < 0) {
      return
    }

    await persistCategorySort(moveItem(categories.value, fromIndex, toIndex))
  }

  const handleTagDragStart = (event: DragEvent, categoryId: string, tagId: string) => {
    if (!editing.value) {
      return
    }
    draggingTagCategoryId.value = categoryId
    draggingTagId.value = tagId
    event.dataTransfer?.setData('text/plain', `${categoryId}:${tagId}`)
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
    }
  }

  const handleTagDragOver = (categoryId: string, tagId: string) => {
    if (!draggingTagId.value || draggingTagCategoryId.value !== categoryId || draggingTagId.value === tagId) {
      return
    }

    dragOverTagCategoryId.value = categoryId
    dragOverTagId.value = tagId
  }

  const handleTagDragLeave = (categoryId: string, tagId: string) => {
    if (dragOverTagCategoryId.value === categoryId && dragOverTagId.value === tagId) {
      dragOverTagCategoryId.value = ''
      dragOverTagId.value = ''
    }
  }

  const handleTagDragEnd = () => {
    draggingTagCategoryId.value = ''
    draggingTagId.value = ''
    dragOverTagCategoryId.value = ''
    dragOverTagId.value = ''
  }

  const handleTagDrop = async (categoryId: string, tagId: string) => {
    const fromCategoryId = draggingTagCategoryId.value
    const fromTagId = draggingTagId.value
    handleTagDragEnd()

    if (!fromTagId || !fromCategoryId || fromCategoryId !== categoryId || fromTagId === tagId) {
      return
    }

    const currentTags = tagMap.value[categoryId] || []
    const fromIndex = currentTags.findIndex((item) => item.id === fromTagId)
    const toIndex = currentTags.findIndex((item) => item.id === tagId)

    if (fromIndex < 0 || toIndex < 0) {
      return
    }

    await persistTagSort(categoryId, moveItem(currentTags, fromIndex, toIndex))
  }

  const openCategoryDialog = (mode: 'add' | 'edit', category?: TagManagerSidebarCategoryItem) => {
    categoryDialog.visible = true
    categoryDialog.mode = mode
    resetCategoryForm()

    if (mode === 'edit' && category) {
      Object.assign(categoryForm, {
        id: category.id,
        name: category.name || '',
        code: category.code || '',
        parentId: category.parentId || undefined,
        icon: category.icon || '',
        sortIndex: category.sortIndex ?? 0
      })
    }

    categoryFormRef.value?.clearValidate?.()
  }

  const openTagDialog = (mode: 'add' | 'edit', tag?: TagManagerSidebarTagItem, categoryId?: string) => {
    tagDialog.visible = true
    tagDialog.mode = mode
    resetTagForm()

    if (mode === 'edit' && tag) {
      Object.assign(tagForm, {
        id: tag.id,
        name: tag.name || '',
        categoryId: tag.categoryId || '',
        parentId: tag.parentId || undefined,
        icon: tag.icon || '',
        state: normalizeState(tag.state),
        sortIndex: tag.sortIndex ?? 0
      })
    } else {
      tagForm.categoryId = categoryId || categories.value[0]?.id || ''
    }

    tagFormRef.value?.clearValidate?.()
  }

  const submitCategory = async () => {
    await categoryFormRef.value?.validate?.()

    categorySubmitting.value = true
    try {
      const sortIndex =
        categoryDialog.mode === 'add' ? getNextSortIndex(categories.value) : (categoryForm.sortIndex ?? 0)
      const payload = {
        id: categoryForm.id || undefined,
        name: categoryForm.name.trim(),
        code: categoryForm.code.trim(),
        parentId: categoryForm.parentId || undefined,
        icon: categoryForm.icon || undefined,
        sortIndex
      }

      if (categoryDialog.mode === 'add') {
        await props.client.saveCategory(payload)
      } else {
        await props.client.updateCategory(payload)
      }

      onlyMessage(mergedTexts.value.success)
      categoryDialog.visible = false
      await loadData()
      emit('refresh')
    } finally {
      categorySubmitting.value = false
    }
  }

  const submitTag = async () => {
    await tagFormRef.value?.validate?.()

    tagSubmitting.value = true
    try {
      const targetCategoryId = tagForm.categoryId
      const originalTag = allTags.value.find((item) => item.id === tagForm.id)
      const sortIndex =
        tagDialog.mode === 'add' || originalTag?.categoryId !== targetCategoryId
          ? getNextSortIndex(tagMap.value[targetCategoryId] || [])
          : (tagForm.sortIndex ?? 0)
      const payload = {
        id: tagForm.id || undefined,
        name: tagForm.name.trim(),
        categoryId: targetCategoryId,
        parentId: tagForm.parentId || undefined,
        icon: tagForm.icon || undefined,
        state: tagForm.state,
        sortIndex
      }

      if (tagDialog.mode === 'add') {
        await props.client.saveTag(payload)
      } else {
        await props.client.updateTag(payload)
      }

      onlyMessage(mergedTexts.value.success)
      tagDialog.visible = false
      await loadData()
      emit('refresh')
    } finally {
      tagSubmitting.value = false
    }
  }

  const handleDeleteCategory = (category: TagManagerSidebarCategoryItem) => {
    Modal.confirm({
      title: formatText(mergedTexts.value.confirmDeleteCategory, [category.name]),
      onOk: async () => {
        await props.client.deleteCategory(category.id)
        onlyMessage(mergedTexts.value.success)
        await loadData()
        emit('refresh')
      }
    })
  }

  const handleDeleteTag = (tag: TagManagerSidebarTagItem) => {
    Modal.confirm({
      title: formatText(mergedTexts.value.confirmDeleteTag, [tag.name]),
      onOk: async () => {
        await props.client.deleteTag(tag.id)
        onlyMessage(mergedTexts.value.success)
        await loadData()
        emit('refresh')
      }
    })
  }

  onMounted(() => {
    void loadData()
  })
  const exposed = {
    refresh: loadData
  }

  return {
    loading,
    sorting,
    editing,
    draggingCategoryId,
    dragOverCategoryId,
    categoryFormRef,
    tagFormRef,
    categorySubmitting,
    tagSubmitting,
    mergedTexts,
    updatePermission,
    deletePermission,
    permission,
    categoryGroups,
    selectedTagItems,
    selectedTagTooltip,
    categoryOptions,
    categoryDialog,
    tagDialog,
    categoryForm,
    tagForm,
    categoryDialogTitle,
    tagDialogTitle,
    categoryRules,
    tagRules,
    getTagChipClass,
    handleTagClick,
    clearSelectedTagIds,
    enterEditMode,
    exitEditMode,
    handleCategoryDragStart,
    handleCategoryDragOver,
    handleCategoryDragLeave,
    handleCategoryDragEnd,
    handleCategoryDrop,
    handleTagDragStart,
    handleTagDragOver,
    handleTagDragLeave,
    handleTagDragEnd,
    handleTagDrop,
    openCategoryDialog,
    openTagDialog,
    submitCategory,
    submitTag,
    handleDeleteCategory,
    handleDeleteTag,
    exposed
  }
}
