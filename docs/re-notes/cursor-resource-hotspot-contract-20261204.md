# Guest cursor resource dimensions and hotspots — 2026-12-04

Two bounded host controls pass; no concrete defect established for the selected
classic 9×1 resource contract. Source and maintained tests stayed read-only.
Evidence: `scratch/runs/20261204-cursor-resource-hotspot-contract/` contains
`check.cjs`, `check.log`, `checks.json`, exact source pins, relevant foreign
binary diff, note recovery patch and final preservation/publication receipts.
`result.json` is written last. This is emulated Windows cursor compatibility
for original guest programs, not capture of real-user input.

## Reachable production path

`src/main.watx` includes `09a4b-handlers-cursor-icon.wat`; its LoadCursorA
encodes an ordinal application resource as `0x680000 | id`.
`09a-handlers1-user.wat:$set_cursor_internal` calls `host_set_cursor` when
`cursor_push` does not supply a built image. `lib/host-window.js:set_cursor`
recognizes that resource tag and calls the helper supplied by
`lib/host-imports.js:createHostImports`. The actual private chain is
`_cursorCssForHandle` → `_decodeCursorResource` → `_readRsrcBytes`.
It reads GROUP_CURSOR and CURSOR from the supplied guest-memory exports,
extracts LOCALHEADER hotspot words, derives dimensions from the DIB, and
packages a CUR data URL into the canvas cursor style.

The finite Node check invokes public `host.load_cursor(1,77)` and then
`host.set_cursor(handle)` from the actual `createHostImports` result. A tiny
ArrayBuffer holds authored resource bytes; data-backed recording exports
provide only resource lookup and last-size dependencies. A recording canvas
style receives the actual CSS. No private decoder is exported, copied,
reimplemented or intercepted. The WAT callers above were inspected, not
executed. No canvas image decoder or PNG encoder runs on this resource path.

## Existing coverage and selected gap

`test/test-cursor-icon-indirect.js` covers classic 4×4 LOCALHEADER hotspots
`(1,2)` and `(3,0)`, and 8×8 requested-size scaling to `(2,4)`, through
CreateIconFromResourceEx and `set_cursor_image`. Its actual host packaging
checks exercise built images. `test/test-win16-native-cursor-publication.js`
and `test/helpers/ne-native-cursor-image.js` cover native NE 8×8 resources,
module ownership and published images; see
`win16-native-cursor-publication-20261114.md`. Those suites were inspected,
not run, because this assignment forbids WASM execution.

That maintained coverage does not establish the selected odd-width,
non-square 9×1 GROUP_CURSOR fallback with origin and final-column hotspots.
Exactly two tiny valid monochrome resources were authored. Each has a
40-byte INFO header, two RGBQUADs, one DWORD XOR row, one DWORD AND row,
and a four-byte LOCALHEADER: 60 resource bytes. The single-entry group uses
WORD width 9, doubled height 2, planes 1, bit count 1, byte count 60 and
image ordinal 101. No mask/color matrix was repeated.

| Control | Literal dimensions | Literal hotspot | Complete expected CUR header (hex) | Outcome |
| --- | --- | --- | --- | --- |
| Origin | 9×1 | 0,0 | `00000200010009010200000000003800000016000000` | PASS |
| Last column | 9×1 | 8,0 | `00000200010009010200080000003800000016000000` | PASS |

Both outputs contain 78 bytes: 22-byte directory/entry plus the unchanged
56-byte DIB. The complete header expectations independently spell out cursor
type 2, count 1, dimensions 9×1, color count 2, reserved zero, hotspot,
image length 56 and offset 22. The actual CSS has the corresponding literal
hotspot. Each control records exactly the lookups `(12,77)`, `(1,101)` and
one style write, and asserts the entire input memory remains unchanged.
The script contains literal expected headers rather than computing them
with the production packing algorithm.

## Limits and closure

This establishes host resource packaging and the CSS assignment only.
Browser decoding, visible native cursor pixels, DrawIcon/DrawIconEx, Windows
reference semantics, and original-game progress remain untested. No Wine
reference was used. No malformed input, modern extension, pointer-lock,
hover, cursor lifecycle or audio work was performed. Other dimension/hotspot
values are outside this finite check.

Only this note is published. No build is required for a note-only change.
Foreign host-imports, host-window, renderer and relevant caller WIP are
preserved by exact pins and binary-diff comparison. Recovery uses recorded
Git HEAD plus the relevant foreign diff and the owned new-note patch; no
source-tree snapshot was made. No production fix or new maintained test is
needed for these passing controls.

No WASM/emulator/browser/game/capture/media copy/download/disassembly,
benchmark, Boat box or worker was launched. Disk remained above 6 GB.
There are no fixture files outside the retained check, timers or test child
processes; the task board watcher is retired before release. Box ID, state,
expiry, creation/deletion times and stop receipt are all null.
