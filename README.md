# Keyseat Witness

[![Keyseat Witness — selected physical layout and bench inspection](docs/media/cover.png)](https://master-626.github.io/keyseat-witness/)

[中文说明](README.zh-CN.md) · [Watch a real walkthrough](https://master-626.github.io/keyseat-witness/) · [Download the offline kit](https://github.com/Master-626/keyseat-witness/releases/tag/v1.0.0) · [Public tests](https://github.com/Master-626/keyseat-witness/actions/workflows/verify.yml)

**Which switches on *this assembled keyboard* have actually been checked against the new layout?** Pick the reference and candidate QMK variants for one identified unit. Inspect each physical seat, compare its old and new matrix address, and record the row/column an independent bench procedure reported. A matching drawing alone never counts as a witnessed switch.

Use Keyseat Witness to compare two complete QMK metadata files, issue blind worksheets to a separate tester, and carry named observations into a reviewable handoff. The browser workbench and Node CLI use the same deterministic analysis. Board files and observations stay local; the tool does not communicate with your keyboard.

## Start at the switch bench

Unzip the release, open a terminal in its directory, and use **Node.js 22+**:

```sh
node cli.mjs serve --port 0
```

Open the printed `http://127.0.0.1:.../` address. Port `0` chooses an available port; omitting `--port` uses port `8802`. No `npm install`, account, flashing tools or keyboard permissions are needed to use the workbench or CLI. Run the server to use the browser interface; the hosted walkthrough linked above is a separate demonstration.

1. **Switch bench** opens the original PAD-07 exercise. Select physical seat `1,0` (Mark in). Its recorded press reports `[0,1]`, while the revision specifies `[0,2]`. Select a matrix cell to locate the physical seat in the chosen variant. This is inspection, not recording.
2. Try the untouched seat `0,0`. In the exercise only, enter the fictional bench observation “press, row 0, column 0,” your name and a note marked *exercise*. The seat becomes witnessed. The first seat still has its mismatch. At a real bench, transcribe the **independently observed** result; a typed keycode, key legend or expected value is not a matrix observation.
3. **Board files** starts a new job from two local QMK metadata JSONs. Enter the unit identifier; read each file's variants, then deliberately select the reference and the candidate build. Compare before recording. Don't pick `LAYOUT_all` just because it contains the most keys.
4. **Handoff** exports the evidence report, unresolved seats, a CLI case or a reopenable session. Save the session **before** moving to another unit/revision. The workbench neither reads keyboard events as test data nor communicates with the hardware.

[Full-size workstation](docs/media/workbench.png) · [Input fields, witness rules and recovery](docs/architecture.md) · [The maintainer use case](docs/research.md) · [21/24-seat upstream format check](docs/keyboard-control.md)

### Read one switch trace

**Mark in** stays at physical anchor `1,0` in both captures. Its *candidate design* calls for matrix row 0, column 2. The link on screen shows that declared address, **not** an electrical reading.

| Before · open discrepancy | After · named retest |
|---|---|
| [![Mark in has a recorded 0,1 reading but the selected design expects 0,2](docs/media/trace-before.png)](docs/media/trace-before.png) | [![The same physical seat with a reviewed 0,2 practice observation](docs/media/trace-after.png)](docs/media/trace-after.png) |
| The existing exercise record says `[0,1]`; the mismatch stays visible. | The exercise reviewer records a new `[0,2]` observation and acknowledges the address change. This clears **one seat**, not the board. |

**Use without a mouse:** Tab to the board or matrix, use the arrow keys to inspect nearby seats or occupied cells, and use Home/End for the first/last item. The seat picker is another way to reach a position. Selecting a location briefly traces the declared link; selecting from the matrix follows it in the other direction. With the system's reduced-motion setting, the line, labels and selected controls still show the relationship without the traveling effect. Navigation never records a test result.

<details>
<summary>See the same bench on a narrow screen</summary>

[![Narrow-screen view of the selected layout and its matrix](docs/media/narrow.png)](docs/media/narrow.png)

</details>

## Give the tester a sheet without the answers

```sh
node cli.mjs demo pad.json
node tools/bench-sheet.mjs pad.json blank-sheet.html
node tools/bench-sheet.mjs pad.json bench.tsv
```

The printable HTML and fillable TSV identify physical seats but do **not** prefill expected addresses. Keep the first line and column headings in the TSV. For a bench press, enter `press`, the zero-based row and column you observed, your name and a note. A confirmed vacant retired site uses `vacant` and empty coordinates. Set `reviewChanges` to `yes` only after checking the listed changes. Leave untested rows untouched. Use a fresh path to bring those new observations into a self-contained case:

```sh
node tools/bench-sheet.mjs pad.json --apply bench.tsv checked-pad.json
node cli.mjs audit checked-pad.json --out evidence.json --fail-on-findings
```

A mismatch is useful evidence; it can be recorded without clearing the seat. All output paths must be new: neither the CLI nor the worksheet tool overwrites an existing file. Keep the raw case as well as the report.

### Continue with untouched seats only

For a second pass, generate a worksheet containing only anchors that have **no observation records**:

```sh
node tools/bench-sheet.mjs checked-pad.json remaining.tsv --unobserved-only
node tools/bench-sheet.mjs checked-pad.json remaining.html --unobserved-only
node tools/bench-sheet.mjs checked-pad.json --apply remaining.tsv next-pad.json
```

Fill the TSV before applying it. The optional filter keeps the same blank fields and revision binding as a full worksheet. It excludes every seat with existing evidence, including mismatched, stale or blocked observations, because `--apply` only appends new records. Resolve and replace existing testimony explicitly in the workbench. An unobserved seat can still have a metadata issue; recording it does not remove that hold. If every seat already has evidence, filtered generation exits **2** with an explanatory message and writes no file. Without the flag, generation still includes all seats.

### CLI audit and exit codes

```sh
node cli.mjs audit pad.json
node cli.mjs audit pad.json --fail-on-findings --out evidence.json
node cli.mjs --help
```

An audit prints JSON to standard output unless `--out` supplies a new file path. Both option orders are accepted. `--out` requires a nonempty path; to use a filename beginning with `--`, prefix it with `./`, for example `--out ./--report.json`.

| Exit code | Meaning |
|---|---|
| `0` | The command succeeded. An audit requires all seats to be witnessed only when `--fail-on-findings` is set. |
| `2` | Invalid input, arguments or file operation. Missing output arguments are errors, not filenames for other options. |
| `3` | A strict audit completed and at least one seat remains unresolved. Its JSON report is still written. |

To continue on screen, choose **Handoff → Open CLI case** and open `checked-pad.json`, not `evidence.json`. The bench recomputes every seat from the embedded boards, unit and returned observations, so a mismatch remains open. The browser does not follow file paths in a case; `--apply` already embeds the sources. Use **Open session** instead for a versioned workbench session.

### Use existing native files

```json
{
  "title": "Assembly retest",
  "unitId": "BENCH-07",
  "baselineFile": "reference-keyboard.json",
  "candidateFile": "revision-keyboard.json",
  "baselineVariant": "LAYOUT_split",
  "candidateVariant": "LAYOUT_split",
  "observations": []
}
```

File references are relative to the case JSON, even when you run the CLI from another directory. Replace both variant names with actual keys in your files. You can embed `baseline`, `candidate` and `observations` directly, or use the corresponding `baselineFile`, `candidateFile` and `observationsFile` JSON references; do not supply both forms for the same input. Use complete metadata rather than an incomplete directory fragment that depends on QMK's parent/inheritance resolution.

### Supported scope

The bench supports axis-aligned rectangular seats on a simple matrix with explicit bounds, up to 64 rows and 64 columns. It does not infer matrix dimensions from the largest coordinate. Split keyboards, direct-pin scanning, custom scanning (including `matrix_pins.custom_lite`), ambiguous assignments and unsupported geometry remain blocked. See [the format and witness rules](docs/architecture.md) for the complete limits and status definitions.

The tool does not run firmware code, diagnose PCB faults or certify switch timing, safety or production readiness. A `witnessed` status means a named observation agrees with this specific unit and selected revision pair, with its listed changes reviewed.

## Development and verification

From a source checkout, use Node.js 22+ and Python 3.12+ for packaging:

```sh
npm run lint
npm test
npm run build
python tools/package_smoke.py
```

- **Lint** uses Node's JavaScript syntax checker and checks JSON plus text hygiene, including conflict markers, trailing whitespace and final newlines. It needs no installed packages and does not perform semantic JavaScript linting.
- **Tests** use the built-in `node:test` runner and run offline without installing dependencies. The optional pinned upstream control is skipped unless `KEYSEAT_NATIVE_JSON` points to the exact file documented in [the upstream format check](docs/keyboard-control.md); no test downloads it.
- **Build** runs `python tools/package.py`, producing the deterministic offline kit and `SHA256SUMS.txt` in `dist/`. It requires every file in `kit-members.json`, including the original media. A source copy with media removed can run lint and unit tests, but cannot produce a complete release kit.
- **Package smoke** rebuilds two ZIPs, compares their bytes, and audits the extracted example. Missing release members remain errors.

The separate browser suite requires the pinned development dependency and an installed Chrome browser:

```sh
npm ci --ignore-scripts
npm run test:browser
```

Set `CHROME_PATH` to select a Chrome/Chromium executable. CI runs lint, tests, build and the package smoke check on Ubuntu and Windows, plus the browser suite on Ubuntu; failures remain blocking. Compare a downloaded release kit to its `SHA256SUMS.txt`.

## 中文简介

Keyseat Witness 是本地运行的 QMK 键盘装配核对工具：比较指定的新旧布局，为独立测试人员生成不含期望矩阵答案的盲测表，再按实物编号登记具名观测与改版复核。使用 Node.js 22+ 执行 `node cli.mjs serve --port 0` 即可启动，无需安装运行时依赖。新增 `--unobserved-only` 可只生成尚无观测记录的键位；已有不符或过期记录需在工作台明确处理。严格审计有未完成项时返回 `3`，输入或参数错误返回 `2`。详见[完整中文说明](README.zh-CN.md)。

[MIT license](LICENSE). Independent, AI-assisted project, not an official QMK or KBDfans product.

[Printable sample worksheet for the fictional PAD-07](examples/PAD-07-blind.html) — included in the offline kit. Generate a new one for each real unit and selected variant.
