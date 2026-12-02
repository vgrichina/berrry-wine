# Alpha Centauri demo: fresh clean-module gameplay, 2026-12-02

Task T-797f7d86; original Windows 98 game compatibility, rendering and input
inside Wine Assembly. Evidence lives in
`scratch/runs/20261202-alpha-centauri-clean-gameplay/`.

The full `flock /tmp/wine-build.lock bash tools/build.sh` build passed.
Its 152 compiler inputs matched the actual files before launch. DirectX
source `src/09a8-handlers-directx.wat` matched tracked HEAD and compiler facts:
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The retained fresh base module is
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
its independently derived snapshot twin is
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
No historical capsule or rejected GetCaps input was used.

All 512 registered official 100-turn demo manifest references matched their
declared sizes and the SHA-256 pins from released preparation `37ab5d946`.
The original EXE is `de395aadf1d46ad49dcde4db8215b2c0bd8f4ab758e6c98789d27c9e8103d6e4`.
Media remained in its existing registered location; no acquisition or asset
changes were needed. The desktop is 1024×768.

## First gameplay qualification blocker

The original reached the named base and Scout interface, but **Scout movement
and a stable representative turn were not earned**. No compatibility fix was
made: the cause of the input/presentation failure is unresolved.

I personally inspected the complete 1024×768 captures. Welcome was actually
visible at batch 1024 (batch 512 was the Firaxis logo), and the main menu at
1160. Quick Start produced Deirdre's Planetfall at 1552. After accepting it,
1688 was still the landing animation; the base-name dialog appeared at 1944.
Accepting Gaia's Landing exposed the founding tutorial at 2080. Its Close
button was pressed at 2080 and released at 2088.

VK 102 / numpad 6 was pressed/released at 2152/2160, then 3056/3064 after
more settling. The actual host input consumer logged both key pairs. The
screen reached MY 2101, but these captures did not prove displacement or map
revelation. Several captures show the map area as a black diamond grid while
the lower UI/minimap remain. Pointer withdrawal and another 512 batches did
not establish movement. An intermediate visual interpretation that capture
11 restored the terrain was corrected: captures 11 and 15 have identical
SHA-256 `96323762acb6f2212ea782b6f3be0d2c1ff2ed02d9eb5067cc61f8b177c9f724`.

The most useful reproduction bracket is:

| Batch | Ordinary action / inspected result |
|---|---|
| 3832 / 3840 | Click/release Scout roster icon (242,723). |
| 3968 | `14-scout-selected.png`: Gaia's Landing and Scout visible; Scout panel `(44,22)`, Moves 1, No Orders, MY 2101. |
| 3968 / 4000 | Numpad 6 down/up, held for 32 batches. Both consumed with focus `0x10001`. |
| 4256 | `15-selected-east.png`: terrain absent; Scout panel still `(44,22)`, Moves 1, No Orders. No supply-pod hint or proven revelation. |

This establishes a current route blocker, without assigning a root cause or
claiming a regression from historical modules. Key consumption is not proof
of completed guest command handling. The unsupported `input-state` query
reported that it needs `--trace-input-dispatch`; it is not counted as input
evidence. The ordinary renderer snapshot reports physicalUp true, focus/main
`0x10001`, no capture or modal window, and zero frozen credits.

`diagnostic.wasnap` was saved at 4257: three cooperative instances, 19 host
parts, fixed 512 MiB shared memory. It is a **diagnostic checkpoint**, not an
accepted gameplay S. Its decoded run-loop has empty scheduled/cross-thread
queues and null current/input queues. No A/C/R, WARP, full-hash/count replay,
presentation denominator or quiet timing queue was produced.

## Exact evidence and recovery

`original-command.json` plus `original-input.ndjson` is the exact executed
command/transcript. `reproducer.json` also provides an explicitly unexecuted
scheduled translation. Do not overwrite the retained outputs when reproducing.
Use the pinned Node 24.18.1 binary and retained `base.wasm`, finite
`tools/native-supervise.cjs` supervision and one free common emulator slot.
The snapshot requires Node zstd support. Git commit
`74238d9b1a11372d7be730a58eccb1aa8193b7db` plus `source.patch`,
`runtime-source.patch` and `runtime-new-files.patch` recover the relevant
source. `provenance.json` and `watx-facts.json` pin all compiled inputs and
the independently checked base/snapshot/unshared twins. Preserve the existing
media by the 512 hashes in `media-provenance.json`; do not copy it into evidence.

Postflight: all 152 compiler inputs and all 512 original media references
remained unchanged; all 135 actually loaded JS modules matched their recorded
bytes. Two compiler helpers changed concurrently but neither was loaded by
the `--no-build` original. The retained compiled module was unchanged.

The first provenance helper exceeded Git's default output buffer before a
build. A later supervised helper failed its file listing before spawning the
emulator. Both are disclosed in `prelaunch-failures.json`; the failed scope
was permanently closed. The separate original scope then exited 0 with both
stdout/stderr EOF, supervisor exit 0, leaked false, and every tracked PID
absent. No stale endpoint existed (stdin only). Offline snapshot inspection
also needed the pinned Node 24 and a BigInt-aware JSON writer; those helper
errors caused no further game execution.

The maintained suite entry remains `kind: game-preparation`; the normal
measurement loader refuses it. No CPU or wall-FPS measurement is taken on this
box. Box ID/state/expiry/create/delete/stop receipt are all null. No workers,
Wine, Python, guest patches, cheats, asset edits or deployment. Foreign WIP
was preserved. This docs-only change is explicitly committed and published;
publication receipts and `result.json` are written last in the run folder,
then ownership is released and this single task stops.
