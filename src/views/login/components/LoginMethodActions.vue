<template>
  <div v-if="methods.length" class="login-method-actions">
    <div class="method-title">{{ title }}</div>
    <div class="method-list" :data-layout="layoutMode">
      <button
        v-for="method in visibleMethods"
        :key="method.key"
        type="button"
        class="method-button"
        :title="method.label"
        :aria-label="method.label"
        @click="$emit('change', method.key)"
      >
        <img :src="method.image" alt="" class="method-icon" />
        <span class="method-label">{{ formatLabel(method.label) }}</span>
      </button>

      <Popover
        v-if="remainingMethods.length"
        v-model:open="moreOpen"
        trigger="click"
        placement="topRight"
        overlay-class-name="login-more-methods-popover"
      >
        <button
          type="button"
          class="method-button more-button"
          :title="moreLabel"
          :aria-label="moreLabel"
          :aria-expanded="moreOpen"
        >
          <AIcon type="EllipsisOutlined" />
        </button>
        <template #content>
          <div
            class="more-method-list"
            :class="{ 'more-method-list--grid': remainingMethods.length > 4 }"
            :aria-label="moreLabel"
          >
            <button
              v-for="method in remainingMethods"
              :key="method.key"
              type="button"
              class="more-method-item"
              @click="selectMore(method.key)"
            >
              <img :src="method.image" alt="" />
              <span>{{ method.label }}</span>
            </button>
          </div>
        </template>
      </Popover>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Popover } from 'ant-design-vue'
import i18n from '@jetlinks-web-core/locales'

const t = i18n.global.t

const props = defineProps<{
  title: string
  moreLabel: string
  methods: Array<{
    key: string
    label: string
    image: string
  }>
}>()

const emit = defineEmits<{
  (e: 'change', key: string): void
}>()

const moreOpen = ref(false)

/**
 * 居中自适应策略：
 * - 1 项：通栏居中次按钮（与上方深墨主按钮等宽齐平）
 * - 2 项：1:1 双列等宽
 * - 3 项：1:1:1 三列等宽
 * - ≥4 项：前 3 项平铺 + 第 4 格「更多」浮层菜单
 */
const visibleMethods = computed(() => props.methods.slice(0, 3))
const remainingMethods = computed(() => props.methods.slice(visibleMethods.value.length))

const layoutMode = computed(() => {
  if (remainingMethods.value.length > 0) return 'more'
  return String(visibleMethods.value.length)
})

const formatLabel = (label: string) => {
  if (props.methods.length === 1) {
    return t('Login.useMethodAction', { name: label })
  }
  return label
}

const selectMore = (key: string) => {
  moreOpen.value = false
  emit('change', key)
}
</script>

<style scoped lang="less">
.login-method-actions {
  margin-top: 1.375rem;
}

.method-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: var(--shell-ink-muted, #8f959e);
  font-size: 0.75rem;
  line-height: 1.4;

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--shell-divider, #eff0f1);
  }
}

.method-list {
  display: grid;
  gap: 0.5rem;
  margin-top: 0.875rem;

  &[data-layout="1"] {
    grid-template-columns: minmax(0, 1fr);
  }

  &[data-layout="2"] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  &[data-layout="3"] {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  &[data-layout="more"] {
    grid-template-columns: repeat(3, minmax(0, 1fr)) 2.5rem;
  }
}

.method-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4375rem;
  min-width: 0;
  height: 2.5rem;
  padding: 0 0.75rem;
  border: 0;
  border-radius: var(--shell-radius-inner, 0.75rem);
  background: var(--shell-canvas, #f5f6f7);
  color: var(--shell-ink-2, #4e5969);
  font-size: 0.8125rem;
  font-weight: 500;
  line-height: 1.25;
  cursor: pointer;
  transition:
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 120ms cubic-bezier(0.23, 1, 0.32, 1);

  &:hover {
    background: var(--shell-control-hover, #e5e6eb);
    color: var(--shell-ink-1, #1f2329);
  }

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid var(--jet-theme-primary, #1677ff);
    outline-offset: 2px;
  }
}

.method-icon {
  display: block;
  width: 1.125rem;
  height: 1.125rem;
  flex: none;
  object-fit: contain;
}

.method-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.more-button {
  width: 2.5rem;
  padding: 0;
  font-size: 1.125rem;
}

.more-method-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-width: 11.5rem;
  max-width: calc(100vw - 2rem);
  max-height: min(18rem, 50vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 0.125rem;

  &--grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: min(22rem, calc(100vw - 2rem));
  }
}

.more-method-item {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  min-height: 2.375rem;
  padding: 0.375rem 0.625rem;
  border: 0;
  border-radius: 0.625rem;
  background: transparent;
  color: var(--shell-ink-1, #1f2329);
  font-size: 0.8125rem;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms cubic-bezier(0.23, 1, 0.32, 1);

  &:hover {
    background: var(--shell-canvas, #f5f6f7);
  }

  &:focus-visible {
    outline: 2px solid var(--jet-theme-primary, #1677ff);
    outline-offset: -2px;
  }

  img {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
    object-fit: contain;
  }

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .method-button,
  .more-method-item {
    transition-duration: 0.01ms !important;
  }
}
</style>

<style lang="less">
.login-more-methods-popover {
  .ant-popover-inner {
    padding: 0.375rem;
    border-radius: 1rem;
    box-shadow: var(--shadow-shell-menu, 0 10px 30px rgb(40 35 66 / 0.14));
  }
}
</style>
