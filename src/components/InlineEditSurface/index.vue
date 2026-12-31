<template>
  <span ref="root" v-bind="$attrs" class="inline-edit-surface__anchor" :class="{ 'inline-edit-surface--static': !$slots.display, 'inline-edit-surface--adjacent': ['adjacent', 'expand', 'cover'].includes(options?.placement || '') }">
    <span v-if="$slots.display" class="inline-edit-surface__display" :class="{ 'is-hidden': hideDisplay() }" :inert="hideDisplay() || undefined" :aria-hidden="hideDisplay() || undefined"><slot name="display" :content-id="contentId" /></span>
  </span>
    <Teleport :to="teleportTarget" :disabled="!$slots.display || options?.placement === 'expand'">
      <div :id="contentId" ref="layer" v-show="active() || !$slots.display" class="inline-edit-surface__layer" :class="[{ 'is-active':active(), 'is-ready':ready, 'is-floating':active() && floating, 'is-adjacent':options?.placement === 'adjacent', 'is-expanded':options?.placement === 'expand', 'is-cover':options?.placement === 'cover', 'is-popover':options?.placement === 'popover' }, layerClass]" :style="active() ? style : undefined" :inert="active() && !ready || undefined" :aria-hidden="active() && !ready || undefined" role="group" :aria-label="label" tabindex="-1">
        <div ref="content" class="inline-edit-surface__content"><slot :ready="!active() || ready" /></div>
      </div>
    </Teleport>
</template>
<script setup lang="ts">
import { computed, ref, useId, useSlots } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useInlineEditSurface } from './useInlineEditSurface'
import type { InlineEditSurfaceOptions } from './types'
defineOptions({ inheritAttrs:false })
const props = withDefaults(defineProps<{ open?: boolean; label?: string; options?: InlineEditSurfaceOptions; layerClass?: string | Record<string, boolean> | Array<string | Record<string, boolean>> }>(), { open:false })
const slots = useSlots(), contentId = `inline-edit-surface-${useId()}`
const root = ref<HTMLElement>(), layer = ref<HTMLElement>(), content = ref<HTMLElement>()
const teleportTarget=ref<string|Element>('body')
useEventListener(computed(()=>root.value?.ownerDocument),'fullscreenchange',()=>{teleportTarget.value=root.value?.ownerDocument.fullscreenElement||'body'})
const active = () => props.open && !!slots.display
const hideDisplay = () => active() && !['adjacent', 'expand','popover'].includes(props.options?.placement || '')
const { floating, ready, style } = useInlineEditSurface({ open:active, hasDisplay:() => !!slots.display, options:() => props.options, root, layer, content })
defineExpose({ element:layer, ready })
</script>
<style scoped>
.inline-edit-surface__anchor,.inline-edit-surface__display { display:inline-flex; align-items:center; min-width:0; max-width:100%; }
.inline-edit-surface__display.is-hidden { opacity:0; pointer-events:none; }
.inline-edit-surface--adjacent,.inline-edit-surface--adjacent > .inline-edit-surface__display { display:block; width:100%; }
.inline-edit-surface--static { display:none; }
.inline-edit-surface__layer:not(.is-active),.inline-edit-surface__layer:not(.is-active) > .inline-edit-surface__content { display:contents; }
.inline-edit-surface__layer.is-active { position:fixed; z-index:1000; box-sizing:border-box; max-height:calc(100vh - 32px); overflow:auto; opacity:0; pointer-events:none; background:var(--jet-theme-bg-container); }
.inline-edit-surface__layer.is-ready { opacity:1; pointer-events:auto; }
.inline-edit-surface__layer.is-floating { padding:8px; border:1px solid var(--line); border-radius:var(--r-2); box-shadow:var(--shadow-2,0 4px 16px rgb(0 0 0 / 12%)); }
.inline-edit-surface__layer.is-active > .inline-edit-surface__content { width:max-content; max-width:calc(100vw - 52px); }
.inline-edit-surface__layer.is-adjacent { padding:0; }
.inline-edit-surface__layer.is-adjacent > .inline-edit-surface__content { width:100%; max-width:100%; }
.inline-edit-surface__layer.is-cover {
  padding: 0;
  border: 1px solid var(--line-strong, #e2e2e2);
  border-radius: var(--r-5, 12px);
  background: var(--bg, #ffffff);
  box-shadow: var(--shadow-shell-menu, 0 12px 32px rgb(0 0 0 / 0.10), 0 2px 6px rgb(0 0 0 / 0.04));
  overscroll-behavior: contain;
}

.inline-edit-surface__layer.is-cover.is-readonly-cover {
  border-color: var(--line-strong, #e2e2e2);
}

.inline-edit-surface__layer.is-cover.is-error-cover {
  border-color: var(--error, #b91c1c);
  box-shadow:
    var(--shadow-shell-menu, 0 12px 32px rgb(0 0 0 / 0.10), 0 2px 6px rgb(0 0 0 / 0.04)),
    0 0 0 2px var(--error-bg, #fef2f2);
}

.inline-edit-surface__layer.is-cover > .inline-edit-surface__content {
  width: 100%;
  max-width: 100%;
}

.inline-edit-surface__layer.is-popover {
  padding: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--line-strong, #e2e2e2);
  border-radius: var(--r-5, 12px);
  background: var(--bg, #ffffff);
  box-shadow: var(--shadow-shell-menu, 0 12px 32px rgb(0 0 0 / 0.10), 0 2px 6px rgb(0 0 0 / 0.04));
  overflow: hidden;
}
.inline-edit-surface__layer.is-popover > .inline-edit-surface__content {display:flex;flex-direction:column;min-height:0;width:auto;max-width:100%;max-height:inherit}
.inline-edit-surface__layer.is-expanded.is-active { position:relative; z-index:auto; width:100%; max-height:none; overflow:visible; background:inherit; }
.inline-edit-surface__layer.is-expanded > .inline-edit-surface__content { width:100%; max-width:100%; }
</style>
<style src="../Editable/inline-edit.css" />
