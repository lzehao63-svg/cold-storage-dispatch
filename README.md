# 冷库制冷降费评估

[制冷电费评估](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=therm1)　[库温回测](https://lzehao63-svg.github.io/cold-storage-dispatch/history.html?v=therm1)　[需求文档与原始记录](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html?v=therm1)

首页按四档电价计算降费 10% 的必要条件。只有月账单时，输入同期制冷用电量与对应电量电费即可查看理论上限。输入同一回路、同一期间的四档实际电量，或导入连续整天的 15 分钟或小时制冷区间电量后，计算原电费、等电量错峰的理论上限和所需最低转移量。最高价差优先只用于计算极限，未分配机组动作。所有上传文件在本地处理。

库温回测可导入实际温度和出入库工作簿。网页每个自然日用之前已完成的预测窗口重算岭回归，预测随后三个整点的最高读数。对照页固定展示同一批七月测点的离线回测。分时功率、化霜和设备状态未提供，页面不生成代替实测的运行记录。未连接设备。

本地可用静态 HTTP 服务打开根目录。分时电量 CSV 表头为“时段开始”和“制冷电量(度)”。整点温度需提供时间、四个库房温度、四个回风温度和回风均温，至少连续 9 个完整日。前 8 天只用于训练。

文件使用 [Papa Parse](https://github.com/mholt/PapaParse) 和 [fflate](https://github.com/101arrowz/fflate) 读取。图标来自 [Lucide](https://lucide.dev/)，图表使用 [Chart.js](https://github.com/chartjs/Chart.js)。对应许可随代码提供。原始 Excel 以加密附件保存。

## 没有分时电表时

月账单模式使用同一制冷回路同期的电量和对应电量电费，剔除基本电费和固定费用后求错峰上限。在四档单价已知时，给定同一均价，按与其相容的不同分时分布计算最低转移量的区间。金额缺失时仅显示必要条件。

尖峰记录将 18:00 至 22:00 的每个小时与真实测点对齐。库房和回风各至少三支探头同向变化达到选定幅度时标色，点击查看读数和当日曲线。净降温线索用来核对操作记录。谷段对照保留实际运行下的温度变化。

热响应模型先对库房和回风均温做有约束的一小时回归，再用岭回归预测未来三个整点的最高温相对该估计的偏差。双模型复核取修正后两种估计中更高的一个。没有从温度倒算开机时长、可停机时间或功率。热模型的验证参考 [DTU 冷库灰箱研究](https://orbit.dtu.dk/en/publications/grey-box-modelling-of-supermarket-refrigeration-room/) 与 [LBNL 冷库现场验证](https://eta-publications.lbl.gov/sites/default/files/drrc-drqat-rw_final_report_lbnl-1003910.pdf#page=42)。本项目的简化回归只用七月实测，未套用其他设施的参数或收益。
