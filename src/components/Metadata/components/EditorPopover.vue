<template>
  <InlineEditSurface ref="surface" style="display:grid;width:100%" :open="!!navigation.current.value" :label="navigation.current.value?.label()" :options="{placement:'popover',anchor:()=>navigation.anchor.value,autofocus:false}">
    <template #display><span ref="display" class="metadata-editor-display"><slot /></span></template>
    <div ref="frame" class="metadata-editor-popover" :style="{height:frameHeight?`${frameHeight}px`:undefined}" :class="{'has-parent':parents.length}" role="dialog" :aria-label="navigation.current.value?.label()" @keydown="emit('keydown',$event)">
      <nav v-if="parent" class="metadata-editor-parents" :aria-label="t('Metadata.editor.path')"><button v-for="entry in parents.slice(-2)" :key="entry.id" type="button" class="metadata-editor-parent" :aria-label="t('Metadata.editor.backTo',{name:entry.label()})" :title="t('Metadata.editor.backTo',{name:entry.label()})" @click="navigation.returnTo(entry)"><AIcon type="LeftOutlined" /><span>{{ entry.label() }}</span></button></nav>
      <div class="metadata-editor-page">
      <header class="metadata-editor-heading">
        <button v-if="parent" type="button" class="metadata-editor-back" :aria-label="t('Metadata.editor.backTo',{name:parent.label()})" :title="t('Metadata.editor.backTo',{name:parent.label()})" @click="navigation.returnTo(parent)"><AIcon type="LeftOutlined" /><span>{{ parent.label() }}</span></button>
        <strong :title="context"><template v-if="!parent">{{ context }}<small v-if="context"> / </small></template>{{ navigation.layer.value?.label() }}</strong>
        <button type="button" class="metadata-editor-icon" :aria-label="t('Metadata.editor.close')" @click="navigation.close()"><AIcon type="CloseOutlined" /></button>
      </header>
      <EditorPath :entries="navigation.layers.value" @navigate="navigation.returnTo($event)" />
      <div class="metadata-editor-pages"><section :ref="navigation.target" class="metadata-editor-stage" :class="{'is-back':navigation.direction.value==='back'}" /></div>
      <footer class="metadata-editor-footer"><a-tooltip :title="t('Metadata.editor.draft')"><button type="button" class="metadata-editor-icon" :aria-label="t('Metadata.editor.draft')"><AIcon type="InfoCircleOutlined" /></button></a-tooltip><a-button type="text" :loading="navigation.busy.value" @click="navigation.finish">{{ t(parents.length?'Metadata.editor.doneBack':'Metadata.editor.doneRoot') }}</a-button></footer>
      </div>
    </div>
  </InlineEditSurface>
</template>
<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import InlineEditSurface, { useEditorDismiss } from '@jetlinks-web-core/components/InlineEditSurface'
import { METADATA_EDITOR_NAVIGATION } from './editorNavigation'
import EditorPath from './EditorPath.vue'
defineProps<{context?:string}>()
const emit=defineEmits<{keydown:[event:KeyboardEvent]}>()
const navigation=inject(METADATA_EDITOR_NAVIGATION)!
const {t}=useI18n(),surface=ref<InstanceType<typeof InlineEditSurface>>(),display=ref<HTMLElement>()
const frame=ref<HTMLElement>(),frameHeight=ref<number>()
const parents=computed(()=>navigation.layers.value.slice(0,-1)),parent=computed(()=>parents.value.at(-1)),panel=computed(()=>surface.value?.element)
watch(navigation.layer,(next,previous)=>{if(!next)frameHeight.value=undefined;else if(previous&&!frameHeight.value){const height=frame.value?.getBoundingClientRect().height;if(height)frameHeight.value=height}},{flush:'sync'})
watch(()=>surface.value?.ready,ready=>{if(ready)navigation.focus()},{flush:'post'})
useEditorDismiss({active:computed(()=>!!navigation.current.value),panel,anchor:()=>navigation.anchor.value||display.value,trigger:()=>navigation.anchor.value,dismiss:restoreFocus=>{if(restoreFocus&&navigation.path.value.length>1)navigation.back();else navigation.close(restoreFocus)}})
</script>
<style scoped lang="less">
.metadata-editor-display {
  display: block;
  min-width: 0;
  width: 100%;
}

.metadata-editor-popover {
  container: metadata-stack / inline-size;
  display: flex;
  width: min(560px, calc(100vw - 32px));
  max-height: inherit;
  min-height: 0;
  color: var(--text-color);
  font-size: var(--fs-14);
  line-height: 22px;
}

.metadata-editor-page {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
  background: var(--bg);
}

.has-parent .metadata-editor-page {
  box-shadow: -4px 0 8px -4px rgb(0 0 0 / 0.14);
}

.metadata-editor-parents {
  display: flex;
  flex: none;
  align-self: stretch;
  background: var(--bg-subtle);
  border-inline-end: 1px solid var(--line);
}

.metadata-editor-parent {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: 28px;
  min-height: 0;
  padding: 12px 0;
  border: 0;
  background: none;
  color: var(--text-color-secondary);
  font: inherit;
  font-size: var(--fs-12);
  line-height: 20px;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.metadata-editor-parent:not(:last-child) {
  color: var(--text-color-muted);
  background: var(--bg-control);
}

.metadata-editor-parent > .anticon {
  flex: none;
  font-size: var(--fs-12);
}

.metadata-editor-parent > span {
  min-height: 0;
  overflow: hidden;
  writing-mode: vertical-rl;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metadata-editor-parent:hover {
  background: var(--bg-hover);
  color: var(--text-color);
}

.metadata-editor-parent:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

@container metadata-stack (max-width: 400px) {
  .metadata-editor-parent:not(:last-child) {
    display: none;
  }
}

.metadata-editor-heading {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  min-height: 44px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--line);
}

.metadata-editor-heading strong {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metadata-editor-heading small {
  font-size: var(--fs-12);
  font-weight: 400;
  color: var(--text-color-muted);
}

.metadata-editor-back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  max-width: 45%;
  min-width: 28px;
  min-height: 28px;
  margin-inline-end: 6px;
  padding: 0 6px;
  border: 0;
  border-radius: var(--r-2);
  background: none;
  color: var(--text-color-secondary);
  font: inherit;
  font-size: var(--fs-12);
  line-height: 20px;
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.metadata-editor-back > span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metadata-editor-back > .anticon {
  flex: none;
  font-size: var(--fs-12);
}

.metadata-editor-back:hover {
  color: var(--text-color);
  background: var(--bg-control);
}

.metadata-editor-back:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 1px;
}

.metadata-editor-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--r-pill);
  background: none;
  color: var(--text-color-secondary);
  font-size: var(--fs-13);
  cursor: pointer;
  transition:
    background-color var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
}

.metadata-editor-icon:hover {
  background: var(--bg-control);
  color: var(--text-color);
}

.metadata-editor-pages {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.metadata-editor-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 12px 14px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  --metadata-layer-enter: 100%;
  --metadata-layer-leave: -24%;
  --metadata-layer-enter-z: 2;
  --metadata-layer-leave-z: 1;
}

.metadata-editor-stage.is-back {
  --metadata-layer-enter: -24%;
  --metadata-layer-leave: 100%;
  --metadata-layer-enter-z: 1;
  --metadata-layer-leave-z: 2;
}

.metadata-editor-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: none;
  padding: 8px 14px;
  border-top: 1px solid var(--line);
  background: var(--bg-subtle);
}

.metadata-editor-footer > span {
  flex: 1;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
}

.metadata-editor-footer :deep(.ant-btn) {
  height: 28px;
  padding: 0 12px;
  border-radius: var(--r-pill);
  font-size: var(--fs-13);
}

.metadata-editor-footer > .ant-tooltip-open,
.metadata-editor-footer > .metadata-editor-icon {
  margin-inline-end: auto;
}

/* 弹层内同步统一圆角边框输入控件 */
.metadata-editor-stage :deep(.editable-field) {
  --editable-field-height: 32px;
  font-size: var(--fs-13);
}

.metadata-editor-stage :deep(.inline-edit-trigger),
.metadata-editor-stage :deep(.inline-edit-surface) {
  border-radius: var(--r-3);
  background: var(--bg-subtle);
  box-shadow: inset 0 0 0 1px var(--line-strong);
  transition:
    background-color var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out);
}

.metadata-editor-stage :deep(.inline-edit-surface:hover:not([aria-disabled='true'])),
.metadata-editor-stage :deep(.inline-edit-trigger:is(:hover, :focus-visible):not(:disabled):not([aria-disabled='true'])) {
  background: var(--bg);
  box-shadow: inset 0 0 0 1px var(--shell-control-border-hover);
}

.metadata-editor-stage :deep(.inline-edit-surface:focus-within:not([aria-disabled='true'])) {
  background: var(--bg);
  box-shadow: inset 0 0 0 1px var(--primary-color), var(--shell-input-focus-ring);
}

.metadata-editor-stage :deep(.editable-field__control .ant-input-number-input) {
  padding-inline-start: 10px;
  border-radius: var(--r-3);
  background: transparent;
}

.metadata-editor-stage :deep(.editable-field__control .ant-input),
.metadata-editor-stage :deep(.input-editable__control .ant-input) {
  padding-inline: 10px;
  border-radius: var(--r-3);
  background: transparent;
}

.metadata-editor-stage :deep(.editable-field__control .ant-select.ant-select-single .ant-select-selector) {
  padding-inline: 10px;
  border-radius: var(--r-3);
  background: transparent;
}
</style>
