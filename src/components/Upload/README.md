# Upload 使用说明

文件列表用 FileUpload，单图用 ImageUpload。ProUpload 保留旧 modelValue 协议。独立 Cropper 与图片弹层共用 [useCropUpload](useCropUpload.ts)，关闭或卸载后不接收迟到结果。各入口的类型和示例见 [API](API.md)。

`FileUpload` 从 `@jetlinks-web-core/components` 根入口具名导入，实际实现为 `Upload/File/index.vue`，不全局注册。`ProUpload` 与 `ImageUpload` 可具名导入，也保留原全局名。

`ProUpload` 的 `imageSource` 仅用于图片预览。由独立来源提供的完整地址可指定 `external`，替换为本项目上传的图片后按默认的 `platform` 读取。上传、裁剪和 `modelValue` 保持原契约。

#### 请求进度与取消

`createUploadCustomRequest({ url?, name?, idleTimeout? })` 沿用统一请求上下文和 multipart 字段，转发真实 `onUploadProgress`（`loaded / total / percent`），返回 `{ abort() }`。未设置 `idleTimeout` 时保留普通请求的总超时；长上传可按毫秒设置空闲期限，只有发送字节增加才续期，相同计数不能延长等待。空闲失败使用本地化 `UPLOAD_IDLE`，主动取消不再触发迟到的成功或失败回调。发送完成只表示文件传输完成，业务检查和正式生效由业务流程分别确认。

`FileUpload` 的 `publicAccess` 默认关闭；只有显式设为 `true` 时才发送 `options=publicAccess`。该设置只影响本次新上传文件，不修改已有文件的访问选项。

#### 巡检与工单图片上传

`useImageEvidenceUpload.ts` 为巡检任务和工单表单提供图片列表、上传和移除。支持 PNG、JPEG、WebP，单张最多 5 MiB。仅向表单回传上传成功的地址，`busy` 按增减量通知调用方，在上传中或仍有失败项时阻止提交。移除失败项、取消请求和关闭表单会释放对应计数。

#### 回显文件下载

- owning module 为 `jetlinks-web-core`：`Upload/File/index.vue` 通过 Ant Design Upload 的 `itemRender` 扩展列表操作，`File/useFileDownload.ts` 负责地址解析与下载。兼容回显 `UploadFile[]`、文件 ID 和刚上传完成的响应；上传后外层回写 ID 时保留原文件名和响应凭证。列表省略状态时按回显文件处理；上传中、失败、移除、业务失败响应或无法解析地址的文件不显示下载按钮。
- 优先采用列表 `url`、上传响应 `result.accessUrl`，再用 `result.id` 调用既有文件地址解析能力，保留 `others.accessKey`。下载只响应点击，不提前请求回显文件。同源地址沿用 `downloadFileByUrl`；跨源优先读取 Blob 保留显示文件名，读取被 CORS 或网络限制时使用带 `download` 的原生链接，由文件服务器的附件响应决定下载文件名，并在新窗口处理以保留当前表单。跨源请求期间同一文件禁止重复点击，明确 HTTP 错误提示下载失败。
- 上传、校验、移除、图片预览和文件 ID 回填契约保持原样。手工固件 `device-manager-ui/views/device/Firmware/Save/` 只保留拖拽区和文件列表，签名、大小及保存规则由业务适配层维护；不新增后端接口，不修改运营端 `ui/`。
- 验证（2026-10-29 交付复核）：真实 Vue 响应式下的定向检查覆盖列表／ID／上传响应、名称和凭证、不可下载状态、点击下载、跨源请求去重、HTTP 失败和原生链接回退、图片预览及移除；SFC 脚本／模板／样式与中英文资源检查通过。在 `jetlinks-web-core/` 执行 `node --max-old-space-size=8192 --max-semi-space-size=64 ../node_modules/vite/bin/vite.js build --outDir /tmp/codex-web-core-delivery-build-20261029 -- --module-name device-manager-ui` 通过（11,179 个模块，2 分 12 秒），保留既有资源路径、Rollup 配置、CSS 注释与包体积警告；`node --test tests/drawerShell.test.mjs` 回归通过（1/1），目标差异空白检查通过。
- 页面与文件：本地 `9200` 已确认固件表单无地址输入框、显示下载入口；移除后列表和下载入口消失、大小归零并触发校验、签名不变，取消后重新编辑恢复原数据。已有文件的直接请求返回 HTTP 200、3,506,305 字节，SHA256 与表单一致；携带当前页面 Origin 的请求返回 403，因此覆盖原生链接路径。内置浏览器自动化未捕获下载落盘事件，浏览器最终下载仍需人工验收；未上传或保存固件业务数据。
- 类型与 lint：工作区无独立 lint 脚本。完整模块类型检查在 `runtime-ui/` 执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/device-manager-ui/tsconfig.json`，仍被既有 `views/device/Product/ResourcePackage/index.vue:187` 和 `views/link/Certificate/type.d.ts:2` 两处 TS1005 阻断，修复后需重跑。公共组件与固件适配器使用真实 Vue／Ant Design 类型进行隔离严格检查（外部平台依赖采用类型替身），只报告组件原有 `minScale` 的 TS2353，与原始组件基线完全一致，没有新增诊断。

#### Props

| 参数 | 说明 | 类型 | 默认值 |
| --- | --- | --- | --- |
| `value` | ImageUpload 图片地址，使用 `v-model:value` 或 `value/update:value` | `string` | - |
| `value`（FileUpload） | 文件 ID 或 Ant Design UploadFile 列表，供 FileUpload 使用 | `string \| UploadFile[]` | - |
| `accept` | 文件选择器接受的后缀或 MIME 类型 | `string` | - |
| `types` | 允许的 MIME 类型数组 | `string[]` | 图片默认 jpeg/png |
| `size` | 单文件大小上限 MB | `number` | 2 |
| `maxCount` | 最大文件数 | `number` | 1 |
| `disabled` | 禁用 | `boolean` | false |
| `publicAccess` | 是否公开访问 | `boolean` | false |
| `isUpload` | 是否真正上传 | `boolean` | true |
| `drag` | FileUpload 开启拖拽区，保留点击选择 | `boolean` | false |
| `multiple` | FileUpload 文件选择器允许多选 | `boolean` | true |
| `btnText` | FileUpload 按钮或拖拽区标题 | `string` | 拖拽模式使用公共提示 |
| `beforeUpload` | FileUpload 通用校验通过后的业务校验，返回值沿用 Ant Design Upload | `UploadProps['beforeUpload']` | - |
| `customRequest` | FileUpload 自定义请求；未传时沿用 core 文件上传工具 | `UploadProps['customRequest']` | - |
| `listType` | 列表样式 | `text \| picture \| picture-card` | text |
| `bgImage` | 背景图 | `string` | - |
| `borderStyle` | 边框样式 | `CSSProperties` | - |

#### 事件

| 事件 | 说明 | 回调参数 |
| --- | --- | --- |
| `update:value` | 上传结果变化 | `(url \| fileList)` |
| `change` | 上传状态变化 | `(value)` |
| `remove` | 移除文件 | `(file)` |
| `uploadChange` | FileUpload 全过程状态，用于上传中禁用提交、失败后恢复等 | `(UploadChangeParam)` |
| `cropVisibleChange` | 裁剪弹窗变化（ImageUpload） | `(visible)` |

#### 用法

~~~vue
<script setup lang="ts">
import { ref } from 'vue'
import { FileUpload } from '@jetlinks-web-core/components'

const fileId = ref('')
const imageUrl = ref('')
</script>

<template>
  <FileUpload v-model:value="fileId" accept=".jar,.zip" drag :multiple="false" />
  <ImageUpload v-model:value="imageUrl" :size="5" />
</template>
~~~

#### Rules

- 上传请求、请求头和文件地址转换沿用 core 的统一上传工具。
- ImageUpload 的 `cropperProps` 透传公共裁剪参数；头像可配置 `{ fixed: true, fixedNumber: [1, 1] }`，继续通过 `update:value` 接收裁剪上传后的地址。
- ImageUpload 默认支持图片裁剪；File 上传使用 value 事件，ImageUpload 使用 `value/update:value`。
- 大小限制按 MB 校验，types 优先于 accept 的默认限制。
- FileUpload 的默认插槽可替换按钮或拖拽区内容。`value` 接收列表时保留调用方提供的文件名、地址与状态；上传成功的 `update:value` 仍返回文件 ID，移除时返回 `undefined`。`change` 保留上传完成时通知的契约；`isUpload=false` 时继续通过 `change` 返回原始文件。
- `accept` 用于选择器及拖放过滤；业务需要显式校验时提供 `beforeUpload`，可返回 `Upload.LIST_IGNORE` 拒绝文件并保留原列表。默认仍限制 2 MB，确实无前端大小上限的业务可传 `size=Infinity`。

#### 运行时协议包接入

运行时 `modules/device-manager-ui/views/link/Protocol/Save/index.vue` 通过同目录 `FileUpload.vue` 复用公共组件，`useProtocolFileUpload.ts` 适配协议文件规则：单个 `.jar/.zip` 文件、后缀不区分大小写、无额外前端大小上限，沿用原 `/file/upload` 请求，将文件 ID 与访问凭证组合为服务器可访问的地址后写入 `configuration.location`。编辑态回显现有文件，上传中禁用确认，移除后清空地址并校验必填；使用 FormItemRest 隔离过程中的文件列表变化，只在地址改变后校验。

公共组件未写入协议专属规则；运营端 `ui/`、后端接口、协议类型、能力市场安装、权限和保存数据结构不变。

验证：组件脚本、模板及四份中英文 JSON 检查通过；在 `jetlinks-web-core/` 执行 `node --max-old-space-size=8192 --max-semi-space-size=64 ../node_modules/vite/bin/vite.js build --outDir /tmp/protocol-upload-build -- --module-name device-manager-ui`，定向生产构建通过（11,043 个模块），保留既有资源路径、CSS 注释与包体积告警。公共文件上传、协议适配组件和 hook 使用真实 Vue/Ant Design 类型完成隔离严格类型检查，外部 store、工具和 API 采用类型替身；不代表整个工作区类型检查通过。

交互验证使用实际公共组件、协议适配组件和模拟上传接口，覆盖点击选择 JAR、合成拖放 JAR/ZIP、后缀大小写、3 MB 协议包、单文件限制、访问地址回填、失败后重试、异常响应不覆盖地址、编辑回显、移除必填及成功后清除提示；同时验证默认模式保留文件 ID 回填、完成事件、多选和 2 MB 限制。本地 `http://localhost:9200/#/infrastructure/access/protocols` 的真实新增弹窗已核对拖拽区、格式提示和底部按钮布局，未提交业务数据。

模块完整类型检查仍被既有 `views/device/Product/ResourcePackage/index.vue:187` 与 `views/link/Certificate/type.d.ts:2` 的 TS1005 语法错误阻断，修改前后输出一致；修复后需在 `runtime-ui/` 重新执行 `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit --pretty false -p modules/device-manager-ui/tsconfig.json`。工作区与目标模块未配置独立 lint 脚本。真实后端文件上传与协议保存尚未联调。
