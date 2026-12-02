# Keyseat Witness

[![Keyseat Witness — selected physical layout and bench inspection](docs/media/cover.png)](https://master-626.github.io/keyseat-witness/)

[中文说明](README.zh-CN.md) · [Watch a real walkthrough](https://master-626.github.io/keyseat-witness/) · [Download the offline kit](https://github.com/Master-626/keyseat-witness/releases/tag/v1.0.0) · [Public tests](https://github.com/Master-626/keyseat-witness/actions/workflows/verify.yml)

**Which switches on *this assembled keyboard* have actually been checked against the new layout?** Pick the reference and candidate QMK variants for one identified unit. Inspect each physical seat, compare its old and new matrix address, and record the row/column an independent bench procedure reported. A matching drawing alone never counts as a witnessed switch.

## Start at the switch bench

Unzip the release and run `node cli.mjs serve --port 0` with **Node.js 22+**. Open the printed loopback address. No runtime packages, account, flashing tools or keyboard permissions are needed.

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

A mismatch is useful evidence; it can be recorded without clearing the seat. The strict audit exits **3** while any seat is unresolved, **2** on invalid input/usage/I/O, or **0** when all reported seats are witnessed. Without the strict flag, 0 means the audit ran. Keep the raw case as well as the report.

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

File references are relative to the case JSON. Replace both variant names with actual keys in your files. Use self-contained metadata rather than an incomplete directory fragment that depends on QMK's parent/inheritance resolution. The tool does not run firmware code, diagnose PCB faults or certify switch timing, safety or production readiness.

**For maintainers:** from a source checkout run `npm test` and `python tools/package_smoke.py`. The smoke check rebuilds and compares two ZIPs and audits the extracted exercise. `python tools/package.py` builds the release kit. Browser checks use `npm ci --ignore-scripts`, then `npm run test:browser` with Chrome (`CHROME_PATH` can select the executable). Compare the downloaded kit to the release's `SHA256SUMS.txt`.

[MIT license](LICENSE). Independent, AI-assisted project, not an official QMK or KBDfans product.

[Printable sample worksheet for the fictional PAD-07](examples/PAD-07-blind.html) — included in the offline kit. Generate a new one for each real unit and selected variant.
