# 冷库制冷降费评估

[分时电费评估](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=field1)　[库温回测](https://lzehao63-svg.github.io/cold-storage-dispatch/history.html?v=field1)　[需求文档与原始记录](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html?v=field1)

首页按四档电价计算降费 10% 的必要条件。输入同一回路、同一期间的四档实际电量，或导入连续整天的 15 分钟或小时制冷区间电量后，计算原电费、等电量错峰的理论上限和所需最低转移量。最高价差优先只用于计算极限，未分配机组动作。所有上传文件在本地处理。

库温回测可导入实际温度和出入库工作簿。网页每个自然日用之前已完成的预测窗口重算岭回归，预测随后三个整点的最高读数。对照页固定展示同一批七月测点的离线回测。分时功率、化霜和设备状态未提供，页面不生成代替实测的运行记录。未连接设备。

本地可用静态 HTTP 服务打开根目录。分时电量 CSV 表头为“时段开始”和“制冷电量(度)”。整点温度需提供时间、四个库房温度、四个回风温度和回风均温，至少连续 9 个完整日。前 8 天只用于训练。

文件使用 [Papa Parse](https://github.com/mholt/PapaParse) 和 [fflate](https://github.com/101arrowz/fflate) 读取。图标来自 [Lucide](https://lucide.dev/)，图表使用 [Chart.js](https://github.com/chartjs/Chart.js)。对应许可随代码提供。原始 Excel 以加密附件保存。
