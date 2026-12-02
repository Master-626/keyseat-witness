# Keyseat Witness · 键位实测签核台

[![真实工作台：所选装配变体与矩阵检查](docs/media/cover.png)](https://master-626.github.io/keyseat-witness/)

[English](README.md) · [观看操作实录](https://master-626.github.io/keyseat-witness/) · [下载离线包](https://github.com/Master-626/keyseat-witness/releases/tag/v1.0.0) · [公开测试](https://github.com/Master-626/keyseat-witness/actions/workflows/verify.yml)

**这台已经组装好的键盘上，哪些开关真的按新版布局核对过？** 为一台有明确编号的样机分别选定新旧 QMK 变体，用物理键位找到对应的设计变化，再把独立测试得到的矩阵行列逐位登记。两份 JSON 一致不等于测试过实物。

## 先用 PAD-07 练一次

解压发行包，在目录里用 **Node.js 22 或以上版本**运行 `node cli.mjs serve --port 0`，打开终端给出的本机地址。无需安装 npm 包、连接键盘或运行刷写软件。

1. **Switch bench（实测台）**打开原创 PAD-07 样例。点选坐标 `1,0` 的 Mark in：已记录的按下结果是 `[0,1]`，新版却指定 `[0,2]`。点矩阵格可以反查所选变体的键位；浏览不算签核。
2. 点选尚未记录的 `0,0`。仅在练习中，录入“按下，第 0 行、第 0 列”，并填写人员和注明“练习”的依据。该键位成为已见证，Mark in 的不一致仍保留。在真实工作中，只填写**独立台架实际观察**到的行列；不能从期望值、键帽文字或打出的字符反推。
3. **Board files（板卡文件）**可新建工单，导入两份本地 QMK 元数据。填写实物编号，读取各自的变体列表，明确选中参考版与待验版实际对应的布局，然后开始核对。不要把键最多的 `LAYOUT_all` 当成实物装配方式。
4. **Handoff（交班）**可导出证据、待复核键位、CLI 原始案例或可重开的会话。切换样机或改版前先保存会话；程序不会监听按键来代替实测。

[查看完整工作台](docs/media/workbench.png) · [输入格式、判断规则与恢复](docs/architecture.md) · [需求和已有工具](docs/research.md) · [真实 QMK 文件对照](docs/keyboard-control.md)

### 看懂一条键位连线

两张截图选中的都是物理坐标 `1,0` 的 **Mark in**。新版设计把它分到矩阵第 0 行、第 2 列。界面连线画的是**设计定义**，不是实时电信号。

| 复测前 · 仍有差异 | 复测后 · 单键已有具名记录 |
|---|---|
| [![Mark in 原有读数 0,1，与设计的 0,2 不符](docs/media/trace-before.png)](docs/media/trace-before.png) | [![同一物理键位，练习复测读数为 0,2，已复核地址变化](docs/media/trace-after.png)](docs/media/trace-after.png) |
| 原有练习记录是 `[0,1]`，不能按新版期望值算通过。 | 练习复核人录入新的 `[0,2]` 读数，并明确检查过地址变化。只有这个键位完成，不代表整板通过。 |

**不用鼠标也能查：**按 Tab 进入键位图或矩阵，用方向键选择附近键位或可用矩阵格，Home/End 跳到首尾。键位下拉框也能直接定位。从键位查矩阵时，短动画指向设计定义的格子；从矩阵反查则反向。开启系统“减少动态效果”后，仍可通过静态连线、文字和选中状态辨认关系，不依赖动画。导航操作不会写入实测记录。

<details>
<summary>展开查看窄屏下的同一工作台</summary>

[![窄屏布局下的键位图和矩阵](docs/media/narrow.png)](docs/media/narrow.png)

</details>

## 给测试人员一张不带答案的盲测表

```sh
node cli.mjs demo pad.json
node tools/bench-sheet.mjs pad.json blank-sheet.html
node tools/bench-sheet.mjs pad.json bench.tsv
```

HTML 可直接打印，TSV 可逐行回填。两者标出物理键位，但**不预填期望矩阵行列**。保留首行及列名；按下实测填 `press`、从 0 开始的行和列、姓名、说明。已目视确认撤除的键位填 `vacant`，两格行列留空。只有检查过所列变化后，才将 `reviewChanges` 填为 `yes`。未测行留空，用新文件名导回为完整案例：

```sh
node tools/bench-sheet.mjs pad.json --apply bench.tsv checked-pad.json
node cli.mjs audit checked-pad.json --out evidence.json --fail-on-findings
```

不符的实测值也是证据，可以记录，但不使该键位通过。严格模式有待复核项时返回 **3**；格式、读写或用法错误返回 **2**；所有报告键位均已见证时返回 **0**。不加严格参数的 0 只表示核对过程完成。请同时保留案例文件，单有报告不能继续录入。

要回到图形界面，选 **Handoff → Open CLI case** 并打开 `checked-pad.json`，不是结果报告 `evidence.json`。工作台会根据内嵌的板卡定义、样机编号和返回的观测值重新核对，不符的键位仍然待查。浏览器不读取案例中引用的本机路径；`--apply` 已把来源嵌入文件。重开之前导出的工作台会话，则使用 **Open session**。

也可用 CLI 直接读两份原始文件。路径相对于案例 JSON；将下例的布局名称替换为文件中真实存在的键名：

```json
{"title":"样机复验","unitId":"BENCH-07","baselineFile":"reference-keyboard.json","candidateFile":"revision-keyboard.json","baselineVariant":"LAYOUT_split","candidateVariant":"LAYOUT_split","observations":[]}
```

导入完整的独立元数据，而非需要依赖 QMK 目录继承才能解释的片段。工具不运行固件、不诊断硬件故障，也不凭一次矩阵见证推断开关时序或生产质量。

**源码复验**：运行 `npm test`、`python tools/package_smoke.py`；后者从源文件生成两份 ZIP、比对字节并运行解压后的案例。`python tools/package.py` 可生成发行包。浏览器测试先运行 `npm ci --ignore-scripts`，再用 Chrome 执行 `npm run test:browser`（可设置 `CHROME_PATH`）。下载后用 Release 附带的 `SHA256SUMS.txt` 核对文件。

[MIT 许可](LICENSE)。独立制作，开发使用了 AI 辅助，非 QMK 或 KBDfans 官方产品。

[PAD-07 原创练习用盲测记录表](examples/PAD-07-blind.html) 已包含在离线包。真实装配的每个实物标识与变体，应单独生成记录表。
