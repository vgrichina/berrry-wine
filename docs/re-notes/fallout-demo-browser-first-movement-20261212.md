# Fallout demo: current default browser, first walk, 2026-12-12

One fresh registered `fallout_demo` browser run reached New Game, the default
Max Stone outdoor map, and one short walk. No loading, palette, GDI or input
blocker was reproduced, so this task changes documentation only. It stops at
the first released response; no second movement, conversation, combat, NPC
interaction, quest, loot or deeper route was attempted.

Evidence: `scratch/runs/fallout-demo-browser-first-movement-20261212T4460/`.
The earlier CLI movement and historical browser captures supplied route hints
only. This run imported no module, snapshot, save, configuration or registry
state from those runs. All input was ordinary browser input to the emulated
Win98 guest; no real user's input was captured.

The actual served module was freshly built with Node 24.18.1 under
`flock /tmp/wine-build.lock bash tools/build.sh`, SHA-256
`cd2359db039d37b1f98202edadbf3c1ca61a94791ccf12ac0ab957991bfb3dec`
(2,798,738 bytes). All 158 compiler inputs and 2,185 runtime source inputs
matched published main `c93a300f3eb9ec9fddae96972b543158fb8788cd` before
the original launch. Compilation initially included FileSize4456's then
uncommitted changes; the original waited for their exact publication. The
retained binary patch records that chronology. Postflight verified 181 served
static/bundle members, two decoded bundles, and 28 supplemental published Git
inputs. No runtime source changed between pinning and postflight.

The registered capacity remains **5,000,000 blocks/s**. Audio, rendering,
Threads, Auto slice, clock and CPU/optimizer settings were left at browser
defaults. Threads was checked; the actual primary used the Worker backend,
endpoint 1, with 512 MiB. No clock/RAM/rate override, optimizer disable,
guest patch, private-state write or fake API was used. The existing capacity
timer regression passed unchanged. Its modeled CLI service capacity is not
a measurement of browser execution speed.

All 17 locally installed original files remained unchanged. The EXE and DAT
matched both the recorded SHA-1 observations in `sources.md` and the SHA-256
pins below. The package source remains the manifest's original Archive.org
`FalloutDemo/falldemo.zip`, SHA-1
`214c6b8931f75aa2a9a11f521a26b0cb8e565ad9`. The archive was absent and its
identity was not independently reverified. No fetch, alternate DLL, newer
version, retail/Fallout 2 file, media mutation or new terms acceptance occurred.

| Original payload | Bytes | SHA-256 |
|---|---:|---|
| `Falldemo.exe` | 991744 | `2a123702fed34517447b2e7bb6cc81123e1be49fbe4bc4b6328e1c6d8365924d` |
| `Falldemo.dat` | 22073505 | `fc6777ba24f1243f17b93e4d17d3b341ceffefb8c98d6ab07097e29978a95e01` |

The original README specifies directory-preserving ZIP extraction and running
`FALLDEMO.EXE`; this package has no game installer. Existing extraction is
distinct from native installer acceptance, which this task does not claim.
Generated guest state stayed in the fresh run-only VFS/temporary profile;
the profile was removed after normal closure.

The proven execution-path controller adapter was reused. Authored checks
verified capture, trusted balanced press/release (503 ms), all startup stages,
an import failure, the unchanged 20-second Worker readiness timeout, and
retirement. Pending/loading states and generic 404 responses stayed
nonterminal; real PE, Worker, page and cancellation failures were terminal.
The actual controller, native supervisor, browser and live endpoint determined
the lease. No auxiliary ancestor was substituted for the primary lease.

Personally inspected original captures establish the route:

1. `02-menu-ready.png`: visible New Game menu, followed by paired N.
2. `03-new-game-n.png`: Max Stone and Take, followed by paired T.
3. `04-take-default-t.png`: visible default-character notice, followed by
   paired Enter. The loading frame was allowed to finish without more input.
4. `06-neutral-map-a.png` and `07-neutral-map-b.png`: actual outdoor map and
   blue-suit player at the same fixed-terrain position. Ambient floating text
   disappeared and another NPC moved without input; neither is player proof.
5. `08-clear-ground-red-hex.png`: native movement red hex on clear ground
   left of the player, after an ordinary hover at client (308,461).
6. `09-one-walk-first-response.png`: one balanced left click at that hex,
   held **540 ms**, then release and pointer withdrawal. The blue-suit player
   is displaced left/up relative to the terrain; all buttons/keys are up and
   the input queue is empty. The driver stopped immediately after this sample.

Pointer withdrawal to client (900,600) incidentally caused horizontal edge
scrolling. **Raw screen displacement is not the walk measurement.** Read-only
PNG alignment finds a terrain translation of (-209,0) CSS pixels, with 94.48%
of 12,105 sampled terrain pixels matching exactly. The player blue-mask
centroid changed from (396.53,456.87) to (104.67,441.90): after subtracting
terrain translation, displacement is approximately **(-82.86,-14.97) CSS
pixels**, or (-88.83,-16.05) native pixels. The two neutral player masks were
identical. This separates walking from camera scrolling, idle animation,
floating NPC text and cursor preview. No deliberate camera tour or corrective
input followed. Persistence means the released in-process response, not
save/reload durability.

Full build, LoadPE caller gate, Worker startup, launch progress, Fallout
capacity/timer, startup clock and batch clock checks passed. The separate
existing `test-relative-outside-viewport.cjs` remains RED on the unchanged
baseline; its log is retained, and neither its test nor implementation was
changed. There was no new production regression or RED/GREEN fix to claim.

Normal Stop released the guest memory with no pinned-memory report. Browser
exit was 0 with both stdout/stderr EOFs; controller/native exit was 0 and the
native supervisor reported no tracked leaks. Collectors reported no errors,
page/Worker exceptions or page crashes; their sole terminal event was normal
browser close. Fine-grained nested-renderer/voice ACKs and separate supervisor
EOF coverage for regular-file logs remain unknown.

The UI retained WebGL/default software quality, but the actual browser GPU
reports ANGLE/Mesa **llvmpipe software rendering**. No FPS, performance or
audio-quality claim follows from this run. CI status is recorded separately
in the run evidence; local checks do not imply queued or passing CI.
