# Heroes III: fresh ordinary hero walking and strict capsule, 2026-12-02

**Outcome: ordinary hero walking and fresh 10,000-guest-ms strict FULL replay
pass. Maintained perf admission is EXCLUDED; no qualified recipe or quiet-queue
entry was created.**

Assignment: ONE GAME Tier A Heroes III T-c2cdfca7/T-797f7d86. Evidence is in
`scratch/runs/20261202-heroes3-walk-capsule/`. This task inspects original game
media and ordinary adventure-map input solely to learn emulator compatibility
behavior. There are no guest patches, cheats, forced scenes, Wine references,
source changes, or historical module/snapshot/WARP executions.

## Personally inspected walking

A fresh original run selects Orrin. Held mouse-down/up edges open New Game and
dismiss the map objective. Clicking the chest at (368,312) plots a green route;
a second click starts movement. The ordinary chest reward dialog appears and
choosing gold raises the displayed balance from 20,500 to 21,500. An earlier
(400,344) ground click did not establish movement, and the earliest chest
screenshots did not show displacement; neither is counted as walking proof.

A ground-only destination at (272,408) is then clicked to plot a route and
clicked again to walk. I personally inspected `ordinary3/ground2-path.png`,
`ground2-moving.png`, and `ground2-step.png`: Orrin changes stride and advances
relative to the castle and statue while new coastline is revealed. All clicks
are within the map; edge panning is not the evidence. The canonical scripted
uninterrupted/restored runs also show this route in `observations/start.png`,
`step.png`, and `end.png`, which I personally inspected. The castle recedes,
the remaining path shortens, and Orrin progresses toward the destination.

## Fresh identities and ordinary snapshot verification

A named compile was made from current main at admission commit
`98091a9a80c23363ad1f77bcd383038045de7836`, with the exact working-tree source
patch and actual compiler read journal retained. All 152 compiler inputs agree
before/read/after. The full locked build passed. The actual DirectX input hash
is `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`;
the retired GetCaps patch/module is excluded and was not recreated.

- Named base SHA-256: `a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
- Snapshot twin SHA-256: `803a97010cc5c1a6d9de09547fd44ee1f348c60fd99d0737b8d87525a8bd1f7a`.
- Existing registered original media: all 24 files hashed before actual reads;
  no fetch or media copying was needed.

Fresh S is saved at batch 5055 during the ordinary ground walk. Maintained
`tools/snapshot-verify.js` passes uninterrupted A, restored C, and round-trip R
at batch 5155, with the same scripted input and PNG observation policy. S has
10 actual instances, including retired cooperative instances, and 19 host
parts. All host parts, non-META snapshot chunks, endpoint pixels, full 512 MiB
memory, crossing counts/digests, and all mutable globals are checked.

The task's initial extra checker incorrectly mapped the twin's added synthetic
run-depth global into the shipped-module GLOB schema and compared raw numeric
hash words with their hexadecimal report strings. Exact schema/encoding checks
were corrected without changing guest state or omitting the synthetic global.
The restore-start observer also matched `restored`, whereas the maintained log
says `loaded`; the original C raw start receipt was therefore absent. This is
recorded as incomplete observation, not an emulator divergence. A separately
named finite supplemental C restores the same S with unchanged game policy,
collects the missing start receipt, and passes exact start/end checks. The
observer compares all 4,322 original mutable globals plus synthetic run depth
(zero at the quiet boundary), across all 10 actual instances, at both endpoints.
Original artifacts are retained.

Two initial ordinary scopes failed before guest execution on missing host pins
(`test/main-timing-waits.js`, then `src/api_table.json`). A supplemental scope
also failed before guest execution when another owner published a changed
recorder. Each closed without leaked processes; failures remain in their own
folders. No failure is represented as a successful gameplay run.

The recorder transition is explicit: ordinary A/C/R's observer unnecessarily
preloaded `c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268`
(recoverable from Git `0ca142f05`), without invoking Recorder.create. After the
author's release of `45dedc59d6158e194f310582c45fc1dfc3406e9e`, new captures
use actual-read `f1574a7d28786d8f4098e0055946650c73c931b705b093cc13d012766b1b1382`.
Separate immutable pin manifests and per-process read identities retain both;
the old reads are never relabeled. Nonrecording observer processes now avoid
the unnecessary recorder preload.

The first full recording was closed by its independent disk guard at
15:39:42 UTC when free home space reached 1,696,841,728 bytes, below its
unchanged 1.7 GB threshold. Static parsing finds only batches 5055..5093
(39 MARKs), 115 run calls, an open stack and no END/final boundary. It was
not replayed or admitted. The exact 71,303,168-byte failed prefix is retained
losslessly compressed with decoded SHA verification. The original slot driver
also exited on its idle disk check, without a final pipeline JSON; actual
native receipts and absent processes are checked separately. Once global disk
headroom recovered to about 2.8 GB, a separately named finite `record2` scope
was admitted from the same S/module/policy with the same guard and gates.
This corrects the observed resource condition; the earlier failure remains
excluded. The round-trip S2 is retained as a verified 475-byte exact delta
against S, with target hash and a recovery recipe.

## Capsule outcome

The 400-guest-ms tiny strict FULL smoke passes before the full recording.
The separately named full scope closes with exit 0 and no leaked processes.
Its exact 96,195,356-byte WARP has complete END, balanced crossings, batches
5055..5155, 101 MARKs, 299 run calls, 13,314 export calls, 1,303,770 import
calls, 13 host-memory records/66,284 bytes, and 10 instances. Strict FULL
replay passes with hash `c5b4bc16:8789eba7`, matching all 512 MiB of
uninterrupted A's endpoint. Every mutable global of all 10 actual instances
matches at both endpoints, including exact start corroboration against S and
exact end corroboration against A. No settings, loose comparison or flush is
used. Strict replay's clock is `now()=>0`; no CPU measurement is taken.

The independently captured virtual guest clock advances 511,200 -> 521,200 ms.
The actual presentation ledger advances main 295 -> 303 (8 presentations);
all nine cooperative instances have zero presentation delta. Four live getter
rows are corroborated against the CLI and WARP; all ten retained instances
are covered by the raw mutable-global receipts. MARKs are batch boundaries,
not frames. `window.warp.globals.jsonl` is explicitly hash-pinned inside both
new failed candidate captures' logs and contains all actual instances at both
endpoints. The old capture's missing pin is neither repaired nor relabeled.

The optional `full-end.png` was personally inspected, but is a later
observation: max-batches=5156 executes batch 5155 after the measurement's
loop-top END at 5155. Its pixels therefore differ from the actual A/C endpoint
PNGs. This is documented in `pixel-boundary-diagnosis.json`; it is not
normalized or substituted for the exact, matching A/C endpoint images. The
full WARP endpoint's entire memory and all globals independently equal A.

Actual postflight verifies seven successful original guest read journals,
140 loaded modules, 190 actual root reads, loaded twin bytes, all original
media, and the explicitly preserved recorder transition. Later source work by
other owners does not relabel the admitted compiler inputs or module.

### Maintained admission refusal

The loader is actual-read pinned to revision `527e97475437aa6f89ebbcb31371b9f3bbc36ca3`
and SHA-256 `c4dfc5f0525e735d0c2946d5f696e46c917a889df6a396d608036e8dbcfd7737`.
The first candidate is rejected because successful quiet stderr files are
empty, which maintained artifact verification forbids as direct artifacts.
It is preserved under `failed-candidate-empty-artifact/heroes3_demo/`.
A second candidate retains every empty file and binds its exact zero-byte
size/hash in a nonempty inventory. `loadRecipe` passes all its artifact pins,
including the raw globals, but `projectCapture` rejects the task's rich
all-global receipt: its observed rows include additional exact memory fields
that the compact schema forbids. This candidate is preserved under
`failed-candidate-all-global-schema/heroes3_demo/`; neither is admitted.

Static diagnosis also establishes a substantive producer/loader observation
contract mismatch. The maintained compact producer projection requires WARP
presentation-getter returns `[start,end]`. The actual complete WARP has
only `[end]`: main `[303]`, versus required `[295,303]`, and three
cooperative instances each `[0]`, versus required `[0,0]`. In
`test/run.js`, the start CLI presentation getters execute before
`replayRecorder.mark` opens the window's SNAP, so those returns are outside
WARP. Raw globals do bind both actual endpoint counters, but they do not
invent the missing recorded calls. Another packaging detail is that the
successful scope is named `record2`; the maintained compact schema demands
a unique `record/stdout.log` suffix, which currently belongs to the failed
resource scope and must not be used as success evidence.

The finite read-only reproducer is
`node scratch/runs/20261202-heroes3-walk-capsule/admission-reproduce.cjs`.
It verifies the complete WARP SHA, reproduces the actual maintained schema
rejection, and separately demonstrates the getter condition's mismatch without
executing a module. The loader itself stops first at the rich-proof schema;
there is no claim it emitted the later getter error. No metadata adapter,
normalization, replay repeat, gate relaxation, source/recorder edit, or
qualified quiet-queue entry follows this diagnosis.

The new directory `scratch/perf-suite/heroes3_demo/walk-20261202/` contains
explicit `preparation.json` with EXCLUDED status and the failed candidates,
not a canonical recipe. All task native scopes, guards, weighted slot holders
and the board watcher are closed; earlier failures remain honest. No remote
box was created: box ID/state/expiry/create/delete/stop receipt are all null.
The previous edge-pan-only capsule remains immutable and excluded.
