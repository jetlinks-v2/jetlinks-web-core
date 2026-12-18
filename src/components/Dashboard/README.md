# 仪表盘兼容入口

新卡片由业务模块声明数据和服务，使用 [DashBoardCanvas](../DashBoardCanvas/README.md) 挂载。通用图表用 [Echarts](../Echarts/API.md)，独立时间段用 [DashboardTimeSelect](API.md#ui-dashboardtimeselect)。

网络卡流量页仍用 Charts 的 options 和 subTitleClick，实例生命周期交给 useEcharts。GaugeCard 仅保留历史目录和手动刷新协议。旧的四个业务卡片引用了仓库中不存在的 Dashboard API，无全局注册、清单或静态消费者，退出依据见[迁移清单](../../../docs/公共能力迁移清单.md#第二阶段处置与退出条件)。
