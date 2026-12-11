# Arcanum demo

## Original loading result and protected heap dependency (2026-12-11)

Fresh original loading is now observed on main, rather than refused by the
historical prepared-file preflight. Both ordinary boots exit at batch **14,941**
before a menu is observed, following an actual SYSTEMMEMORY surface failure.
No unowned DirectDraw defect or emulator repair is demonstrated. The next
source dependency is safe reclamation/ownership of retired carved heap arenas
in the protected shared heap code; this worker stops at that boundary.

Evidence: `scratch/runs/arcanum-original-loading-20261211T2912/`, especially
`analysis.json`, `diagnostic/oom-samples.jsonl` and the two terminal excerpts.
These are Windows 98 emulator compatibility observations of the original demo;
binary inspection only identifies the guest APIs needed to run it.

### The two prepared extras do not block an original boot

All **35 recovered RAR/MSI files** match the complete October pinset recovered
read-only from `20261022-arcanum-software-frame-measure/evidence.tar.gz:pins.json`.
No media is downloaded or copied again. The two missing historical files stay
missing; no 37-file historical equality is claimed.

The absent `.wine-assembly-browser.json` is a host mounting manifest, consumed
by `test/run.js:getAssetFiles`, not a guest asset. A newly labeled schema-1
manifest maps the existing 35 files to their installed C: paths. A run-local
preload changes only the host entry's manifest location; it supplies no registry
values, guest patches, INI edits or guest assets. The historical 4,066-byte
manifest is not reconstructed or represented as recovered.

The EXE's `art\missing.dat` pointer is at `0x58a3f8`. Its cache reader
`0x417b30` returns false on an absent/invalid cache; `0x417810` then takes the
enumeration/rebuild path, ending at writer `0x417c00`. The original
`arcanum1.dat` already contains a compressed 328-byte `art\missing.dat`
(77 compressed bytes at archive offset 86,736,655). Read-only decompression
gives SHA-256 `dc18ee03899a1f0d1a56986ef582c8dc4c6aebb44bb7eecf20320bc30bf9c5f0`,
different from the historical loose file's `d8031a0a…`. Nothing is extracted
into the installed tree. In both fresh boots, the loose cache read fails
normally, original archive loading continues, and the guest itself opens the
loose cache with CREATE_ALWAYS for writing (APIs 3,172 and 14,748). Thus the
missing historical loose cache is not a mandatory external runtime asset for
this route. Its exact historical origin/content remains unknown; the game
regenerates a cache without any fabricated replacement.

### Actual current loading and allocation chain

The Node 24.18.1 locked full build passes. Baseline source HEAD is
`ba9fec2f641d839b5b7733bc0ed605fb791bc99f`, with an empty relevant source diff;
all **157 compiler-input hashes** match the retained build facts. Actual
WebAssembly compilation at load observes the canonical 2,755,340-byte module
SHA-256 `04160ae19f0adaf6e4857ccc02194f715e2c663bcb67fab97eeb63f7c61c3f34`.
No old module, checkpoint or capture is restored, and no duplicate module is
retained. Source pins, facts and diffs supply the recovery recipe.

Both runs use `--app=arcanum_demo --batch-size=50000`, registered cooperative
execution, service clock/rate defaults, ordinary sound, and **no memory
override**. Current main's Arcanum entry has **no `bigMemory` flag**, unlike
the older uncommitted registry WIP described above. The observed default is
536,870,912 bytes. This is a current registered-default observation, not an
explicit 512 MiB historical diagnostic profile or a larger-memory result.
Arcanum nevertheless reserves two weighted emulator slots.

At the first sparse refusal, the read-only diagnostic sees 296 disjoint,
gapless backing mappings totaling **301,977,600 bytes**, leaving only **12,288
bytes** in the primary pool. Of the heap records, **285 retired carved sparse
arenas** have zero live charge and retain **298,844,160 bytes**. None has a
single free block spanning its complete reservation. An early failed sparse
attempt is not itself the final fatal guest error.

At the terminal allocation, the same mapping capacity remains occupied.
There are **254** empty retired carved sparse arenas retaining **266,338,304
bytes**, with zero single-block release candidates. All arenas charge
11,289,752 live bytes; sparse arenas charge 9,279,688. These are charged-byte
and arena observations, not proof that all retained bytes are safely reusable
by the requesting instance.

The synchronous failure sample reads the actual guest stack and descriptor:

| Field | Current observation |
| --- | --- |
| COM receiver / return | `0x08222000` / `0x5193d2` |
| Descriptor address / size | `0x074ffc18` / 124 bytes |
| Flags / width / height | 7 / 800 / 600 |
| Caps | `0x840`, OFFSCREENPLAIN and SYSTEMMEMORY |
| Other descriptor words | zero |
| Internal refused aligned heap need | 960,072 bytes |
| CreateSurface API / HRESULT | 251,038 / `0x8876017c` |
| Immediate wrapper caller on stack | `0x514644` |

`dx_surface_storage_alloc` selects heap storage for this caps/ownership class:
960,000 pixel bytes plus 64 guard bytes, then heap alignment/header overhead.
The actual 1 MiB sparse-envelope refusal and final heap refusal occur at guest
block `0x5193b6`. The API returns the failure above; the original eventually
calls `ExitProcess(0)` (API 251,468). Static wrapper code tests the negative
HRESULT, returns false, and its SYSTEMMEMORY caller has no video retry. The
complete dynamic caller chain from that wrapper to shutdown remains unknown.

The original trace contains 23 surface creation attempts and actual final
Release/deletion events, including slots 7 and 8 before the terminal failure.
The synchronous final census sees 20 live surface objects with distinct pixel
pointers and their refcounts/ownership flags. It does not expose every private
free-list link or establish the subsequent owner of every released pixel block.
No double ownership, missing final release, or incorrect surface-storage free
is demonstrated. The historical 480,008-byte dividing allocation and
262,144-visit proof exhaustion are **not re-established** here.

### Exact source boundary and closure

`src/10-helpers.wat:$heap_arena_release_free` deliberately releases only the
retired **single-block** shape, because carved blocks may still be linked from
other instances' private lists. `$heap_sparse_alloc` invokes that reclamation
after a failed commit; `$heap_sparse_rewind` proves ownership only for its
current arena. Current snapshots demonstrate the retained carved shape and
backing exhaustion. A safe cross-instance ownership/reclamation solution is
needed before treating those empty reservations as fresh backing. Those shared
heap functions are protected by the owner; they are not modified. Aggregate
empty bytes alone do not prove a reusable affine surface-sized fit. No request
budget, RAM increase, guest patch, compactor enable, resident binding or guest
state injection is used.

The diagnostic uses the same canonical module and four synchronous read-only
samples on the existing OOM import. Heap/map/object table hashes match before
and after each sample; there are no observer errors. Concurrent authorized
input work changed two host files before the diagnostic loaded them:
`lib/guest-rpc.js` and `lib/renderer-input.js`. Their actual read hashes and
matching recovery diff are retained separately. The baseline has no such
loaded differences. Later foreign WAT WIP is not in this tested module.
The host read logger is an observed read set, not a claim of a complete host
closure: early preload dependencies use before/after source pins instead.

Both guests exit zero with both output EOFs. Their final step requests
(14,900→15,000 and 14,940→14,945) receive no ACK when the guest exits and remain
**UNKNOWN**; the controllers/supervisors return one. Both native receipts report
`leaked:false`, and all tracked/receiver processes are absent. No stale endpoint
is contacted. Locks and watcher are released at closure. The selected early
loading PNG is black; it is not menu or gameplay evidence. No deeper play,
performance, exact capture, Wine, workers or remote box is used. Box ID/state/
expiry/create/delete/stop receipt are all null. Focused run assertions verify
the media, loaded module, descriptor, disjoint map census, observer invariance
and process closure. This is a demonstrated current source dependency, with
no production code change.

## First-refusal allocation diagnosis (2026-12-05)

The original loading cause remains unknown. One fresh 512 MiB diagnostic
closed at batch 495 after its raw reader failed, before the retained first
refusal after ACK 500. The actual `--dump-virtual-maps` option produced 68
pre-refusal maps, but no original arena/private-list census. No allocator fix
or second original launch was justified. See [the source boundary, evidence
and diagnostic limitation](arcanum-loading-allocation-cause-20261205.md).

## Original fixture recovery recipe (2026-12-05)

`node tools/fetch-fixture.js arcanum_demo --plan` now reports a read-only
manual recovery recipe for this Tier A original. The default invocation is
also read-only for Arcanum. No download, archive extraction, installer or game
execution is supported by this recipe.

The recorded distribution is `ArcanumDemo.rar` from
`https://archive.org/download/ArcanumDemo/ArcanumDemo.rar`, 260,344,675 bytes,
SHA-1 `3a9b2db49644186120a9520cd2eb5eefe509bcd0`, as retained in the candidate
manifest. Its SHA-256 is UNKNOWN. No separate collection archive is recorded.
The local ZIP repack mentioned in that manifest is a different identity.
`Setup.exe`, `Setup.msi` and `Setup1.cab` are separate setup media with UNKNOWN
sizes/hashes here; source-package verification cannot authenticate their bytes.

The historical prepared installation is the 36-file tree described below,
plus `.wine-assembly-browser.json`. Its EXE SHA-256 is
`7a08deec1e919ffcf2293df4ca218876e3ea84a93554ae49ddc764423057bad9`, a historical
local observation retained in [the current-execution note](arcanum-current-gameplay-20261202.md),
not publisher authentication. Complete per-file hashes, native DLL hashes and
the inventory digest are UNKNOWN in this recipe. The historical 328-byte
`data/art/missing.dat` addition has UNKNOWN content/origin and hash: do not
invent a replacement or claim the preparation chain is fully reproducible.
Prefer unchanged retained prepared-file sync. Separate manual recovery must
reject unsafe paths, links and case collisions before extraction or name changes.

Planning does not parse an unpinned inventory, mutate partial sync files,
remove historical preparation paths, or touch saves. It checks recorded package
and EXE identities independently and leaves unpinned files unverified. Missing
files after data loss do not mean the original was never acquired. Historical
qualifications below, current heap/startup blockers, every OPEN/UNKNOWN and
rejected scope remain unchanged. Closed helpers/channels are DATA only; future
authorized runs require fresh helpers/channels.

This is preparation for original-game perf-suite task
`T-797f7d86-2926-4c12-9343-2d1e89762b43`; no gameplay, CPU result, new module,
save, snapshot or WARP is produced. Evidence:
`scratch/runs/fixture-next-original-20261205T1600/`.

Registry id is `arcanum_demo`. The exe is `test/binaries/candidates/arcanum-demo/installed/arcanum.exe`, installed by the demo's own MSI. Load is slow because of the guest's own work. Text files are read byte by byte through `fgetc`, and every byte costs a full zlib `inflate()`. A 280s run reaches only about 23k batches at `--batch-size=50000`.

## It is a Direct3D 7 app by default (2026-09-23)

`tools/gfx-app-census.js` lists only `d3dim(name)`. A traced boot confirms that the default configuration uses it: `DirectDrawCreateEx`, then `IDirectDraw_QueryInterface`, then `IDirect3D7_CreateDevice`, `GetCaps`, `EnumTextureFormats`, and a set of `SetRenderState` and `SetTextureStageState` calls. The command-line switches `-no3d` and `-3dref` exist. The strings `3D: ...` are the log of its hardware renderer.

The main menu is the first screen that draws through D3D. It makes 260 `IDirect3DDevice7_DrawPrimitive(D3DPT_TRIANGLEFAN, FVF 0x1c4 = XYZRHW|DIFFUSE|SPECULAR|TEX1, 4 verts)` calls in batches ~16095-16104 at `--batch-size=50000`. These are textured quads, with no clicks needed:

```
node test/run.js --app=arcanum_demo --quiet-api --batch-size=50000 \
  --max-batches=16106 --max-seconds=280 --no-close --input="16105:png:OUT.png"
# WebGL arm: add --headless-gl --d3dim-gpu, and run under `caffeinate -d -u`
# (without it: "WebGL is unavailable" from lib/gpu-backend.js at the first draw)
```

Both arms give a **pixel-identical** main menu (`tools/png-diff.js`: 0 of 307200 differ). The WebGL arm reports `draws=260 triangles=520 fallbacks=0 errors=0`.

The gameplay route (crash site, gnome dialogue, HUD) needs about 41k batches of clicks driven over `--frozen --control-stdin`. See memory `project-arcanum-gameplay`. It was not re-run on the WebGL arm here, because at ~75 batches/s it is a long run.

## Call-form census (2026-09-29)

**Route.** Box2 ran `--batch-size=50000`, driven over `--control --frozen`
with `relmousemove` and `di-mousedown`/`di-mouseup` for clicks, and
`di-keydown:27` for Esc:

| step | batch |
|---|---|
| menu | 16100 |
| Next arrow | 18514 |
| Esc skips the quest movie | 20022 |
| Continue | 23627 |
| gnome dialogue | 25135 |
| free roam at the crash site | 28152 |

**Census over 45k..54k** (idle NPCs, fire; docs/uop-tier-design.md §15.1):

- **uop share:** 58-59%.
- **Guest indirect:** 0.23-0.28%, all low-polymorphic.
- **`jmp [tbl+r*4]` switches:** 1.3% of entries. The largest is the CRT
  `_output` state machine at `exe+0x5789a2`, at 0.37%.
- **The remainder:** `declined:no-backedge` is 16.5%. It is call/ret-heavy
  straight-line code.

## Registered browser gameplay qualification (2026-10-08)

Fresh original `arcanum_demo` runs on software and WebGL both reached the
crash site, completed the gnome dialogue and demonstrated player movement
west of the corpse and wreck through ordinary relative mouse input and a
ground click. Screenshots were personally reviewed. This reconciles the
retained **28152-batch free roam** and **45k..54k gameplay census** above;
Arcanum is an earlier-qualified title, not a never-qualified new game.
The historical pixel-identical menu sweep remains menu evidence only.

Both new arms use source `7e4ce05ce33b8689ffb6d96184cc319c3353de8a`,
2953 verified source/fixture pins, and module
`d8d4096f957ed51cecab589b5a1ec7bf402336f13959ce0710faf2f7d3c68960`.
Chrome 151.0.7922.108 on a fresh no-env Linux boat, Ryzen 9 9950X,
cooperative execution, native 800×600 game displayed at 560×420.
The route is the registered original launch, Single Player, New Game,
Pick Character, Next, Escape through the quest movie, Continue, three
gnome responses, then free roam. No guest state was forced.

WebGL idle crash-site measurement after movement records **434 actual
visible game presentations / 20.127145 s = 21.5629 presentations/s**.
Raw one-second samples and all 434 copy events are retained. The observer
follows the selected DirectDraw layer through Canvas/OffscreenCanvas
copies into a visible sink after successful `presentationFilter.present`.
It excludes overwritten uploads, repeated composites, hidden desktop
copies, no-op presentation, raw Flip/API calls and page RAF. This is an
instrumented compositor submission rate, not physical scanout or unique
pixel content. Live WebGL execution reports zero fallbacks/errors.

**Software FPS remains unqualified.** Its initial DOM-only observer missed
the distinct OffscreenCanvas prototype: write sequences advanced but no
attributable sink events were observed. The raw zero is rejected, not
reported as 0 FPS. The corrected observer passed focused contracts and
the WebGL scene; no software rerun fit the remaining immutable browser
budget. Both gameplay qualifications stand independently of this gap.
Combat, mission progression, save/load and audio remain unqualified.

Contained evidence: `scratch/runs/20261008T1431Z-arcanum-gameplay-qualified`;
historical reconciliation:
`scratch/runs/20261008T1349Z-arcanum-retained-gameplay-audit`.
See [the execution and cleanup handoff](../../ops/handoffs/arcanum-gameplay-20261008.md).

## Control route and qualified frame counter (2026-10-10)

**Fixture on a fresh boat.** `fetch-candidate-corpus --id=arcanum-demo`
needs `unar` for the RAR, since p7zip exits 2. Even then it fails, because
`installed/` comes from running the MSI. To rebuild it:

1. Copy the RAR's admin tree `Sierra/Arcanum Preview/`.
2. Overlay `msiextract Setup.msi` (msitools), which unpacks `Setup1.cab`
   into `SOURCEDIR/Sierra/Arcanum Preview/`.
3. Delete `data/proto/` (the installer's `removeprotos.exe` does) and the
   stray `msiexec.exe`.
4. Add `data/art/missing.dat` (328 bytes) and lowercase every name.
5. Copy the fixture's `.wine-assembly-browser.json`.

The result is sha256-identical to the local 36-file tree.

**Route.** `--batch-size=50000 --control --frozen`, driven with ctl
`cmd`s and steps. The cursor starts on Exit Game.

| batch | input | result |
|---|---|---|
| 16100 | `relmousemove:0:-117`, click | Single Player |
| +200 | click | New Game |
| +600 | click | Pick Character |
| +1000 | `relmousemove:243:295`, click | Next arrow; the quest movie starts |
| 19422 | `di-keydown:27` | skips the movie |
| 23026 | `relmousemove:-240:-130`, click | Continue |
| 24534 | `relmousemove:-75:-20`, click, then two more clicks | gnome dialogue |
| 25848 | `relmousemove:-80:34`, click | `[Exit]` |
| 26256 | | free roam |

At free roam, `relmousemove:-120:-80` and a click walk the player about
145px west of the corpse. An `--input` replay of the same batch numbers
diverged and the game exited at 19467, so step the ctl session; do not
replay.

**What a present is.** Each game frame is one `BeginScene`/`EndScene`: two
`Blt` clears and two `Lock`/`Unlock` pairs on the 3D surfaces, return
`0x519554` and `0x51949b`. Then come exactly **4 dirty-rect `BltFast`**
calls onto the primary from return `0x513bed`, and each one is a
`dx_present`. Idle free roam had 268 presents = 268 BltFast = 4 x 67
EndScene, so frames = presents / 4. That makes about 224k guest blocks per
frame, idle. The ratio was only verified idle, so count `EndScene` for any
other scene. Evidence: `scratch/runs/20261010T0810-arcanum-control-frames`.

## Corrected software browser measurement (2026-10-22)

The remaining software visible-presentation gap is closed on accepted
**c26252c4a95babe583ade1d1c6e2da0c050be45c**: **691 compositor submissions /
25.40109 seconds = 27.203557 submissions/s** in the ordinary free-roam crash-site
scene, after the registered menu/character/movie/dialogue UI route. This is
not logical game FPS or display refresh; no presents/4 conversion was used.

Reused canonical shipping module `f644bbb26edc077239dac17b8b2cfda482aafd9eb44af4c4776d4fe153d5a1a7`
after matching accepted build/source identities; no rebuild or engine change.
The newer task base849e57e73 is **not** the tested engine. Complete original
36-file installed tree plus manifest was hashed. Chrome151.0.7922.108,
software D3D/Canvas2D, cooperative, no guest Worker. Before the25-second
measurement, the corrected Canvas/OffscreenCanvas observer passed a5.124655s
owner/layer/visible-sink gate with120events. Full27raw samples/691copy events
have no observer errors; before/after scenes inspected.

The first browser attempt stopped before guest execution because staging
omitted five mandatory stock fonts. Its exact404evidence is retained. One
configuration retest added/pinned the complete font closure and succeeded;
226source/module/driver/asset/font pins and2253runner dependency pins verified
before and after. No third launch. FPS here means only the explicitly defined
instrumented compositor rate; audio, Windows parity and fullgame remain
unqualified. See `scratch/runs/20261022-arcanum-software-frame-measure/REPORT.md`
and its sealed raw archive/recovery recipe. Same assigned bx_4sszn2zj left
RUNNING with test processes stopped; coordinator owns snapshot-stop.

## Descending sparse-arena rewind integration (2026-12-05)

The released allocator hunk and its maintained 11-case regression are adopted
for publication together. The locked full build and existing heap regressions
pass; unrelated helper WIP is excluded. The tested canonical module is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
The original 37 media hashes match the retained October manifest. At fixed
512 MiB the original still refuses allocations during loading and the first
run exits at batch 15,678 before the menu. This does not establish that the
original hit the quadratic rewind proof limit, and current crash-site gameplay
remains unqualified. See [the implementation and original outcome](arcanum-fixed-allocator-original-loading-20261205.md).
No gameplay checkpoint, game WARP, CPU measurement or speedup is claimed.
Evidence: `scratch/runs/arcanum-fixed-allocator-original-loading-20261205T205838/`.

## Corrected passive reader follow-up (2026-12-05)

The corrected reader now captures original raw state at acknowledged batches
495..501 across two owning instances, with all exported globals unchanged and
valid map/PTE/private-link boundaries. At ACK 501, 57 empty retired carved
sparse arenas retain 57 MiB, while 228 MiB of untouched backing remains.
Retention exists; its role in the first refusal is still unproved. The one
original scope closed at ACK 502 when its census exceeded the 2 MB control
line limit (completion UNKNOWN). A complete response was recovered offline,
without upgrading UNKNOWN, but no first-refusal state or VM rejection reason
was obtained. No second original or allocator repair was attempted. See
[the evidence and exact remaining gap](arcanum-corrected-reader-first-refusal-20261205.md).
Historical qualifications and all earlier UNKNOWN/rejected scopes stand.

## Compact first-refusal diagnostic (2026-12-05)

The bounded passive reader now reaches ACK 505 in one original 512 MiB run.
The first reported sparse commit failure occurs during step 504..505: a
367,200-byte `HeapReAlloc` payload needs a 1 MiB sparse envelope, with the
backing high-water only 12 KiB below its end. At ACK 505, 284 empty retired
carved arenas retain 284 MiB; both instances' globals and all mapped PTEs
validate. The guest API still succeeds through fallback. The actual failed
reservation address and VM rejection branch are not exposed by the canonical
post-release logger, so those remain a precise blocker, without an allocator
fix claim. The scope closes with ordinary quit, zero/both EOFs, no UNKNOWN or
second original. See [the observations and remaining trace gap](arcanum-compact-first-refusal-diagnostic-20261205.md).

## VM rejection and startup continuation (2026-12-05)

The bounded pre-release diagnostic captures reservation `0x6cf60000` (1 MiB)
and its refused 64 KiB split-minimum leaf during 504→505. The same guest
`HeapReAlloc` succeeds through fallback. Later guest `VirtualAlloc` and
`HeapAlloc(0x148000)` calls actually return zero. The one fresh 512 MiB boot
exits through `ExitProcess(0)` at batch 15,678 before menu. A final internal
960,064-byte storage allocation fails at the surface-creation guest block;
the actual surface HRESULT remains unobserved, so its fatal dependency is
not proved. The final five-step request closes without ACK and stays UNKNOWN,
with native zero/both EOFs and no stale contact or second boot. No allocator
policy fix is justified. See [the exact observations and limits](arcanum-vm-rejection-startup-trace-20261205.md).

### Retired carved backing reuse counterexample (2026-12-05)

[Production allocator reuse evidence](arcanum-freed-heap-backing-reuse-20261205.md)
proves 136 same-size reuses from two retired carved arenas at fixed 512 MiB,
including a peer-owned free block with unowned VM backing exhausted. A
`0x148000` request still fails because each retained arena is only one MiB;
aggregate empty bytes do not establish a fit or safe release. No freed-backing
reuse defect or allocator fix was proved, and no new original game ran.
