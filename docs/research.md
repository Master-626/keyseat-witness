# Why check the assembled variant?

A keyboard PCB can accept more than one physical arrangement. A single switch in a wide bottom row or two switches in a split row may use alternate footprints. The list of choices in design metadata is not a record of what was fitted to a particular unit.

In [QMK issue #25211](https://github.com/qmk/qmk_firmware/issues/25211), the proposer describes the explosion of combinations and the reuse of a matrix coordinate at different physical locations across valid options. The proposed restructuring is **not** the accepted QMK format; the issue was closed as not planned. Keyseat Witness does not implement that proposal. Our inference is narrower: an assembly review should specify the two variants being compared, and require a separate bench observation tied to a physical position.

| Question on the bench | Appropriate tool or record |
|---|---|
| Which keycodes belong in a keymap? | [QMK Configurator](https://config.qmk.fm/) and its [layout support documentation](https://docs.qmk.fm/reference_configurator_support). Its mapping and rendering are useful inputs, not a witness that this unit produced a particular electrical row/column. |
| How does native QMK metadata describe a layout? | The [QMK metadata reference](https://docs.qmk.fm/reference_info_json) covers layout objects, physical coordinates and matrix addresses. [Keyboard guidelines](https://docs.qmk.fm/hardware_keyboard_guidelines) explain why the union layout can be physically unbuildable. |
| Do positions on this *assembled unit* match the selected revision? | Use a trusted shop procedure for the observations. Keyseat Witness records the selected variants, reported row/column or vacancy, change review and remaining checks, without listening to keyboard input. |

The demo uses original fictional metadata and observations. The [pinned control](keyboard-control.md) exercises two variants of a real keyboard definition separately; it does not represent a physical test of that keyboard.
