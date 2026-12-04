# CD-DA nonzero TMSF position contract — 2026-12-04

One bounded Node control passes through the actual `createAudioHost().imports`
`mci_open`, `mci_command(MCI_SET/PLAY/STATUS/CLOSE)` production entry points.
No concrete defect was demonstrated; production and maintained tests stayed
read only, including foreign `lib/host-audio.js` WIP.

Coverage inspected before authoring:

- `test/test-cd-audio-mci.js:15` supplies an INDEX 00/01 pregap;
  lines 100–103 check its TOC, lines 195–201 play track 2 start to track 3
  start, and lines 217–223 accept approximately frame 37 during playback.
  Lines 225–231 check completion mode/notify, without exact endpoint position.
- `test/test-mci-status-options.js:66` exercises sequencer status options and
  dwReturn isolation, not CD TMSF positions.
- `test/test-web-media-import.js:433` checks ordinary next-track start 750
  and subsequent range; lines 449–467 check next/previous track selection.
  This browser route was read only and was not executed.
- `docs/design-byo-media.md:268` describes lazy CUE/BIN MSF/TMSF music;
  `docs/re-notes/civilization-2-mge.md:104` distinguishes data-track mounting.
  Existing Messiah no-media and Worms MSCDEX notes do not establish this
  successful nonzero-frame host contract.

Selected uncovered contract: a valid nonzero-frame FROM and TO within one
audio track, crossing the 75-frame second boundary. No duplicate next-track
fixture was authored. No standalone SEEK contract is claimed.

The single authored CUE has data sector [0,1), stored audio pregap [1,2),
and track 2 [2,81). Its audio file contains 80 raw 2352-byte sectors with
INDEX 01 at file sector 1. Literal packed FROM `0x4a000002` is track 2
00:00:74, absolute sector 76; TO `0x02010002` is track 2 00:01:02,
absolute sector 79. These are independent literal expectations, without
using or copying a production position converter.

The inert MCI clock advances 1000 → 1020 → 1040 ms. Actual STATUS reports
absolute sectors 76 → 77 → 79 and packed values `0x4a000002` →
`0x00010002` → `0x02010002`; the last position is stopped. Whole-arena
comparisons show only STATUS dwReturn changes. Actual decode selects file
sectors 75–77, producing 1764 stereo PCM frames at 44100 Hz. Six literal
sample boundary pairs are checked, with left values .25/.5/.75 and opposite
right values; adjoining authored sectors are silent. Only audio.bin is loaded.

Audio nodes and timers are inert JavaScript objects; the MCI clock is
explicitly controllable. No device, browser, WASM execution, emulator, game,
capture, media acquisition, benchmark, Boat box, or workers were used.
Assertions establish host state and selected decoded bytes/values only.
Windows driver endpoint/pregap/seek semantics, audibility, and original game
behavior remain unknown; no native Windows equivalence is inferred.

Evidence: `scratch/runs/20261204-cdda-track-position-contract/` contains
`control.cjs`, `control.log`, exact Git/source pins, relevant foreign binary
diff, preservation receipt and this note's recovery patch. Reproduce with
`node scratch/runs/20261204-cdda-track-position-contract/control.cjs` from
the pinned checkout plus retained foreign patch. The fixture is generated in
memory by that script; no game media or source snapshot is retained.
Only this note is committed. No code change means no full build is required.
