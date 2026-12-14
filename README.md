# 冷库制冷排程优化

[打开交互演示](https://lzehao63-svg.github.io/cold-storage-dispatch/)　 [在线阅读需求文档](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html)　 [PDF](冷库节能算法优化需求文档.pdf)　 [Word](冷库节能算法优化需求文档.docx)

师傅已按峰谷电价安排制冷。沿用现有机组和控制面板，算法每 15 分钟建议下一段开机时长，由师傅确认执行。在满足货品温湿度和设备保护要求的前提下，目标是比现行排程少付至少 10% 的制冷电费。

## 当前结果

标准工况下，每小时最多增减 30 分钟。8 组模拟均未超出设定温度范围。 线性负荷预测与滚动排程将每组 14 天平均模拟电费从 26,679.90 元降至 24,241.31 元，降费 9.14%，距离目标还差 0.86 个百分点。8 组中有 2 组达到 10%。现场降费还需用同一计量范围的制冷分时电量验证。

## 使用演示

切换库温变化速度、每小时可调范围和排程方案。选择任意工况与日期，查看每 15 分钟的运行时长、用电量、电费和模拟库温。

页面展示预先完成的仿真与温度预测汇总。[已有数据](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html#temperature) 可按日期核对脱敏后的整点读数、出入库箱数、月用电量及分时电价。原始 Excel 以加密附件提供，持有原表分享链接的读者可在“已有数据”中逐份下载或打包下载。图标使用 [Lucide](https://lucide.dev/)，许可见 [LUCIDE-LICENSE](LUCIDE-LICENSE)。图表使用 [Chart.js](https://github.com/chartjs/Chart.js)，许可见 [CHART-LICENSE.md](CHART-LICENSE.md)。
