<template>
  <Tooltip
    v-if="tooltipEnabled"
    placement="top"
    v-bind="tooltipBindings"
    :open="tooltipOpen"
    @open-change="handleTooltipOpenChange"
  >
    <template v-if="hasCustomTooltipSlot" #title>
      <slot name="tooltip" />
    </template>
    <template v-else-if="resolvedTooltipTitle" #title>
      {{ resolvedTooltipTitle }}
    </template>
    <component
      :is="tagName"
      v-bind="triggerAttrs"
      :class="triggerClasses"
      :style="triggerStyle"
      @click="handleClick"
      @mouseenter="handlePointerEnter"
      @focus="handlePointerEnter"
    >
      <span ref="labelRef" class="jl-entity-name-link__label">
        <slot>{{ text }}</slot>
      </span>
    </component>
  </Tooltip>

  <component
    :is="tagName"
    v-else
    v-bind="triggerAttrs"
    :class="triggerClasses"
    :style="triggerStyle"
    @click="handleClick"
  >
    <span ref="labelRef" class="jl-entity-name-link__label">
      <slot>{{ text }}</slot>
    </span>
  </component>
</template>

<script setup lang="ts">
import { Tooltip } from 'ant-design-vue'
import type { TooltipProps } from 'ant-design-vue'
import { computed, ref, useAttrs, useSlots } from 'vue'

defineOptions({
  name: 'JEntityNameLink',
  inheritAttrs: false,
})

export interface EntityNameLinkProps {
  /** 实体主名称文案；传入默认插槽时以插槽内容为主 */
  text?: string
  /** 悬停提示：true 时仅在文本溢出截断时自动提示；传字符串或 TooltipProps 时始终按配置提示；false 关闭 */
  tooltip?: boolean | string | Partial<TooltipProps>
  /** 是否可点击下钻；false 时退化为普通名称文本，不渲染交互与下划线 */
  clickable?: boolean
  /** 禁用态 */
  disabled?: boolean
  /** 链接地址；提供后渲染为原生 <a>，否则渲染为 <button type="button"> */
  href?: string
  /** 链接打开方式 */
  target?: string
  /** 链接 rel 属性；target="_blank" 且未显式传入时默认补 noopener noreferrer */
  rel?: string
  /** 下划线触发范围：self 仅悬停/聚焦名称自身触发（默认）；group 允许所在行/容器悬停时联动触发 */
  underlineOn?: 'self' | 'group'
  /** 可选字重覆盖，默认 500 */
  weight?: number | string
}

const props = withDefaults(defineProps<EntityNameLinkProps>(), {
  text: undefined,
  tooltip: true,
  clickable: true,
  disabled: false,
  href: undefined,
  target: undefined,
  rel: undefined,
  underlineOn: 'self',
  weight: undefined,
})

const emit = defineEmits<{
  (event: 'click', e: MouseEvent): void
}>()

const attrs = useAttrs()
const slots = useSlots()
const labelRef = ref<HTMLElement>()
const overflowed = ref(false)
const hoveredOpen = ref(false)

const isInteractive = computed(() => props.clickable && !props.disabled)
const tagName = computed(() => {
  if (!props.clickable) return 'span'
  if (props.href && !props.disabled) return 'a'
  return 'button'
})

const hasCustomTooltipSlot = computed(() => Boolean(slots.tooltip))
const isAutoOverflowTooltip = computed(() => props.tooltip === true && !hasCustomTooltipSlot.value)

const tooltipEnabled = computed(() => props.tooltip !== false || hasCustomTooltipSlot.value)

const tooltipBindings = computed(() => {
  if (typeof props.tooltip === 'object' && props.tooltip !== null) {
    return props.tooltip
  }
  return {}
})

const resolvedTooltipTitle = computed(() => {
  if (typeof props.tooltip === 'string') return props.tooltip
  if (typeof props.tooltip === 'object' && props.tooltip !== null && 'title' in props.tooltip) {
    return undefined
  }
  if (props.text) return props.text
  return labelRef.value?.textContent?.trim() || undefined
})

const tooltipOpen = computed(() => {
  if (typeof props.tooltip === 'object' && props.tooltip !== null && props.tooltip.open !== undefined) {
    return props.tooltip.open
  }
  if (isAutoOverflowTooltip.value) {
    return hoveredOpen.value && overflowed.value && Boolean(resolvedTooltipTitle.value)
  }
  return undefined
})

const triggerClasses = computed(() => [
  'jl-entity-name-link',
  `jl-entity-name-link--trigger-${props.underlineOn}`,
  {
    'is-disabled': props.disabled,
    'is-static': !props.clickable,
  },
  attrs.class,
])

const triggerStyle = computed(() => {
  const customStyle = props.weight !== undefined
    ? { '--jl-entity-name-weight': String(props.weight) }
    : undefined
  return [customStyle, attrs.style]
})

const triggerAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  if (tagName.value === 'button') {
    return {
      type: 'button',
      disabled: props.disabled || undefined,
      ...rest,
    }
  }
  if (tagName.value === 'a') {
    const resolvedRel = props.rel ?? (props.target === '_blank' ? 'noopener noreferrer' : undefined)
    return {
      href: props.href,
      target: props.target,
      rel: resolvedRel,
      ...rest,
    }
  }
  return {
    'aria-disabled': props.disabled ? 'true' : undefined,
    ...rest,
  }
})

function measureOverflow() {
  const el = labelRef.value
  if (!el) {
    overflowed.value = false
    return
  }
  overflowed.value = el.scrollWidth > el.clientWidth + 0.5
}

function handlePointerEnter() {
  if (isAutoOverflowTooltip.value) {
    measureOverflow()
  }
}

function handleTooltipOpenChange(nextOpen: boolean) {
  if (isAutoOverflowTooltip.value && nextOpen) {
    measureOverflow()
  }
  hoveredOpen.value = nextOpen
}

function handleClick(event: MouseEvent) {
  if (!isInteractive.value) {
    event.preventDefault()
    return
  }
  emit('click', event)
}
</script>

<style scoped>
.jl-entity-name-link {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-width: 0;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  color: var(--shell-ink-1, var(--jet-theme-text, inherit));
  font: inherit;
  font-weight: var(--jl-entity-name-weight, 500);
  line-height: 1.4;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
  vertical-align: baseline;
  -webkit-tap-highlight-color: transparent;
}

.jl-entity-name-link:is(:hover, :focus-visible, :active) {
  color: var(--shell-ink-1, var(--jet-theme-text, inherit));
  text-decoration: none;
}

.jl-entity-name-link.is-static {
  cursor: default;
}

.jl-entity-name-link.is-disabled,
.jl-entity-name-link:disabled {
  color: var(--shell-ink-muted, var(--jet-theme-text-disabled));
  cursor: not-allowed;
}

.jl-entity-name-link:focus-visible {
  outline: 2px solid var(--shell-input-focus-border, var(--primary-color, #111113));
  outline-offset: 2px;
  border-radius: var(--r-1);
}

.jl-entity-name-link__label {
  position: relative;
  display: inline-block;
  max-width: 100%;
  min-width: 0;
  padding-bottom: 1px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.jl-entity-name-link__label::after {
  content: '';
  position: absolute;
  inset-inline: 0;
  bottom: 0;
  height: 1.25px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 220ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1));
  pointer-events: none;
}

.jl-entity-name-link:not(:disabled):not(.is-disabled):not(.is-static):is(:hover, :focus-visible)
  .jl-entity-name-link__label::after {
  transform: scaleX(1);
}

:where(.jl-entity-name-link-group:hover, .ant-table-row:hover, .ant-table-cell-row-hover)
  .jl-entity-name-link--trigger-group:not(:disabled):not(.is-disabled):not(.is-static)
  .jl-entity-name-link__label::after {
  transform: scaleX(1);
}

@media (prefers-reduced-motion: reduce) {
  .jl-entity-name-link__label::after {
    transition: none;
  }
}
</style>
