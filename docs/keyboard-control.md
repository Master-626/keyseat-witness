# Native metadata control: one board, two build options

The control uses the unmodified [KBDfans KBDPAD-MKII keyboard.json from QMK](https://raw.githubusercontent.com/qmk/qmk_firmware/261e936c14c7b732a2fd6c9bd2a5ac4f405a987f/keyboards/kbdfans/kbdpad/mk2/keyboard.json). It is a real metadata file, **not** physical bench evidence. No firmware was built, run or flashed. The third-party board definition is not redistributed in this project.

| Source | Expected |
|---|---|
| qmk/qmk_firmware revision | `261e936c14c7b732a2fd6c9bd2a5ac4f405a987f` |
| Original bytes / SHA-256 | 4,188 / `df6af473e81b6c9f9db62d7723c29f75a54734ee009fee11e2b984ab674eb815` |
| Declared matrix pins | 6 rows × 4 columns |
| `LAYOUT_numpad_6x4` selected on both sides | 21 physical seat records, all missing bench observations |
| `LAYOUT_ortho_6x4` selected on both sides | 24 physical seat records, all missing bench observations |

The layouts share 21 electrical addresses. For example, the numpad's right-side two-unit-high key differs in shape from the corresponding 1u ortho key. Shared cells between alternative **unassembled** layouts are normal; carrying them all into one duplicate check would produce false findings. Identical source and candidate metadata, in either selected variant, still do not prove an assembled unit works.

To reproduce: download the linked pinned file outside the checkout, without reformatting it. Set `KEYSEAT_NATIVE_JSON` to its local path and run `node --test tests/native.test.mjs` from the source checkout. Without the environment variable, this optional external control is skipped. It checks the original bytes, geometry counts, shared addresses, per-variant audit statuses and unchanged input hash. The release exercise and ordinary test suite instead use the project's own keyboard metadata.
