# Heroes III: Tavern hiring resolved; Highcastle gains a defending hero and troops

Highcastle now has **Valeska in garrison with 14 Pikemen, 4 Archers and
32 Troglodytes**. Newly hired Dace remains visiting with **4 Harpies**.
Both hires cost 2,500 gold, leaving **13,160 gold, 20 wood and 15 ore**.
The reviewed town screen still says Day 4. No End Turn or second siege is
started; the stronger defense has not been tested in battle.

Evidence: `scratch/runs/heroes3-tavern-recruitment-and-stronger-town-defense-20261207T1372/`.
This is Windows 98 emulator compatibility engineering through ordinary
balanced guest input and read-only inspection. No guest calls are forced,
no guest state is patched, and no production code is changed.
Predecessors: [1336 defended town](heroes3-owned-highcastle-defense-before-next-turn-20261207T1336.md),
[1344 unresolved Tavern](heroes3-prepared-highcastle-turn-and-defense-outcome-20261207T1344.md),
and [1360 actual siege defeat](heroes3-live-highcastle-siege-resolution-20261207T1360.md).

## Exact initial restoration

The sole restored game uses 1336's
`original/best-earned-highcastle-pikemen-and-citadel.wasnap`, **S9545**,
30,419,216 bytes, SHA-256
`52d760378de3cf2b88136616e369b8cbc32c20f9f7219a8292bc9c907d1dd9d6`.
Before STEP the explicit crypto observer checks all **512 MiB including
zeros, all 47 instances × 4,415 globals, and all 19 canonical host-part
JSON/blob digests**. All pass, then 40 advances reach S9585.

The retained earned base module is SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`;
its snapshot twin is
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`.
Runtime Git is `18f0750df965492f16adc0e9cef29d26ae1d0cc5`, original
compatibility base `dd3a0b5b96f9513a40fa590bf02e212da1d59eac`.
Entry HEAD `90ccf23e7a7e4c044e3998875aa2db26d41219f9` includes a separate
published BG Lock change; it is not the earned module. No current-HEAD module
compatibility or reminted provenance is claimed.

The published scoped Git loader SHA-256
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`
passes fresh native CJS, sync/callback/promise, descriptor-sealing/refusal,
explicit-empty Worker inheritance and compiler/helper isolation checks.
Sequential one-blob inspection verifies all 6,152 source pins. Actual runtime
and helper reads match the recorded metadata and Git blob identities.
No eager helper archive, mutable source fallback or source-tree copy is used.
All 24 media pins, 1336 BEST and the 1360 loss diagnostic
`1fc5ca3c025c7ce8c0dcfc0332da8420c0644ccf87ee8b170e1574f4436d4c87`
remain unchanged. The older S9880 diagnostic is never resumed.

## Tavern target and ordinary hiring

The initial town capture shows the actual Citadel and 14 Pikemen. Hovering
(390,315) does not change the stale Town Hall caption. The host pointer and
saved guest mouse manager both reach (390,315), with queue/buttons zero.
Bounded inspection of the original guest town handler at 0x5626c6..0x5626e6
shows its hit test reading a 16-bit pixel at `x + 800*y`, then subtracting 1
for the building ID. This is the game's UI data, not a bypass of that UI.

Sparse inspection of the saved hit map finds exactly four active IDs:
5 at x0..73/y230..347; 8 at x594..799/y66..190;
11 at x0..207/y176..332; 30 at x304..363/y92..175.
The decorative house at (390,315) maps to -1. Clicking the visible small
far-left building at **(25,295)** opens the actual **Tavern** (PNG03).
This resolves the prior target uncertainty; no generic input/render defect
is established and no speculative emulator fix is made.

The Tavern explicitly offers **Valeska, level 1 Knight, for 2,500 gold**.
Balanced input on the visible hiring handshake purchases her. At S9688,
canonical owner changes 255→0, position becomes (18,17), Highcastle visiting
hero becomes ID1, and gold falls 18,160→15,660. Her army contains 4 type-2
Archers. FIRST is requested immediately after that result, saving S9689.

Ordinary selection of the top Pikeman stack and an empty visiting-army slot
moves all 14 Pikemen to Valeska. Selecting her visiting portrait then the
empty garrison portrait moves her into garrison. PNG07 explicitly says
**Select Valeska (in garrison)** and shows 4 Archers +14 Pikemen in the top
row; saved town byte +10 is ID1, visiting byte +11 is initially 255.

Reopening the same Tavern now offers **Dace, level 1 Overlord**, for 2,500.
Hiring him reduces gold to 13,160. PNG09 and independent saved literal reads
show his starting **32 type-70 Troglodytes and 4 type-72 Harpies**.
Selecting the lower Troglodyte stack and an empty upper slot transfers the
32 Troglodytes to Valeska. The first query at S9954 still sees the transfer
pending; PNG10 and the subsequent S9994 query confirm its actual completion.
No extra click or forced update is used to make it happen.

The final town has garrison hero ID1 and visiting hero ID82. Valeska's army
is 4 Archers /14 Pikemen /32 Troglodytes, and Dace retains 4 Harpies. The
separate town army is empty because these are hero armies; it must not be
misreported as an undefended town. Orrin stays (20,28), movement455, with
12 Pikemen +6 Archers. The hit map has no active Archers' Tower ID, and the
prior construction note shows today's build already used by the Citadel.
No town Archer recruitment or additional construction is claimed.

## Saves and the continuation limit

| Checkpoint | Batch | Instances | SHA-256 |
| --- | ---: | ---: | --- |
| `original/first-earned-highcastle-valeska-hired.wasnap` | 9689 | 48 | `e77d82f5452c8a286220b43b0083c1c639e039cd1cba56cc394eddda8df1f7fe` |
| `original/best-earned-highcastle-valeska-garrison.wasnap` | 9829 | 48 | `382026db9721f6bec0607fab9eaa518bf26f773b2738806b4434ad3d6f85b398` |
| `original/best-earned-highcastle-three-stack-defense.wasnap` | 9995 | 49 | `ab7f4a47a12760d9d6b00e4eb89d8ed8c24a2eecd2faf63245bbd3cd437d6dd7` |

**The requested exact post-save +40 gate is not passed.** The worker sent
40-advance commands immediately after save requests but overlooked that a
request saves at the *next* loop top. FIRST's first block ends S9728,
39 after S9689; it subsequently continues onward with further input.
The first garrison save likewise gets 39 quiet advances before the next
Tavern click. Final BEST candidate S9995 continues through S10034: **39
post-save advances**, then normal QUIT. This off-by-one is discovered only
in postflight. No closed endpoint is contacted, no second game/restore is
started, and no exact +40 or new native-restore PASS is invented.

`best-earned-highcastle-valeska-troglodytes.wasnap` S9955 is an **intermediate
pending-transfer diagnostic**, despite its premature filename. Its literal
army still places the Troglodytes with Dace. It is not the final BEST.
`diagnostic-town-hover.wasnap` S9608 exists only to inspect the hit map.
All five containers have sparse framing, all saved-global shapes and all
19 complete host JSON/blob hashes inspected. These are not native restores.

The final S9995 file is the strongest earned gameplay candidate, with
fresh restore and exact +40 qualification OPEN. A later authorized worker
must use the exact earning module/runtime, prove FULL512 including zeros,
all **49×4,415 globals and ALL19 parts before STEP**, then advance exactly40.
The older 1336 BEST remains preserved as the already-restored fallback.
No battle survival, victory, next-day income or defense-outcome claim is made.
Ten reviewed PNGs are exhausted, so a new battle is not started without
visual review capacity.

## Closure and evidence

The single game uses **489/1,800 advances, 13/20 deliberate choices and
10/10 personally reviewed PNGs**. Twenty-two button edges form eleven
balanced clicks; two explicit moves plus synthesized moves give 34 consumed
and dispatched messages, with 11 separate hit tests. Final queue/buttons
are zero. Normal QUIT returns native exit0; root, keeper, independent finite
watchdog, supervisors, game and board watcher join. Gzip CRC, EOF and fsync
checks pass. Weighted slots1/2 release, priority clears, minimum sampled free
/home is 3,447,463,936 bytes. Admission is finite900, runtime guard40 minutes,
with no preemption, workers, heavy capture, local WARP or timed benchmark.

Postflight retains three offline inspection limitations: a Node20 zstd
reader failure, an uncached hit-map scan ending exec143, and an unsupported
calendar-offset assertion (actual0, assumed3). Corrected offline inspection
uses Node24 and cached sparse translation; the raw calendar word is labelled
unqualified and Day4 comes from reviewed town pixels. None is a guest-runtime
failure or retry. All logs and task-owned recovery patches are retained.

Only this unique note is published with explicit own paths and immediate
strict-SSH pull/push; no production change or new locked-build claim.
Cave1348 and all foreign WIP, automatic-review rejected actions and parts,
remain preserved. Own per-app entry and sealed `result.json` report the
continuation gate honestly. CPU/FPS are null; broader A/C/R, input-bearing
FULL WARP, browser/Worker input/audio, renderer parity, quiet performance and
distribution gates remain OPEN. No temporary box is created: ID/state/expiry/
create/delete/stop receipt are all null. Ownership is released and this
single-task worker stops after this game.
