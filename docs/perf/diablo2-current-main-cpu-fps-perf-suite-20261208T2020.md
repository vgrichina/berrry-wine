# Diablo II: current-main D3DIM presentation integration blocker

The default `diablo2_demo` route reaches playable Rogue Encampment on published
main `e8b3ba212c003c4113d999b53966e339eb7d2494`, but the existing authoritative
DirectDraw publication adapter cannot supply its presentation denominator.
An actual completed compositor publication is observed with `directDraw: []`
and zero eligible DD presentations. **Tier A performance remains incomplete;
CPU and FPS are null.** No WARP or benchmark box was created.

This is Windows 98 emulator compatibility/performance engineering, using
ordinary guest input and read-only state inspection. There is no Blood Moor,
Den, quest, encounter, loot or checkpoint progression objective. No game
binary, guest memory, fingerprint, renderer selection or generic perf file was
changed. Evidence is under
`scratch/runs/diablo2-current-main-cpu-fps-perf-suite-20261208T2020/`.

## Fresh source, media and known town

All 25 registered installed files match the immutable historical fixture:
135,378,002 bytes, including the original EXE SHA-256
`d0aa0d30b55f8313e04026cca560ef0d178ee76b2ece6c3ccdc1fca4af46b3f1`.
The exact manifest was checked before execution and again afterwards. There
was no download, media copy, Wine reference run or historical save import.

The shared canonical module is `fa36c99757de8a3e6033d1a9cce697d3e595d56f02a320d6336483568513a96c`,
2,706,932 bytes. Its existing Heroes2008 compilation receipt and module are
referenced rather than duplicated. All 155 compiler input hashes independently
match the published e8 source inventory. The actual compiled snapshot twin is
2,763,828 bytes, SHA-256
`218c0842654a32eedead87b8c7d2a1cb1e2a6a5a6c157243c5d48ba80e38ceb4`.
Node is v24.22.1 at `/opt/actions-runner/externals/node24/bin/node`.

Disclosed task-local immutable Git reads pin the actual host, CLI, libraries,
helpers and Worker reads to e8. Source inventories contain blob IDs, sizes and
hashes, not a source archive. Unrelated shared WIP is excluded from gameplay
and retained separately as a binary diff. The separate locked full workspace
build passes; its WIP-containing output was never used for these game runs.

Two fresh ordinary routes reach town at batch3384, then perform the existing
ground movement. Equal44-batch intervals change6,950 idle pixels versus250,283
movement pixels. Both save at quiet3475, continue40 and acknowledge normal
QUIT at3515 with exit0, no signal and released inputs. The second route enables
`--live-present` from startup. The initial seed lacked that execution flag;
an actual attempted load with it refuses fingerprint equality. That failure
is preserved. No fingerprint was rewritten. Only the newest necessary seed
is retained; its recorded exact arguments are authoritative.

Full restoration of the retained live-present seed passes **after every host
serializer and before STEP**: every byte of536,870,912-byte memory including
zero pages, all4,415 mutable globals in each of the3 ordered META-identified
instances, zero run depth, and all19 complete canonical JSON parts/every blob.
Digests alone do not substitute for those comparisons.

## Actual renderer and two presentation findings

Registry `Render=1` selects and successfully initializes `d2direct3d.dll`.
Current main implements D3DIM on GPU stream v2; without `--headless-gl`, the
executor is software. The actual saved renderer window is `Diablo II`,
hwnd65537, with `_dxFrameLayer` and `_gpuFrameLayer` both
`api=d3dim-gps`, `kind=gpu`. This is not a claim that the game selects the
DirectDraw renderer. Native GPS draw/present counters and stream sequence
numbers are diagnostics, not the presentation-event denominator.

The diagnostic uses the unchanged authoritative DD publication adapter from
local commit `d7b8d69d92127f3fc9eb6cf6e3a128989ab6ce43`, explicitly declared
in its immutable source inventory. Task-local wiring attaches it to the real
main host after restore. It does not install the expensive crossing observer.

1. **Actual ordinary10,000-guest-ms window3475..3525:** 50 batches at the
   established50,000-block/200ms cadence, with two balanced known-town ground
   clicks. Both inputs are consumed and dispatched. A real END snapshot3525
   is saved. The authoritative ledger records0 publications and0 eligible DD
   presentations; the canonical renderer publication sequence stays133.
   Source-bound diagnosis: the maintained route's `--repaint-every=10000`
   prevents the CLI's live compositor flush anywhere in this window. A later
   PNG cannot be retroactively counted. The diagnostic assertion fails and
   the scope is stopped by TERM, with no normal QUIT acknowledgment. The
   supervisor returning0 does not turn that termination into normal closure.
2. **Separate minimal actual-publication probe3475..3476:** a normal PNG
   command forces one genuine640×480 compositor publication. The authoritative
   ledger sequence changes133→134 and records pixel SHA-256
   `613e772b0ae3cd8acb1cca5573536d4fff231c6067daa06f1d4e778a966122eb`.
   Its sole event has `directDraw: []`, and DD presentations remain0. The
   scope then acknowledges normal QUIT with exit0 and both streams drained.
   This one-batch probe is explicitly diagnostic; it is not representative
   fixed work or performance evidence.

The actual adapter only qualifies canonical DirectDraw surfaces or selected
native DD fallback copies that participate in composition. The D3DIM GPS
layer does not qualify as either in the observed event. The GDI adapter also
explicitly excludes mixed DX/GPU display. The maintained production runner
currently accepts only `presentation=gdi|directdraw`; relabeling this default
route would be incorrect.

**`D2-DEFAULT-D3DIM-GPS-NOT-DD-PUBLICATION`** is therefore an actual app/runner
integration blocker, reported with the exact ledger and saved renderer state
to the active Heroes2008 owner. Before another capture, an authoritative
D3DIM publication interface must bind the actual GPS source to completed
compositor publications. A fresh seed must also be earned with a suitable
ordinary compositor cadence, such as `--repaint-every=1`, from startup: that
flag is part of the execution fingerprint. No third seed or full expensive
observer attempt is justified until that integration exists.

## Literal work recipe and limits

`work-plan.json` retains the intended50-batch window and exact input:

```text
3479:mousemove:450:300,3481:mousedown:450:300,3483:mouseup:450:300,
3501:mousemove:250:180,3503:mousedown:250:180,3505:mouseup:250:180,
3565:stop
```

The two targets are reviewed clear ground within the known town. Start3475,
END3525 and CLI Quit3565 are distinct. Captured guest time must be measured
from actual endpoints; the expected10,000ms does not establish a successful
capture. No clock jump, tiny-slice replacement, transport CPU relabeling or
component-only completion is claimed.

The unique per-app entry is preparation-only and is refused as a measurement.
No A/C/R crossing equivalence, complete WARP, quiet repeated d8/SpiderMonkey
engine CPU, physical FPS or measured throughput is established. Heroes owns
the shared observer, runner, CPU, suite, gzip and bench implementation; this
worker edits none of those paths and does not race its changing interface.

Maintained name-entry and renderer-route focused checks pass. The locked full
build passes. All owned native scopes close, tracked processes are nonrunning,
log streams complete gzip/CRC checks, and weighted slots are released. The
failed diagnostic's TERM and absent normal acknowledgment remain negative.
No rejected action was retried, no public deployment or worker spawning
occurred. Box ID/state/expiry/create/delete/stop receipt are all null.
