# SplitterPane

与 `Splitter`／`ResponsiveSplitter` 组合的内容面板，从 core 根入口具名导入。低层分割器只管理几何、尺寸和收放，面板组织实际的 `header`、`toolbar`、`footer` 与默认正文插槽。

左右布局默认仅用分割器中间的一根竖线分隔两个分区。头部、工具栏和底栏不绘制横贯线，表头分隔由 Table 管理。底栏适合导航维护动作、结果摘要和按需加载入口。

在面板上设置 `--splitter-pane-row-padding` 可统一调整各行内边距，默认上下 12px、左右 16px。`--splitter-pane-header-padding` 和 `--splitter-pane-footer-padding` 可分别覆盖头部和底栏。确需分隔时可为 `--splitter-pane-header-divider` 或 `--splitter-pane-footer-divider` 指定 `box-shadow` 值，两者默认均为 `none`。

同一左右分割器内的面板分别同步头部、工具栏和底栏的高度。各行按未拉伸内容的最大自然高度向上取整到整 CSS 像素，内容垂直居中，换行、缩短或卸载后重新计算。没有对应内容的面板只预留同行轨道。窄屏抽屉、折叠和上下分区不强制同行高度。

正文默认 `padding="var(--space-4, 16px)"` 并在约束高度内滚动；`padding=0` 用于全幅内容。表格、虚拟列表等已有滚动 owner 时设 `scroll=false`，正文成为可收缩 flex 列，由内容自己滚动。`scroll` 事件和暴露的 `body` 元素用于接入按需加载，不监听整个 window。宿主须提供可用高度及 `min-height:0` 高度链。

```vue
<ResponsiveSplitter :min="220" :end-min="480">
  <template #start>
    <SplitterPane>
      <template #header>对象分组</template>
      <template #toolbar><a-input placeholder="搜索分组" /></template>
      对象导航
    </SplitterPane>
  </template>
  <template #end="{ collapsed, toggle, startId }">
    <SplitterPane>
      <template #header>
        <PanelCollapseButton :collapsed="collapsed" :aria-controls="startId" @toggle="toggle" />
        业务列表
      </template>
      <template #toolbar><ConditionFilter :fields="fields" /></template>
      列表内容
    </SplitterPane>
  </template>
</ResponsiveSplitter>
```

折叠入口放在实际头部；状态仍由分割器持有。原有自行管理头部与留白的分割器内容不受该面板影响。`EqualHeightColumns` 保留 CSS 轨道及既有正文默认留白方式，共用同行测量逻辑。
