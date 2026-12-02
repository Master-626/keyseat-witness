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

也可用 CLI 直接读两份原始文件。路径相对于案例 JSON；将下例的布局名称替换为文件中真实存在的键名：

```json
{"title":"样机复验","unitId":"BENCH-07","baselineFile":"reference-keyboard.json","candidateFile":"revision-keyboard.json","baselineVariant":"LAYOUT_split","candidateVariant":"LAYOUT_split","observations":[]}
```

导入完整的独立元数据，而非需要依赖 QMK 目录继承才能解释的片段。工具不运行固件、不诊断硬件故障，也不凭一次矩阵见证推断开关时序或生产质量。

**源码复验**：运行 `npm test`、`python tools/package_smoke.py`；后者从源文件生成两份 ZIP、比对字节并运行解压后的案例。`python tools/package.py` 可生成发行包。浏览器测试先运行 `npm ci --ignore-scripts`，再用 Chrome 执行 `npm run test:browser`（可设置 `CHROME_PATH`）。下载后用 Release 附带的 `SHA256SUMS.txt` 核对文件。

[MIT 许可](LICENSE)。独立制作，开发使用了 AI 辅助，非 QMK 或 KBDfans 官方产品。

[PAD-07 原创练习用盲测记录表](examples/PAD-07-blind.html) 已包含在离线包。真实装配的每个实物标识与变体，应单独生成记录表。
