# Reading an assembly case

Keyseat Witness answers a limited question: for one identified assembly and one chosen revision pair, which physical switch positions have a matching bench observation? Three things must agree: the selected design, the operator's independent observation, and the record of which changes were reviewed.

## Physical seat vs electrical cell

A **seat** is a physical anchor `x,y` in QMK layout units, written as `"2.5,1"` for example. A **cell** is `[row,column]`, zero-based integers. They are different coordinate systems. Labels, key legends and array indices do not identify a seat. Swapping electrical addresses at two fixed anchors creates two changes. Moving a position creates an old anchor and a new one; a witness at the new seat does not prove the old site is vacant.

Only native elements of the two explicitly selected `layouts[name].layout` arrays are compared. Compare rectangles by anchor and their `w,h` envelope (defaults 1u each); retain native array index, label and declared cell. Report additions, retirements and changes to cell, geometry, index or label. Do not merge layout options just because both appear in the same metadata file. The **union of anchors** is for reviewing two selected versions, not another build variant.

## Format and coverage

- Supply complete standalone JSON objects, not firmware source or unresolved fragments. `matrix_size` with `rows,cols` or plain `matrix_pins.rows,cols` supplies matrix bounds. Conflicting declarations or unknown bounds prevent acceptance; the highest observed address is not proof of dimensions.
- Choose a concrete named variant in each file. The aggregate `LAYOUT_all` is rejected even if a given board could build it. If a port has no supported concrete variant, request metadata for the actual build. Do not strip or rename a layout simply to bypass this check.
- This version handles rectangular, axis-aligned switch positions on a bounded simple matrix. Duplicate addresses or anchors within a selected layout, intersecting envelopes, out-of-range cells, unsupported rotations/pivots, ISO-like shapes, and custom/direct/split scanning cannot be signed off by a bench note. Custom scanning includes both `matrix_pins.custom` and `matrix_pins.custom_lite` in either source. A variant named `LAYOUT_split` in the example describes a split key option on a single controller, not a split keyboard transport.
- Each selected array supports up to 512 seats, matrix dimensions up to 64 per axis and up to 2,048 witness entries per case. A structurally invalid case is reported as an error rather than silently guessing what a key definition meant.

## Create and interpret witness records

First run the audit with an empty `observations` array to get the current `sourceId`; the UI and worksheet fill this binding automatically. A press entry contains `seat, sourceId, kind, cell, reviewer, note, reviewChanges`. For a separate retired anchor, use `kind:"vacant", cell:null` only after checking physically for the absence of a switch. If part of the old footprint overlaps a current occupied seat, this rectangular model cannot distinguish vacancy and leaves it blocked.

| Status | Meaning |
|---|---|
| `missing` | No observation at an unchanged seat. Identical source files do not clear it. |
| `changed` | A change is awaiting a physical observation or explicit review of the listed changes. A matching row/column alone does not acknowledge a width or key-order change. |
| `mismatch` | Recorded press differs from the new declared cell, or a retired position was reported pressed. Keep the discrepancy in the handoff, then inspect and retest; do not rewrite the result to match the design. |
| `blocked` | Ambiguous/unsupported metadata or unusable/conflicting testimony. Duplicate entries for a seat or the same observed cell claimed at multiple seats do not resolve by entry order. Check all involved positions. |
| `stale` | A recorded observation is bound to a different source/unit/variant combination. Do not carry it onto a different revision or unit. |
| `witnessed` | A named observation plus note matches this source, and any listed design changes have been explicitly reviewed. No electronics diagnosis or keycode interpretation is implied. |

**Worked example:** in PAD-07, Index at `0,0` starts missing; record a fictional `[0,0]` observation to practice. Hold at `3,0` already has a fictional witness. Mark in at `1,0` still reports the old address `[0,1]`, and Zoom at `1,1` changed width. In a real job, investigate and retest Mark in before replacing the reading; for Zoom, check the changed envelope as well as the cell before explicitly acknowledging the change. None of these steps fixes or certifies the unit.

## Work with a separate tester

Use `tools/bench-sheet.mjs` to produce an HTML page for paper or an editable TSV. Neither exposes the expected matrix address or prefills witnesses. The TSV identifies the source in its first line; below that, each row has **seat, kind, row, column, reviewer, note, reviewChanges**. Enter `press` and two zero-based integers, or `vacant` with both number fields blank for an inspected retired site. Give a name and a short method/result. Enter `yes` for change review only after inspecting it; an empty field or `no` does not acknowledge changes. The worksheet is tab-delimited; keep free-text entries on one line and do not put tabs in a note.

For a later tester, append `--unobserved-only` to either generation command, for example `node tools/bench-sheet.mjs case.json remaining.tsv --unobserved-only`. This includes exactly the rows whose observation list is empty, preserving their order and the existing v1 file format. Rows with any prior evidence are omitted regardless of status. The filter is not accepted with `--apply`; it does not authorize replacing observations or bypass metadata holds. If no unobserved rows remain, generation exits 2 and creates no file. Default generation remains an all-seat worksheet.

`--apply` imports new rows into a **new, self-contained case**, not into either metadata file. It rejects an empty return, stale binding, altered header, duplicate/unknown seats, malformed fields or a filled line for a seat with existing testimony. Blank rows remain unobserved unless they already had an entry in the source case. Correct the TSV and rerun using a fresh output name. To change existing testimony, resolve the old observation in the workbench rather than silently overwriting it on import.

To finish the shift in the graphical bench, use **Handoff → Open CLI case** on the self-contained output. Board metadata and observations are read from that file; no paths are resolved in the browser. This re-runs the audit rather than trusting a printed/exported status. It is deliberately separate from **Open session**, which checks the saved session's binding.

## State, privacy and recovery

The browser and CLI call the same deterministic `analyze(case)` function in `src/engine.mjs`. SHA-256 fingerprints cover canonical parsed board objects (sorted object keys; array order preserved). `sourceId` additionally binds the case title, unit identifier and selected variant pair; `auditId` covers that source and the normalized ordered observations. Whitespace changes in raw JSON are not new hardware evidence. Fingerprints detect accidental mismatches; they are not identity signatures.

Draft imports are separate from the active case: keep the last valid comparison if parsing fails. Changing unit, revision or variant should start a new set of witnesses. Save the current **session** before replacing it. The workbench can reopen its versioned session and validate its bindings. Export a **raw case** to use the Node CLI or generate worksheets. Export the **evidence report** and **unresolved CSV** for the receiving reviewer; they are results, not sessions. Browser state is not a substitute for a saved file. The local server is loopback-only and serves product assets; the desk does not connect to a keyboard, flash firmware, collect typed key events, upload private board data or change the inputs.
