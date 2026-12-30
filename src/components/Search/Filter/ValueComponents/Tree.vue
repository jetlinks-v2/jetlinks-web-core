<script setup>

defineOptions({ name: 'ValueTree' })


const props = defineProps({
  value: {
    type: Array,
    default: () => []
  },
  options: {
    type: Array,
    default: () => []
  },
  multiple: {
    type: Boolean,
    default: false
  }
})

const checkedKeys = ref([])
const selectedKeys = ref([])

const emit = defineEmits(['update:value'])

const onCheck = (keys) => {
  const keySet = new Set(checkedKeys.value)
  keys.forEach(key => {
    !keySet.has(key) && keySet.add(key)
  })
  checkedKeys.value = [...keySet.values()]
  emit('update:value', checkedKeys.value)
};

const onSelect = (key) => {
  selectedKeys.value = key

  emit('update:value', selectedKeys.value[0])
};

watch(() => props.value, (newVal) => {
  if (newVal !== undefined && newVal !== null) {
    if (Array.isArray(newVal)) {
      checkedKeys.value = newVal
    } else {
      selectedKeys.value = [newVal]
    }
  } else {
    checkedKeys.value = []
    selectedKeys.value = []
    }
}, { immediate: true })

</script>

<template>
<AutoTree
  :checkedKeys="checkedKeys"
  :selectedKeys="selectedKeys"
  :treeData="options"
  :checkable="props.multiple !== false"
  :show-line="props.multiple !== false ? false : { showLeafIcon: false }"
  :height="350"
  :blockNode="true"
  density="compact"
  :fieldNames="{title: 'name', key: 'id'}"
  style="width: auto;height: 21.875rem;overflow: auto"
  @check="onCheck"
  @select="onSelect"
>

</AutoTree>
</template>

<style scoped></style>