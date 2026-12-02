# System Shock 2 demo: current original gameplay, 2026-12-02

Task T-3446ed2f. Evidence: `scratch/runs/20261202-systemshock2-current-gameplay/`.
This is nonpublic emulator compatibility and performance preparation using the
original promotional demo. No redistribution or deployment is authorized.

All 37 registered files were present before running. Their sizes match the
inventory, and their SHA-256 values match the retained original extraction in
`shock/`. The executable matches
`029d79335d77d5d1e60cee53b27018ad8178a3e8e4de5a3c29d1b29f462b528c`.
The original CAB itself was not found in the checked fixture/run/cache paths;
its historical SHA-1 remains `efd1e87f5aa0fb9c810893ade9269a8dde9103ba`,
not a fresh installer verification. Nothing was fetched. CFG files, resources,
movies and executable bytes were preserved. Missing historical scratch evidence
was not treated as a regression.

The registered app is `system_shock2_demo`, executable
`c:\shock\shock2.exe`, working directory `c:\shock`. No mount overrides,
imported save, guest executable patch or CFG patch were used. A full
`flock /tmp/wine-build.lock bash tools/build.sh` passed. The retained tested
module SHA-256 is
`7c221afebdf8052d85667f61c2d2fa849b1350db56ada351abd61e6c09c26679`;
the recorded source diff and manifest identify the shared checkout's foreign WIP.
Every compiled source input matched the retained build facts.
Another worker's optional recorder/CLI scan-range support appeared between
snapshot qualification and recording. Exact phase source patches are retained;
no scan-range option was used here. All 234 pinned runtime host/helper files
still matched at final review. Shared source changes did not replace the
retained tested module.

## Personally inspected route

The first finite native-supervised run used the default service clock,
100000 blocks per batch, cooperative guest threads and entropy seed 3446.
All captures are the complete composited canvas, not automatically selected
raw DirectDraw surfaces.

| State | Actual batch / ordinary input |
| --- | --- |
| Main menu | 100, inspected `menu.png` |
| New Game | hover 100, down 105, up 110 at (480,50) |
| Difficulty screen | 240, inspected `difficulty.png`; batch 140 was a black transition |
| Start Game | hover 240, down 245, up 250 at (375,296) |
| Welcome to UNN | 350, inspected `welcome.png` |
| First Continue | hover 350, down 355, up 360 at (490,435) |
| Key reference | 460, inspected `key-reference.png` |
| Second Continue | down 460, up 465 at (490,435) |
| Transfer screen | 965, inspected `after-cards.png` |
| Textured first-person corridor | 1765, inspected `world-check.png` |
| Earned snapshot | 1766, `corridor.wasnap`, five instances and 19 host parts |
| Forward movement | numeric VK87 down 1766, up 1816; inspected `walk-forward.png` at 1817 |

The movement visibly approaches the blue doors and displays “4 Years Earlier —
Ramsey Recruitment Ctr.” Numeric VK68 was also held at 1817..1827;
`turn-right.png` was inspected at 1828, but no substantial turn or door-opening
claim is made. The first run quit normally: supervisor exit 0, no termination,
no leaked processes. The menu and instruction cards alone are not gameplay.

No GetCaps action, repair or diagnostic reconstruction was attempted. No
emulator/controller code change was made. This run establishes current CLI
rendering and ordinary forward movement; it does not qualify audio, browser
gameplay, mission completion or performance.

## Fixed-window qualification

An independent original boot with an explicit 200 ms batch clock passed the
maintained snapshot A/C/R check at batch 1766 with a 50-batch continuation.
Both final canvases were personally inspected and show the player near the
blue doors. The memory hash is `2396e828:b8f7d35b`, the crossing digest is
`bf12520d:6037805a`, and all 2,194,499 guest crossings and 19 host parts agree.
The final PNGs are byte-identical; all 22 non-META chunks agree on
the round trip. The redundant round-trip snapshot was removed only after
reconstruction with retained `R-meta.json` reproduced its full-file SHA-256.

The first recording launcher ended with outer status 143 while its game
remained alive. Its supervisor vanished without a receipt. The process scope
was closed, no endpoint was contacted, and identity-pinned TERM followed by
KILL removed the orphan. Its incomplete WARP was hashed and discarded. A
separate writer-only recording was deliberately stopped through its supervisor
after failing to complete a window within its investigation limit; cleanup
reported no leaks. These recordings are excluded.

A fresh recording using a broad maintained light-export override completed
the entire 1766..1816 window. Original boundary logs show exactly 10,000 guest
milliseconds and 12 presentation events. However, strict replay found event 846
after batch 1766: `d3d_shader_vm_compile` returned `0`, versus recorded
`0x4b8b5c`. The broad override omitted the synchronization before that nested
compiler call. This complete-END WARP is also excluded from qualification.
Its complete grammar/count audit and precise failing replay log are retained.

Two slot-admission attempts expired without starting an emulator/replay.
A fresh short control used the narrower maintained light pattern
`^(get_|has_|wnd_lookup_|is_|svc_|guest_to_wasm$)`: it skips frequent address
translation but preserves normal synchronization of shader compilation.
It did not complete its first recorded batch after more than three minutes.
The author stopped it through its finite native supervisor; TERM followed by
KILL closed the scope, with no leaks. Its incomplete WARP was hashed and
discarded. No recorder code was edited and no further runtime scope followed.

Current gameplay and exact snapshot equivalence are established, but no WARP
passes the required complete-END strict full-hash/count replay. The retained
complete failing WARP, pinned module, source patches, input and snapshot form
the precise reproducer for the compiler mismatch above. The slow conservative
controls are separate excluded attempts, not evidence that the game is broken.
The immutable `scratch/perf-suite/system_shock2_demo/recipe.json` is explicitly
`game-preparation`; it is not queued for measurement. A future task must qualify
a supported recording policy with a short strict control before recording the
full window. It must preserve shader compilation synchronization and prove
all-instance presentation boundaries, including the two retired instances.
No CPU or wall-FPS numbers were taken and no benchmark box was created.
