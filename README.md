# 冷库制冷排程优化

[打开交互演示](https://lzehao63-svg.github.io/cold-storage-dispatch/)　 [在线阅读需求文档](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html)　 [PDF](冷库节能算法优化需求文档.pdf)　 [Word](冷库节能算法优化需求文档.docx)

师傅已按峰谷电价安排制冷。沿用现有机组和控制面板，算法每 15 分钟建议下一段开机时长，由师傅确认执行。在满足货品温湿度和设备保护要求的前提下，目标是比现行排程少付至少 10% 的制冷电费。

## 单日试算

首页直接修改电价、温度范围、功率、作业量与每小时可调时长。下方逐时表可以更改原开机分钟、固定用电量、电价档位和化霜锁定。输入变化后浏览器会重新求解全天 96 段排程。点击「导出输入」保存可回填的 24 行 CSV，点击「导出排程」获取 96 行模拟明细。刷新后恢复示例。

支持一起导入原格式的三份 Excel，按日期提取零点四个库房测点最高温度、入库与出库箱数。导入数据留在当前页面。缺失的库温默认 −18.9 ℃，无明细的出入库按 0 箱试算。原逐时开机、功率、固定用电、机组降温能力、化霜和环境参数均为模拟输入。分时电价单独维护，月度电量不分摊到每小时。

浏览器通过 Web Worker 本地运行 [HiGHS](https://github.com/lovasoa/highs-js) 混合整数规划。engine.js 使用仿真实验拟合的单状态热平衡模型，按 5 分钟分配每个 15 分钟时段内的开机时长。优化后逐段温度合规，日末温度不高于原排程。原排程越界时日末目标改为不高于起始温度，页面只列费用差。模型未接入控制设备，现场降费率仍需同口径实测。文件读取使用 [fflate](https://github.com/101arrowz/fflate) 和 [Papa Parse](https://github.com/mholt/PapaParse)。许可见 HIGHS-LICENSE、FFLATE-LICENSE、PAPA-LICENSE。

本地运行时在仓库目录执行 `python3 -m http.server 8080 --bind 127.0.0.1` 并打开 http://127.0.0.1:8080/ 。

## 14 天回放

标准工况下，每小时最多增减 30 分钟。8 组模拟均未超出设定温度范围。 线性负荷预测与滚动排程将每组 14 天平均模拟电费从 26,679.90 元降至 24,241.31 元，降费 9.14%，距离目标还差 0.86 个百分点。8 组中有 2 组达到 10%。现场降费还需用同一计量范围的制冷分时电量验证。

## 查看回放

切换库温变化速度、每小时可调范围和排程方案。选择任意工况与日期，查看每 15 分钟的运行时长、用电量、电费和模拟库温。

[回放页](history.html) 展示预先完成的仿真与温度预测汇总。[已有数据](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html#temperature) 可按日期核对脱敏后的整点读数、出入库箱数、月用电量及分时电价。原始 Excel 以加密附件提供，持有原表分享链接的读者可在“已有数据”中逐份下载或打包下载。图标使用 [Lucide](https://lucide.dev/)，许可见 [LUCIDE-LICENSE](LUCIDE-LICENSE)。图表使用 [Chart.js](https://github.com/chartjs/Chart.js)，许可见 [CHART-LICENSE.md](CHART-LICENSE.md)。
