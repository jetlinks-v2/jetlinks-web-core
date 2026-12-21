<template>
  <DefineSearchGroup v-slot="{ items, start, expand: expanded }">
    <SearchItem
      v-for="(item, index) in items"
      :key="start + index"
      :expand="expanded"
      :index="start + index"
      :onlyValue="false"
      v-model:value="item.value"
      v-model:termType="item.termType"
      v-model:column="item.column"
      v-model:type="item.type"
    />
  </DefineSearchGroup>
  <Form
    :model="terms"
    @finish="searchSubmit"
  >
    <div
      ref="searchRef"
      class="JSearch-warp senior"
      :class="[attrs.class, hashId]"
      :style="attrs.style"
    >
      <!--  高级模式  -->
      <div
        v-if="props.type === 'advanced'"
        ref="searchRefContentRef"
        :class="['JSearch-content', expand || compatible ? 'senior-expand' : 'pack-up', screenSize ? 'big' : 'small']"
      >
        <div :class="['JSearch-items', expand ? 'items-expand' : '', layout]">
          <div class="left">
            <div class="left-items">
              <SearchGroup
                :items="terms.terms.slice(0, 3)"
                :start="1"
                :expand="expand"
              />
            </div>
          </div>
          <div
            v-if="expand && terms.terms[3]"
            class="center"
          >
            <Select
              v-model:value="terms.terms[3].type"
              class="center-select"
              style="width: 100px"
              :options="typeOptions(contextLocale)"
            />
          </div>
          <div
            v-if="expand"
            class="right"
          >
            <div class="right-items">
              <SearchGroup
                :items="terms.terms.slice(3, 6)"
                :start="4"
                :expand="expand"
              />
            </div>
          </div>
        </div>
        <div :class="['JSearch-footer', expand || compatible ? 'expand' : '']">
          <slot
            name="footerRender"
            :reset="reset"
            :submit="searchSubmit"
            :expandChange="expandChange"
          >
            <div class="JSearch-footer--btns">
              <Button @click="reset">
                {{ contextLocale.advanced.reset }}
              </Button>
              <SaveHistory
                v-if="saveButton !== false"
                :terms="terms"
                :target="target"
                :request="request || context.saveRequest"
              />
              <History
                :target="target"
                :request="historyRequest || context.historyRequest"
                :delete-request="deleteRequest || context.deleteRequest"
                :delete-key="deleteKey || context.deleteKey"
                @click="searchSubmit"
                @itemClick="historyItemClick"
              />
            </div>
            <Button
              type="link"
              class="more-btn"
              @click="expandChange"
            >
              <span class="more-text">{{ contextLocale.advanced.more }}</span>
              <AIcon
                type="DoubleRightOutlined"
                :class="['more-icon', expand ? 'more-up' : 'more-down']"
              />
            </Button>
          </slot>
        </div>
      </div>
      <!--  简单模式  -->
      <div
        v-else-if="terms.terms.length"
        class="JSearch-content single big pack-up"
      >
        <div class="JSearch-items">
          <div class="left">
            <SearchGroup
              :items="terms.terms.slice(0, 1)"
              :start="1"
              :expand="false"
            />
          </div>
        </div>
        <div class="JSearch-footer">
          <div class="JSearch-footer--btns">
            <FormItemRest>
              <Button @click="reset">
                {{ contextLocale.advanced.reset }}
              </Button>
              <Button
                html-type="submit"
                type="primary"
              >
                {{ contextLocale.advanced.search }}
              </Button>
            </FormItemRest>
          </div>
        </div>
      </div>
    </div>
  </Form>
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import SearchItem from '../Item.vue'
import type { SearchItemData } from '../typing'
import { typeOptions } from '../setting'
import SaveHistory from './SaveHistory.vue'
import History from './History.vue'
import { Select, Button, Form, FormItemRest } from 'ant-design-vue'
import AIcon from '../../Icon'
import { advancedSearchProps } from './props'
import { useAdvancedSearch } from './useAdvancedSearch'
defineOptions({
  name: 'JAdvancedSearch',
  inheritAttrs: false
})

const [DefineSearchGroup, SearchGroup] = createReusableTemplate<{
  items: SearchItemData[]
  start: number
  expand: boolean
}>()

const props = defineProps(advancedSearchProps)
const emit = defineEmits(['search', 'reset'])

const {
  terms,
  hashId,
  attrs,
  expand,
  compatible,
  screenSize,
  layout,
  context,
  contextLocale,
  expandChange,
  searchSubmit,
  historyItemClick,
  handleDefaultValues,
  reset
} = useAdvancedSearch(props, emit)

defineExpose({
  setValues: handleDefaultValues,
  reset
})
</script>
