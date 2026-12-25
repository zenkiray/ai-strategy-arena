# 首波补员对照 · First-wave reinforcement check

同一组「两翼压制」和「三线布防」分别在 v1.1.0 与 v2.0.0 运行。行为种子 1234，固定阵营。每方从首次减员起观察 30 秒，统计出厂人数和最长无新兵出厂时段（含窗口两端）。资金每秒采样一次，至基地被摧毁或第 90 秒为止。低余额表示当时买不起一名机枪兵，不能据此推断脚本曾尝试下单。

The same two templates played on fixed sides with behavior seed 1234. Counts and longest gaps cover 30 seconds from each side’s first loss, including the window edges. Low balance counts one-second samples below the price of a gunner until the base falls or 90 seconds elapse. This measures available cash, not rejected orders.

**v1.1.0 → v2.0.0** · 6 组对照，合计出厂 299 → 303 人。出厂时间与实际抵达前线的时间不同。Six paired scenarios produced 299 → 303 recruits. Travel to the front is excluded.

| 每方上限 / Cap | 地图 / Map | 阵营 / Side | 出厂 / Trained | 最长间隔 / Gap (s) | 低余额采样 / Low balance |
|---:|---:|---|---:|---:|---:|
| 120 | 0729 | 蓝 / Blue | 27 → 29 | 3.1 → 1.4 | 10 → 0 |
| 120 | 0729 | 橙 / Orange | 21 → 21 | 1.8 → 1.8 | 8 → 0 |
| 120 | 0732 | 蓝 / Blue | 28 → 28 | 1.7 → 1.7 | 10 → 0 |
| 120 | 0732 | 橙 / Orange | 21 → 21 | 1.8 → 1.8 | 7 → 0 |
| 120 | 0735 | 蓝 / Blue | 28 → 30 | 2.0 → 1.2 | 7 → 0 |
| 120 | 0735 | 橙 / Orange | 21 → 21 | 1.6 → 1.6 | 9 → 0 |
| 200 | 0729 | 蓝 / Blue | 30 → 30 | 1.4 → 1.4 | 4 → 0 |
| 200 | 0729 | 橙 / Orange | 21 → 21 | 1.8 → 1.8 | 1 → 0 |
| 200 | 0732 | 蓝 / Blue | 30 → 30 | 1.4 → 1.4 | 2 → 0 |
| 200 | 0732 | 橙 / Orange | 21 → 21 | 1.8 → 1.8 | 3 → 0 |
| 200 | 0735 | 蓝 / Blue | 30 → 30 | 1.2 → 1.2 | 18 → 0 |
| 200 | 0735 | 橙 / Orange | 21 → 21 | 1.6 → 1.6 | 6 → 0 |

用 [production-benchmark.cjs](../test/production-benchmark.cjs) 复测。在待测版本的根目录执行脚本。测试观察窗口不限制游戏时长。

Run the [benchmark](../test/production-benchmark.cjs) from the root of the checkout being measured. The observation window does not limit game duration.
