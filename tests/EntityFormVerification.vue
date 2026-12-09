<script setup lang="ts">
import { Alert, Button, Select, Space, Spin } from 'ant-design-vue'
import { EntityFormExtensions } from '../src/entity-form'
import { useEntityFormVerification } from './fixtures/useEntityFormVerification'
const { id, role, loading, error, saved, lastPatch, bindings, values, access, load, submit, addField, editor } = useEntityFormVerification()
</script>
<template>
  <main class="verification">
    <h1>组织扩展字段验证</h1>
    <Space wrap class="controls">
      <Select v-model:value="id" aria-label="当前组织" style="min-width:180px" :options="[{ value: 'organization-a', label: '示例组织 A' }, { value: 'organization-b', label: '示例组织 B' }]" />
      <Select v-model:value="role" aria-label="访问身份" style="min-width:120px" :options="[{ value: 'admin', label: '可维护' }, { value: 'reader', label: '只读' }]" />
      <Button @click="load">刷新资料</Button><Button :disabled="role !== 'admin'" @click="id = ''">新建组织</Button>
      <Button :disabled="role !== 'admin'" @click="addField">新增动态字段</Button>
      <Button @click="editor(false)">移除编辑器</Button><Button @click="editor(true)">恢复编辑器</Button>
    </Space>
    <Alert v-if="error" :message="error" type="error" show-icon />
    <Alert v-if="saved" :message="saved" type="success" show-icon />
    <Spin :spinning="loading">
      <EntityFormExtensions v-if="bindings.length" :key="JSON.stringify([id, role])" point="entity:org:information" :mode="id ? 'update' : 'create'"
        :bindings="bindings" :values="values" :access="access" :submit="submit" />
    </Spin>
    <details><summary>本次真实提交</summary><pre>{{ JSON.stringify(lastPatch, null, 2) }}</pre></details>
  </main>
</template>
<style scoped>
.verification { max-width:1000px; margin:32px auto; padding:0 24px 40px; }
h1 { font-size:24px; margin-bottom:24px; }
.controls { margin-bottom:24px; }
details { margin-top:24px; } pre { white-space:pre-wrap; }
@media (max-width:600px) { .verification { margin-top:16px; padding:0 16px 24px; } }
</style>
