# 冷库制冷降费评估

[制冷电费评估](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1)　[库温回测](https://lzehao63-svg.github.io/cold-storage-dispatch/history.html?v=roll1)　[需求文档与原始记录](https://lzehao63-svg.github.io/cold-storage-dispatch/requirements.html?v=roll1)

[谷电前的值班建议](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1#forward)

从 7 月 17 日起，午间与夜间谷电前各回放 4 个整点。选 [7 月 19 日 07 时](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1&day=19&hour=7#forward)，分别查看热响应模型和双模型，再点「查看后续实测」。选 [7 月 30 日 22 时](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1&day=30&hour=22#forward)可核对一个跨日时段。切换方法或修改参考线会重新生成核定表并清除上一次的排程。

同一批 116 个已回验窗口中，只有降温概率筛选时选 31 段、21 段同步降温、4 段后续偏暖。叠加热响应筛选后为 14、10、1 段。双模型与基础模型均为 6、5、0 段。双模型中按相同谷电起点只保留首次核表，4 次中有 3 次同步降温。5 个偏暖窗口集中于两天，参考线为前 16 日实测分位数 −18.6 ℃。复盘采用原运行条件，不推算停止制冷后的温度或电费。

首页按四档电价计算降费 10% 的必要条件。只有月账单时，输入同期制冷用电量与对应电量电费即可查看理论上限。输入同一回路、同一期间的四档实际电量，或导入连续整天的 15 分钟或小时制冷区间电量后，计算原电费、等电量错峰的理论上限和所需最低转移量。最高价差优先只用于计算极限，未分配机组动作。所有上传文件在本地处理。

库温回测可导入实际温度和出入库工作簿。网页每个自然日用之前已完成的预测窗口重算岭回归，预测随后三个整点的最高读数。对照页固定展示同一批七月测点的离线回测。分时功率、化霜和设备状态未提供，页面不生成代替实测的运行记录。未连接设备。

本地可用静态 HTTP 服务打开根目录。分时电量 CSV 表头为“时段开始”和“制冷电量(度)”。整点温度需提供时间、四个库房温度、四个回风温度和回风均温，至少连续 9 个完整日。前 8 天只用于训练。

文件使用 [Papa Parse](https://github.com/mholt/PapaParse) 和 [fflate](https://github.com/101arrowz/fflate) 读取。图标来自 [Lucide](https://lucide.dev/)，图表使用 [Chart.js](https://github.com/chartjs/Chart.js)。对应许可随代码提供。原始 Excel 以加密附件保存。

## 没有分时电表时

月账单模式使用同一制冷回路同期的电量和对应电量电费，剔除基本电费和固定费用后求错峰上限。在四档单价已知时，给定同一均价，按与其相容的不同分时分布计算最低转移量的区间。金额缺失时仅显示必要条件。

尖峰记录将 18:00 至 22:00 的每个小时与真实测点对齐。库房和回风各至少三支探头同向变化达到选定幅度时标色，点击查看读数和当日曲线。净降温线索用来核对操作记录。谷段对照保留实际运行下的温度变化。

热响应模型先对库房和回风均温做有约束的一小时回归，再用岭回归预测未来三个整点的最高温相对该估计的偏差。双模型复核取修正后两种估计中更高的一个。没有从温度倒算开机时长、可停机时间或功率。热模型的验证参考 [DTU 冷库灰箱研究](https://orbit.dtu.dk/en/publications/grey-box-modelling-of-supermarket-refrigeration-room/) 与 [LBNL 冷库现场验证](https://eta-publications.lbl.gov/sites/default/files/drrc-drqat-rw_final_report_lbnl-1003910.pdf#page=42)。本项目的简化回归只用七月实测，未套用其他设施的参数或收益。
## 移峰排程与现场核对

[比较提前时间和调节门槛](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1#shift)　[逐日选时](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1#watch)　[外部实测检验](https://lzehao63-svg.github.io/cold-storage-dispatch/history.html?v=roll1#evidence)

浏览器复用 [HiGHS](https://github.com/ERGO-Code/highs-js) 求解，参考 [oemof 的可转移负荷模型](https://oemof-solph.readthedocs.io/en/v0.5.6/_modules/oemof/solph/components/experimental/_sink_dsm.html) 把提前时间、补冷与小时容量分别表示。现场试验设计参考 [伯克利实验室的冷库需求响应指南](https://eta-publications.lbl.gov/publications/refrigerated-warehouse-demand-respons)。

1. 选择全天同步降温时段提前或前后转谷电，也可只看尖峰，点选间隔上限。蓝色按钮表示当前比较的提前范围，初始 4 小时是电价分析选项。表内的千瓦数是价格约束下的必要下限。只有七月分摊总量时，剩余电量按最低价放宽处理。同步降温只用来选取核对时段。
2. 账单、四档电量、分时电表或累计读数可择一导入。累计读数填写同一回路的累计度数，包含电表倍率。完整日按 0、7、11、14、16、18、22、23 和次日 0 时取数，17 时可选。电表读数不跨价段差分。逐时、15 分钟和累计读数的源时段减量受对应实测用电量约束。
3. 导出核定表，由现场确认每个候选组合的小时减量上限、小时补入上限和每减一度需补入的度数。只把能同时执行且已核实的组合送入求解器。空行跳过，共用时段的所有组合共享额度。引擎最大化原时段少付费用减补冷费用。排程结果用于人工复核，需量费、设备控制、货温安全以及现场验收独立处理。
4. 选时模型用过去的测点训练带 L2 正则的逻辑回归。前 16 天初始化，此后逐日重训。每天最多核对一个尖峰小时。同月结果仅用于选取复核方法。对照数据来自 [美国橡树岭国家实验室](https://pmc.ncbi.nlm.nih.gov/articles/PMC8159987/) 和 [德国霍恩海姆大学](https://zenodo.org/records/15130001)。外部实验未代入现场供冷参数。

## 跨日移峰与试点核算

[跨日移峰核对](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1&scope=both#shift)　[午谷预判](https://lzehao63-svg.github.io/cold-storage-dispatch/?v=roll1#noon)　[试点电费核算](https://lzehao63-svg.github.io/cold-storage-dispatch/trial.html?v=roll1)

前后移峰模式仅在已加载账期内取候选。同一接收小时共用补冷额度。按 4 小时间隔，七月 169 个非谷同步降温小时里有 146 个能在价格上匹配谷段。取最近候选后，50 个跨午夜，归并至 28 晚。146 个候选只代表核对线索，现场先核对跨日补冷与货物温控，设备指令不在该页面下发。

试点页用两组分档电量按同一组价格重算。按日核查时导入累计制冷电量或时段明细，再导入对照表。每行包括原方式和调整方式首日、相同的运行期和跟踪期长度、现场核查项。手工录入仅核算金额，配对时保留未确认与不合格组，检查时间重叠与读数缺失。按原方式含跟踪期的总电费计算百分比。参考 [EVO 节能量测量与验证](https://www.evo-world.org/en/products-services-mainmenu-en/protocols/ipmvp) 与 [美国能源部的测量与验证选项](https://www.energy.gov/cmei/femp/measurement-and-verification-options-federal-energy-and-water-saving-projects)。本工具未开展现场验收。

页面提供两例外部实测的电费重算。加州能源委员会 [报告表 G-1 与 G-4](https://www.energy.ca.gov/sites/default/files/2023-11/CEC-500-2023-060.pdf#page=124) 提供当地试验计划与阶段电量变化。按计划时点，将一小时通知期作为预冷期，使用当前页面单价，只计算两段增量，不代入本库。


## 十五分钟试点记录

[实测记录表](history_template.csv)　[计划与许可表](plan_template.csv)

现场模板供离线算法使用，网页按整点预测。

两份空 CSV 模板采用 UTF-8。时间以现场本地时间填写，格式为 `YYYY-MM-DD HH:MM`，对齐 00、15、30、45 分钟。每行对应从 start 起的 15 分钟。scope 是同一制冷电表及服务库区范围的固定代号。设备共用时按共同范围核算。

| history_template.csv | 单位和含义 |
|---|---|
| room_c、return_c | 开始时的库房最高温、固定定义的回风温度，单位 ℃ |
| end_room_c、end_return_c | 同口径结束温度。相邻区间共用同一端点 |
| min_c、max_c | 区间内所有库房探头的实测最低和最高温，含两个端点。取后台高频记录，不能用两端读数代替 |
| meter_kwh | 同一回路本区间实测电量，单位度。累计表须先按相邻读数差分 |
| mode | 操作记录确认的面板档位或固定设定组合。整段保持同一档。不能根据降温或功率倒填档位 |
| normal | 整段可比且档位、时间、测量均核实填 1。含切换、化霜、故障等不可比区间填 0。缺行留缺口，不补值 |

| plan_template.csv | 单位和含义 |
|---|---|
| price_per_kwh | 该时段适用电价，元/度 |
| reference_mode | 师傅原本计划执行的档位，保留现有谷电错峰 |
| allowed_modes | 按现场许可列出可选档位，用竖线分隔，必须含原档位。只允许维持时只填写原档位 |
| ramp_kw | 相邻两段平均功率的允许变化幅度，单位 kW |
| min_c、max_c | 现场批准的温度下限及上限，单位 ℃ |
| permitted | 已核定当前工况、货品、湿度、开门、化霜与设备保护要求且允许比较时填 1。存在未确认时段填 0，整次停止 |

计划从最新历史结束时刻开始，覆盖调节和恢复，共 2 至 96 段。档位代码前后一致，支持手动面板。只能记录开机总时长、档位不能区分，或现场不允许调整时，保留原业务操作，不推导控制指令。

## 相同核表次数下的选时比较

[打开核表测算](https://lzehao63-svg.github.io/cold-storage-dispatch/meter.html?v=meter1)　[核对两种方法选时不同的 9 组](https://lzehao63-svg.github.io/cold-storage-dispatch/meter.html?v=meter1&mode=duel#check)

在同一批 29 个谷段前每组查一次，四个库温测点与四个回风测点中每组至少三支在下一小时下降 0.1 ℃ 记为命中。相似工况与价差法命中 18 次，历史均温规则命中 17 次。上午分别为 11 与 10 次，夜间各 7 次。两者在同一个月内开发与对比，不能由此判断节费。

- 第 9 日起按日留存打分。八测点用毫摄氏度计算平方距离，取此前有完整下一小时读数的 N 个样本中距离最近的 ceil(√N) 个，纳入截止距离并列项。下小时降温比例与当前谷电价差相乘，得到核表优先分。
- 午谷和夜谷分别计算阈值。从末小时零阈值开始，倒推历史下一小时优先分与下一步阈值两者较高值的平均数。第 17 日起逐时比较，当下达到阈值就记录，最晚查末小时。均温法取当时库温均值达到此前完整日平均值的首个小时，最晚查末小时。
- 下载合并取数表。默认 24 个小时由两部分组成。18 个小时覆盖上面两种核表方法的 9 处分歧，另外 6 个小时来自原双模型筛选。使用同一制冷电表每小时实测用电量，空白保留为缺失。导入一次后可以切换清单。
- 两种方法选中相同小时的价差项在比较中抵消。剩余 9 组的同回路小时用电量分别乘对应谷电价差。计算金额差及去掉一组后方向是否改变。它们仅反映计量范围内的电价差，不代表已可调的电量。
- 双模型 6 个小时允许输入小时电量、累计抄表或 15 分钟区间电量。同回路同月账单用于对照整期目标。价差、电量和接收容量仅给出理论边界，实际效果按同范围试点和补冷期复核。
