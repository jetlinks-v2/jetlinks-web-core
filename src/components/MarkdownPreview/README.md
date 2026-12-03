# MarkdownPreview

只读 Markdown 正文组件，公开入口为 `@jetlinks-web-core/components` 的 `MarkdownPreview`，必填 `content: string`。宿主负责标题、外框、滚动和关闭操作。

复用已安装的 `md-editor-v3` 与 `sanitizeHelpMarkdown`：渲染后的 HTML 经过 DOMPurify，链接按既有规则限制协议并隔离新窗口。不预先转换 HTML，不请求文档，不写入状态。多个实例各有独立渲染 ID，语言跟随当前界面。长代码、表格局部滚动，图片限制在正文宽度内。

设备接入说明等正文消费者可直接使用公共组件；需要功能说明标题和关闭入口的宿主继续使用 `DocumentHelp`。不要求消费者深层导入帮助卡片的内部组件。
