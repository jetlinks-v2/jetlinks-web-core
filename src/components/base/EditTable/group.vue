<template>
  <div :class="['jetlinks-table-group-warp', hashId]">
    <a-tabs
      type="editable-card"
      v-model:activeKey="myActiveKey"
      @edit="onAdd"
      :hideAdd="readonly"
      @change="change"
    >
      <a-tab-pane
        v-for="item in options"
        :key="item.value"
        :closable="false"
      >
        <template #tab>
          <a-dropdown
            v-if="myActiveKey === item.value"
            :trigger="['click']"
            :getPopupContainer="popContainer"
            :disabled="readonly"
          >
            <template #overlay>
              <a-menu @click="menuClick($event, item)">
                <a-menu-item key="edit">
                  {{ contextLocale.Group.edit }}
                </a-menu-item>
                <a-menu-item key="delete">
                  {{ contextLocale.Group.delete }}
                </a-menu-item>
              </a-menu>
            </template>
            <GroupLabel
              :item="item"
              :error="!!errorMap[item.value]"
              :get-container="popContainer"
            />
          </a-dropdown>
          <GroupLabel
            v-else
            :item="item"
            :error="!!errorMap[item.value]"
            :get-container="popContainer"
          />
        </template>
      </a-tab-pane>
    </a-tabs>
    <a-modal
      :open="visible"
      :title="contextLocale.Group.editGroup"
      :maskClosable="false"
      :getContainer="modalContainer"
      @cancel="onCancel"
      @ok="onOk"
    >
      <a-form
        ref="formRef"
        :model="formData"
        @finish="onOk"
      >
        <a-form-item
          name="label"
          :rules="[
            { required: true, message: contextLocale.Group.placeholder },
            { max: 16, message: contextLocale.Group.max }
          ]"
        >
          <a-input
            v-model:value="formData.label"
            :placeholder="contextLocale.Group.placeholder"
          />
        </a-form-item>
        <a-form-item v-show="false">
          <a-button html-type="submit"></a-button>
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import GroupLabel from './GroupLabel.vue'
import { useGroups, type GroupProps } from './useGroups'

defineOptions({ name: 'JEditTableGroup' })
const props = defineProps<GroupProps>()
const emit = defineEmits(['delete', 'edit', 'add', 'change', 'update:activeKey'])
const {
  hashId,
  myActiveKey,
  onAdd,
  change,
  menuClick,
  visible,
  popContainer,
  modalContainer,
  errorMap,
  contextLocale,
  formRef,
  formData,
  onOk,
  onCancel
} = useGroups(props, emit)
</script>
