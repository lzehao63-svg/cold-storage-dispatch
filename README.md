# 冷库制冷降费评估

[制冷电费评估](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=move1)　[库温回测](https://lzehao63-svg.github.io/cold-storage-dispatch/history.html?v=move1)　[需求文档与原始记录](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html?v=move1)

首页按四档电价计算降费 10% 的必要条件。只有月账单时，输入同期制冷用电量与对应电量电费即可查看理论上限。输入同一回路、同一期间的四档实际电量，或导入连续整天的 15 分钟或小时制冷区间电量后，计算原电费、等电量错峰的理论上限和所需最低转移量。最高价差优先只用于计算极限，未分配机组动作。所有上传文件在本地处理。

库温回测可导入实际温度和出入库工作簿。网页每个自然日用之前已完成的预测窗口重算岭回归，预测随后三个整点的最高读数。对照页固定展示同一批七月测点的离线回测。分时功率、化霜和设备状态未提供，页面不生成代替实测的运行记录。未连接设备。

本地可用静态 HTTP 服务打开根目录。分时电量 CSV 表头为“时段开始”和“制冷电量(度)”。整点温度需提供时间、四个库房温度、四个回风温度和回风均温，至少连续 9 个完整日。前 8 天只用于训练。

文件使用 [Papa Parse](https://github.com/mholt/PapaParse) 和 [fflate](https://github.com/101arrowz/fflate) 读取。图标来自 [Lucide](https://lucide.dev/)，图表使用 [Chart.js](https://github.com/chartjs/Chart.js)。对应许可随代码提供。原始 Excel 以加密附件保存。

## 没有分时电表时

月账单模式使用同一制冷回路同期的电量和对应电量电费，剔除基本电费和固定费用后求错峰上限。在四档单价已知时，给定同一均价，按与其相容的不同分时分布计算最低转移量的区间。金额缺失时仅显示必要条件。

尖峰记录将 18:00 至 22:00 的每个小时与真实测点对齐。库房和回风各至少三支探头同向变化达到选定幅度时标色，点击查看读数和当日曲线。净降温线索用来核对操作记录。谷段对照保留实际运行下的温度变化。

热响应模型先对库房和回风均温做有约束的一小时回归，再用岭回归预测未来三个整点的最高温相对该估计的偏差。双模型复核取修正后两种估计中更高的一个。没有从温度倒算开机时长、可停机时间或功率。热模型的验证参考 [DTU 冷库灰箱研究](https://orbit.dtu.dk/en/publications/grey-box-modelling-of-supermarket-refrigeration-room/) 与 [LBNL 冷库现场验证](https://eta-publications.lbl.gov/sites/default/files/drrc-drqat-rw_final_report_lbnl-1003910.pdf#page=42)。本项目的简化回归只用七月实测，未套用其他设施的参数或收益。
## 移峰排程与现场核对

[比较提前时间和调节门槛](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=move1#shift)　[逐日选时](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=move1#watch)　[外部实测检验](https://lzehao63-svg.github.io/cold-storage-dispatch/history.html?v=move1#evidence)

浏览器复用 [HiGHS](https://github.com/ERGO-Code/highs-js) 求解，参考 [oemof 的可转移负荷模型](https://oemof-solph.readthedocs.io/en/v0.5.6/_modules/oemof/solph/components/experimental/_sink_dsm.html) 把提前时间、补冷与小时容量分别表示。现场试验设计参考 [伯克利实验室的冷库需求响应指南](https://eta-publications.lbl.gov/publications/refrigerated-warehouse-demand-respons)。

1. 选全天同步降温转谷电、尖峰同步降温提前或全部尖峰提前，点选时间上限。蓝色按钮表示当前比较的提前范围，初始 4 小时是电价分析选项。表内的千瓦数是价格约束下的必要下限。只有七月分摊总量时，剩余电量按最低价放宽处理。同步降温只用来选取核对时段。
2. 账单、四档电量、分时电表或累计读数可择一导入。累计读数填写同一回路的累计度数，包含电表倍率。完整日按 0、7、11、14、16、18、22、23 和次日 0 时取数，17 时可选。电表读数不跨价段差分。逐时、15 分钟和累计读数的源时段减量受对应实测用电量约束。
3. 导出核定表，由现场确认每个候选组合的小时减量上限、小时补入上限和每减一度需补入的度数。只把能同时执行且已核实的组合送入求解器。空行跳过，共用时段的所有组合共享额度。引擎最大化原时段少付费用减补冷费用。排程结果用于人工复核，需量费、设备控制、货温安全以及现场验收独立处理。
4. 选时模型用过去的测点训练带 L2 正则的逻辑回归。前 16 天初始化，此后逐日重训。每天最多核对一个尖峰小时。同月结果仅用于选取复核方法。对照数据来自 [美国橡树岭国家实验室](https://pmc.ncbi.nlm.nih.gov/articles/PMC8159987/) 和 [德国霍恩海姆大学](https://zenodo.org/records/15130001)。外部实验未代入现场供冷参数。
