# JetLinks 前端 CSS 编写规范

本规范定义当前 `jetlinks-web-core` 及其宿主、业务模块的样式工程化底线，适用于所有新增及本次修改的样式代码（存量文件不因本规范做无关全量改写）。视觉语言、配色语义与组件尺寸以当前分支的 `DESIGN.md` 为准；样式 Token 的迁移对照见 [style-token-migration.md](../src/style-token-migration.md)。

## 事实源

编写或审查样式前，按以下文件核对真实 Token 与全局基准：

- 单一色板真源与 AntD 主题工厂：[palette.ts](../src/utils/theme-config/palette.ts) · [antd-theme.ts](../src/utils/theme-config/antd-theme.ts)
- 核心语义层与原子标尺：[tokens-core.css](../src/styles/tokens-core.css)
- 结构、阴影、动效、头像与壳层几何：[tokens-layout.css](../src/styles/tokens-layout.css)
- 废弃兼容别名隔离层（`@deprecated`）：[tokens-compat.css](../src/styles/tokens-compat.css)
- 全局入口与根字号缩放：[style.css](../src/style.css)
- 新旧变量迁移说明：[style-token-migration.md](../src/style-token-migration.md)

## 一、Token 单一真源（禁裸色、禁未定义变量）

1. **严禁使用未定义 CSS 变量**：所有 `var(--*)` 必须能追溯到上述 Token 文件或本组件/模块的明确声明，不得凭记忆拼写不存在的变量（如 `--color-success`、`--bg-base`、`--bg-selected` 外的伪名、`--ant-error-color` 等）。
2. **新代码唯一推荐使用核心语义层（29 个核心色板变量 + 原子标尺）**：
   - 表面：`--canvas`、`--bg`、`--bg-subtle`、`--bg-control`、`--bg-hover`、`--bg-selected`
   - 文字：`--text-color`、`--text-color-secondary`、`--text-color-muted`、`--text-color-placeholder`、`--text-color-disabled`
   - 边框：`--line`、`--line-strong`
   - 交互主锚点（炭黑权威）：`--primary-color`、`--primary-color-hover`、`--primary-color-active`、`--primary-color-ink`、`--primary-color-soft`
   - 交互链接与信息反馈（纯净钴蓝）：`--color-link`、`--color-link-hover`、`--color-link-active`、`--color-link-soft`、`--color-link-border`（与 `--info` / `--info-bg` / `--info-border` 同源）
   - 状态色（4 组 WCAG AA）：`--success` / `--success-bg` / `--success-border`、`--warning` / `--warning-bg` / `--warning-border`、`--error` / `--error-bg` / `--error-border`、`--info` / `--info-bg` / `--info-border`
   - 圆角、字号、间距与动效：`--r-1` ~ `--r-6`、`--r-pill`、`--fs-12` ~ `--fs-24`、`--space-1` ~ `--space-12`、`--ease-out`、`--ease-drawer`、`--duration-press` / `--duration-fast` / `--duration-base`
3. **新代码禁增废弃兼容别名（见 [tokens-compat.css](../src/styles/tokens-compat.css)）**：不再新增 `--jet-theme-*`、`--color-jet-*`、`--radius-jet*`、`--shadow-jet*`、`--ant-*`、`--chrome-*`、`--layout-*` 颜色别名、冗余 `--shell-*` 颜色别名，以及 `--accent*`、`--ink-*`、`--ok*`、`--warn*`、`--err*`、`--danger*`、`--primary-color-1/2`、`--bg-elev` / `--bg-sunken` / `--bg-2` 等历史兼容名。
4. **禁止硬编码主题色与中性色**：颜色优先走核心语义 Token，确保浅色与暗色主题切换一致；仅数据可视化色板或设计文档明确允许的局部装饰色除外。

## 二、语法、格式与工具边界

1. **统一 Less 与 `scoped`**：Vue SFC 样式块统一写 `<style scoped lang="less">`，抽离的样式文件统一使用 `.less`。
2. **不使用 Tailwind CSS 工具类**：宿主已移除 Tailwind CSS 依赖，样式统一通过语义类名与 Less + CSS 变量编写。
3. **禁止压缩成单行 CSS**：样式声明必须保持正常换行与缩进，禁止把多条规则压成超长单行（影响 code review diff、掩盖冲突与死代码）。
4. **及时清理死样式**：模板删改后同步移除失效选择器、重复覆盖和无消费自定义属性。

## 三、作用域、`:deep()` 与 `!important`

1. **禁止业务组件裸写全局样式**：所有业务 SFC 样式必须加 `scoped`。需要定制挂载到 `body` 的传送门浮层（Modal / Drawer / Popover / Dropdown / Select 下拉）时，通过组件公开的 `overlayClassName` / `rootClassName` / `popupClassName` 等精准命名空间限定范围，严禁全局改写 `.ant-*`。
2. **严控 `:deep()` 使用**：
   - 优先使用组件公开 `props`、`slots`、CSS 变量与 Ant Design Vue token；
   - 仅允许局部对齐、间距微调等克制用法，禁止用宽泛 `:deep()` 大范围改写公共组件或组件库内部 DOM 结构与核心高度；
   - 同一覆写若在多个页面反复出现，说明属于公共组件能力缺口，应回组件 owner 修复而非在业务页继续打补丁。
3. **禁止滥用 `!important`**：不得用 `!important` 掩盖选择器层级混乱或覆写冲突；确需对抗第三方库内联样式时须写明简短原因。

## 四、视口、`2K / 4K` 根缩放与单位选择

1. **视口契约**：最低兼容 `960px` 紧凑桌面屏（不做移动端布局），同时适配 `2K` 与 `4K` 超宽屏，防止 `960px` 溢出截断和 `2K / 4K` 过度拉伸失衡。
2. **根字号阶梯**（定义于 [style.css](../src/style.css)）：
   - 默认：`html { font-size: 16px; }`
   - `≥ 2048px`（2K）：`html { font-size: 18px; }`
   - `≥ 3840px`（4K）：`html { font-size: 28px; }`
3. **单位分工**：
   - **优先 `rem` / 语义 Token**：字号（`--fs-*`）、常规内外边距（`--space-*`）、卡片与区块间距、常规图标和按钮尺寸，随高分屏根字号等比缩放；
   - **保留 `px` 的边界**：`1px` 细边框与分隔线、语义圆角 `--r-1` ~ `--r-4`（按 [style-token-migration.md](../src/style-token-migration.md) 锁定像素防止高分屏圆角变形），以及明确声明固定高度的顶栏/导航等壳层几何契约（如 `--chrome-header-height: 56px`）。
4. **最小可读字号与等宽数字**：常规可见正文、表格与辅助说明文字不低于 `12px`（`var(--fs-12)` / `0.75rem`），禁止滥用 `10px` / `11px`；表格数值、统计计数与时间列加 `font-variant-numeric: tabular-nums`。

## 五、层级、滚动、布局安全与动效

1. **浮层层级用 Token**：弹窗、抽屉、通知等统一使用 `--z-modal`（`1000`）、`--z-drawer`（`1100`）、`--z-toast`（`1200`），禁止随意书写 `z-index: 999` / `99999` 等魔法数。
2. **滚动与容器隔离**：
   - 嵌套可滚动容器（侧栏列表、抽屉正文、配置面板）设置 `overscroll-behavior: contain`，避免滚到底部带动外层页面滚动；
   - 慎用 `contain: size`——未显式锁定宽高时会触发容器高度塌陷；仅在已明确尺寸约束且有真实性能收益时使用。
3. **三语与窄屏防溢出**：`zh` / `en` / `ja` 文案长度差异大，Flex/Grid 子项注意补 `min-width: 0`，状态胶囊与表头防日文折行撑高或挤压操作列。
4. **克制动效与无障碍**：
   - 禁止 `transition: all`，必须显式列出过渡属性（如 `color`、`background-color`、`border-color`、`transform`、`opacity`）并优先复用 `--duration-*` 与 `--ease-*`；
   - [style.css](../src/style.css) 已全局处理 `prefers-reduced-motion: reduce`；自定义 `@keyframes` 避免无业务意义的常驻抖动或高对比度闪烁。

## 六、提交与走查自检清单

- [ ] 无未定义 `var(--*)`，无新增废弃兼容别名（`--jet-theme-*` / `--color-jet-*` / `--ant-*` / `--chrome-*` / `--accent*` / `--ink-*` / 冗余 `--shell-*`）与硬编码主题色
- [ ] SFC 均为 `<style scoped lang="less">`，无单行压缩样式、无 Tailwind 工具类、无死样式
- [ ] 无大范围 `:deep()` 侵入公共组件内部结构，无无依据 `!important`
- [ ] 可见文字 `≥ 12px`（`--fs-12`），`960px` 无横向溢出，`2K / 4K` 缩放协调
- [ ] 无魔法 `z-index`，无 `transition: all`，无导致塌陷的裸 `contain: size`，嵌套滚动区具备 `overscroll-behavior: contain`
