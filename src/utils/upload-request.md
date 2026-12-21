# 上传传输请求

`@jetlinks-web-core/utils/upload-request` 提供 `createUploadCustomRequest`、`createFileUploadCustomRequest` 和 `UploadRequestHandle`。这些函数只管理上传字节、请求配置、进度、空闲超时与取消，不创建 Vue 组件，不读写组件状态。

Ant Design Vue 上传组件的 `customRequest` 和业务 API 的多阶段上传流程可共同调用该入口。平台文件 URL、认证与请求上下文仍由既有 `request` 和 `FileStatic` 提供。普通上传保留原请求总超时，只有传入 `idleTimeout` 才按真实上传字节进展续期。取消会中止请求、释放空闲计时器，并忽略迟到的成功和失败回调。

原 `@jetlinks-web-core/components/Upload/utils` 路径继续转出同一组工厂与类型，保证历史组件、动态装配和外部模块兼容。业务 API 优先引用新的 utils 入口。旧路径只承担兼容导出，避免 API 层再依赖组件目录。

验证命令为 `node --test jetlinks-web-core/tests/uploadProgress.test.mjs modules/device-manager-ui/tests/pluginInstallProgress.test.mjs`，覆盖上传字节推进、重复计数、空闲超时、取消、迟到回执、多阶段插件检查和旧入口函数身份。
