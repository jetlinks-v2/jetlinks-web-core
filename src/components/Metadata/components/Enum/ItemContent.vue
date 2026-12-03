<template>
  <div class="metadata-enum-editor" :class="{'is-inline':inline}">
    <VirtualTable v-if="rows.length" ref="table" :data-source="rows" :columns="columns" :pagination="false" :row-key="rowKey" size="small" :scroll="{y:200,x:204}" :virtual="{itemHeight:36,threshold:20}">
      <template #bodyCell="{column,record,index}">
        <template v-if="column.key==='value' || column.key==='text'">
          <a-form-item :validate-status="errors.get(record)?.[column.key]?'error':undefined" :help="errors.get(record)?.[column.key]" class="enum-cell">
            <InputEditable v-if="inline" mode="form" :value="String(record[column.key] ?? '')" trigger="text" size="small" :max-length="64" :label="t(`Metadata.enum.${column.key}`)" :placeholder="t(`Metadata.enum.${column.key}`)" :text-style="{width:'100%','--input-editable-height':'28px'}" @update:value="record[column.key]=$event;change(record)" />
            <a-input v-else v-model:value="record[column.key]" @change="change(record)" />
          </a-form-item>
        </template>
        <a-button v-else type="text" danger :aria-label="t('Metadata.enum.remove')" @click="rows.splice(index,1);change()"><template #icon><AIcon type="DeleteOutlined" /></template></a-button>
      </template>
    </VirtualTable>
    <a-button type="text" class="enum-table-add" @click="rows.push({value:undefined,text:undefined});change()"><template #icon><AIcon type="PlusOutlined" /></template>{{ t('Enum.ItemContent.497554-0') }}</a-button>
  </div>
</template>
<script setup lang="ts">
import {computed, nextTick, ref, toRaw, watch} from 'vue'
import {Form} from 'ant-design-vue'
import {useI18n} from 'vue-i18n'
import {cloneDeep,isEqual} from 'lodash-es'
import Schema from 'async-validator'
import VirtualTable from '@jetlinks-web-core/components/VirtualTable'
import InputEditable from '@jetlinks-web-core/components/Editable/InputEditable.vue'
import {enumElementRules} from '../../validation'
type Element = {value:unknown; text?:string; [key:string]:unknown}
const props=withDefaults(defineProps<{value?:Element[];inline?:boolean}>(),{value:()=>[],inline:false})
const emit=defineEmits<{'update:value':[value:Element[]];change:[value:Element[]]}>()
const {t}=useI18n(),form=Form.useInjectFormItemContext(),rows=ref<Element[]>(cloneDeep(props.value)),table=ref<{scrollToIndex:(index:number)=>void}>()
const errors=ref(new Map<Element,Record<string,string>>()),keys=new WeakMap<object,number>();let key=0
function rowKey(row:Element){const raw=toRaw(row);if(!keys.has(raw))keys.set(raw,++key);return keys.get(raw)!}
const columns=computed(()=>[{key:'value',dataIndex:'value',title:t('Metadata.enum.value')},{key:'text',dataIndex:'text',title:t('Metadata.enum.text'),width:props.inline?undefined:150},{key:'action',width:40,title:''}])
function change(row?:Element){if(row)errors.value.delete(row);const value=cloneDeep(rows.value);emit('update:value',value);emit('change',value);form.onFieldChange()}
watch(()=>props.value,value=>{if(!isEqual(value,rows.value)){rows.value=cloneDeep(value);errors.value.clear()}},{deep:true})
async function validate(){
  errors.value.clear()
  for(let index=0;index<rows.value.length;index++){
    const row=rows.value[index]
    try{await new Schema(enumElementRules(()=>rows.value,t,row)).validate(row)}
    catch(error){const details=(error as {errors?:Array<{field:string;message:string}>}).errors||[];errors.value.set(row,Object.fromEntries(details.map(item=>[item.field,item.message])));table.value?.scrollToIndex(index);await nextTick();throw error}
  }
  return cloneDeep(rows.value)
}
defineExpose({validate})
</script>
<style scoped>
.metadata-enum-editor {min-width:0;max-width:100%;overflow-x:auto}
.metadata-enum-editor :deep(.ant-table) {font-size:12px}
.enum-cell {margin:0;min-width:48px}
.enum-cell :deep(.ant-form-item-control-input) {min-height:28px}
.enum-table-add {height:28px;padding-inline:8px;font-size:12px}
</style>
