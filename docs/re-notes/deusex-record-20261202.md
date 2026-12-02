# Deus Ex demo: Training snapshot and WARP, 2026-12-02

Evidence for this single-task recording is retained in
`scratch/runs/20261202-deusex-record-quietqueue/`. This is Windows 98 guest
input/rendering compatibility engineering. No real-user input is captured,
and no guest binary or emulator source patch was needed for the observed route.

Before execution, no other Deus Ex author or guest process was live. Historical
endpoints were left closed. The current registered original manifest again
matches all 112 retained media hashes, 14 native DLL pins, and the maintained
EXE/Core.dll/Entry.dx pins. No files were fetched. Other media hashes are
observations, not independently authenticated original-media pins.

The shorter route is now demonstrated, rather than presumed from the prior
proposal: Escape842, mousemove1267, relative move1437, held centre press1500
through1540. At2040 the Training hall and HUD were personally inspected.
W2050..2180 moved JC to the first unlocked door, inspected at2190. I2200..2201
opened the inventory, inspected at2250; Escape2260..2261 closed it, and the
same door/HUD were inspected at2320. Failed historical clicks and exploratory
menu keys were omitted. Inputs and selected named screenshots are retained.

The tested base module is
`d2632d50d1168c2f6244b7a18b1eacdd4ebc13b12a840552c9d23c16343fc1f9`.
It was copied after the shared build advanced; the earlier `c343bec4` module
was not used for this task. Initial source commit, binary diff, source-file
hashes, exact module and matching region mirror are retained. The mirror can
be recovered from that commit plus patch; `WINE_REGION_MAP` pins it for later
scopes. Each subsequent scope records its current source identity separately.

Run A saved the first-door gameplay snapshot at2340 and continued to2360.
Fresh A/C/R verification passed: exact full-memory hash, 836786 import
crossings and their digest, all nineteen host-part digests, identical end PNG,
and all twenty-two non-META snapshot chunks equal on round trip. There are
four saved instances. A/C/R reports, commands and native receipts are retained.
The requested canonical `scratch/perf-suite/deusex_demo/` entry now passes
the actual perf-suite recipe loader.
The registered app is `deus_ex_demo`; the requested suite-directory spelling
is an alias, and the separate historical preparation is preserved.

The actual WARP covers2340..2390. An ordinary post-restore `tick-ms:200`
input at2340 changes the saved25ms cadence; S2350..2370 is balanced within
the window. The measured guest counters at the exact recorder boundaries are
58475..68300, giving **9825 guest-ms**, and presentation frame ends731..751,
giving **20 presentations**. These values are not inferred from batch count.
The final screenshot was personally inspected: JC retreated into the hall,
with the first door distant again and the transmission/HUD progressing.

Complete-window Node replay, with a constant clock and no CPU collection,
passed the full-memory hash **2926190961:1366906102**. It covers316 run calls,
7960 export crossings, 2516937 import crossings, 307 memory events/2170 bytes,
and four instances. Sidecar import/export sums, run count, memory bytes,
instances, actual boundaries, segments and file size all match. The WARP is
one complete154546020-byte file, with no continuation segments. Recording
source-file hashes were unchanged at the post-run check.

The canonical recipe SHA-256 is
`ba189474fd653057066c1ab1e94a89a5e1a620ca8727c8ee642708e23fadf69b`.
It pins the snapshot, exact snapshot twin, WARP, full input, recording source
commit/patch and reviewed capture evidence. The snapshot twin SHA-256 is
`24eb6a40fbb1d6e2135db6b4375ad48a36b13438e314664311e554f11bfffa76`;
it must not be replaced with a plain gexport twin. Run-local finite launchers,
literal command vectors, region mirror, source manifests/patches and media
identities retain the recovery recipe without copying the game or source tree.
Exact completed identities were queued on the board to the sole
`bench-native-receipts` worker. Quiet native timing remains pending.

One failed harness scope is preserved: initial R omitted `--max-batches`, so
the default200 ceiling was already below restored2340. It exited3 without
advancing or saving, with no leaks; the fresh R2 scope used2361 and passed.
The standalone chunk checker initially ran under default Node20, which cannot
decode this zstd snapshot. Running that offline checker under Node24 passed;
no guest scope was retried for that decoder invocation error. All guest/replay
scopes are closed. No snapshot refusal or emulator failure was established.

All game scopes use the weighted one-slot admission helper and independent
finite native supervision. No ops CPU performance measurements or benchmark
boxes were created. Box ID/state/expiry/stop receipt are all null. Quiet timing
belongs exclusively to the ONE bench worker. No browser, combat, completion,
audible-quality or measured-FPS claim is made by this recording task.
