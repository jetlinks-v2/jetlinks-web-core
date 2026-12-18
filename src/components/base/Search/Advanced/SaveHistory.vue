<template>
  <Popover
    v-model:open="visible"
    :title="contextLocale.advanced.saveHistory.searchName"
    trigger="click"
    placement="bottom"
    @visibleChange="visibleChange"
  >
    <template #content>
      <div
        v-if="visible"
        style="width: 240px"
      >
        <Form
          ref="formRef"
          :model="modelRef"
        >
          <FormItem
            name="name"
            :rules="[
              { required: true, message: contextLocale.advanced.saveHistory.placeholder },
              { max: 64, message: contextLocale.advanced.saveHistory.ruleName }
            ]"
          >
            <Textarea
              v-model:value="modelRef.name"
              :rows="3"
              :maxlength="200"
            />
          </FormItem>
        </Form>
        <Button
          :loading="saveHistoryLoading"
          type="primary"
          class="save-btn"
          style="width: 100%"
          @click="saveHistory"
        >
          {{ contextLocale.advanced.saveHistory.save }}
        </Button>
      </div>
    </template>
    <Button
      ghost
      type="primary"
    >
      {{ contextLocale.advanced.saveHistory.save }}
    </Button>
  </Popover>
</template>

<script setup lang="ts">
import type { Terms } from '../typing'
import type { PropType } from 'vue'
import { Form, Button, FormItem, Popover, Textarea } from 'ant-design-vue'
import { useSaveHistory } from './useSaveHistory'

const props = defineProps({
  terms: {
    type: Object as PropType<Terms>,
    default: () => ({})
  },
  target: {
    type: String,
    default: '',
    required: true
  },
  request: {
    type: Function as PropType<(data: any, target: string) => Promise<any>>,
    default: null
  }
})

const { contextLocale, saveHistoryLoading, visible, formRef, modelRef, visibleChange, saveHistory } =
  useSaveHistory(props)
</script>

<style scoped lang="less">
.save-btn {
  width: 100%;
}
</style>
