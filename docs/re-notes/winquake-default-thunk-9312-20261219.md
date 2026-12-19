# WinQuake default thunk9312 (2026-12-19)

**Cause proved; repair validation blocked by storage. Default gameplay and colors remain UNREADY.**
One fresh original default scope reproduces ESHAREDHEAP_ACCESS. The failure is an
emulator absent-arena enumeration bug, not an actual shared allocation lifetime
violation. No emulator behavior change is published. A minimal candidate is held
in an immutable owned overlay; the public regression is baseline RED. Fullbuild
and candidate GREEN are not admitted under the unchanged disk floor.

Evidence: scratch/runs/winquake-default-thunk-9312-20261219/. This implements
Windows98 APIs inside the emulator. No restricted game/companion disassembly,
executable patch, Wine oracle, owner fabrication, shared-memory exposure, guard
relaxation, fallback switch, download, media copy, subworker, box or deployment.
9304 remains terminal with zero admitted runs; its scripts were references only.

## Exact failure and origin

Pulled current main **c766fdfb9affd993a3bee48e83d63df4566220a8** before work. All163 compiler inputs match
the preserved published module **d03daa3de54a27fd06faaf67ee8773b16ed41adba81c43d7db95a7d39c61f9f6**;
29 fixture hashes, all9 original WinQuake ZIP members and all3 retained package
pins pass. The original shared PAK is unchanged, SHA256
35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af.
The Git source-view loader excludes physical foreign WIP; no source-tree copy.

One fresh600s scope (620s cleanup) starts10:45:58.413UTC and ends10:46:27.999UTC.
Node24.18.1, maintained native-supervise, all3 emulator locks and build lock,
ordinary registered renderer/audio/clocks/quality, no guest arguments. Frozen
control queues one step1200; startup fails during that step. Control fetch EOF is
a fatal failure, not normal Quit. Native exit1, no signal/termination cause/leaks;
both output pipes reach EOF. No retry or stale endpoint contact. Disk sampled
minimum1,509,421,056B stays above the1.5GB floor; launch enforces4MiB reserve.

The throw-preserving observer captures the actual public QT request:
EDX/target0x007714b0, caller return0x0067826c, saved S0x074ffb28, B0x074ffb7c,
byte index149. PMPRO32 initialization follows ordinary LoadLibrary16 and
GetProcAddress16; no ThunkConnect32 connection has been established.

* Rejected operation **10**, address **0x80a3029a**, width **4**, other args0.
* Stack maps378 to gl32,14448 to win16_ft_target,14450 to win16_ls_qt_bind.
* WIN16_LS_CONNECTIONS arena pointer+412=0, slot+408=0, process epoch1.
* Row helper computes arena+i*2048. Phantom row54 is linear110592. Its
  +224 publication word is1323203629, +168 count5168764, +232 table0x80a30046.
* The failing table read is exactly0x80a30046+149*4=0x80a3029a.
* All17 captured row fields independently match the original WINQUAKE.EXE
  section bytes at RVA0x9000. This is a byte comparison, not disassembly.
* Authority call sequence1 has liveCount0, top0 and identity null. The normal
  unscoped scalar authority supplies no ownership identity for this nonexistent
  allocation. The allocation owner and lifetime are **none / never created**,
  rather than an invented process owner or a use-after-free inference.

The actual row producer is win16_ls32_pair in08c-ne-loader.wat: under
DLL_LOAD_LOCK it allocates4 arena slots, publishes+408/+412, zeroes262144bytes
and prepares128 rows. win16_bridge_ft_publish validates its pair and native NE
table, writes row+232 and finally publishes row+224=1. Process-arena retirement
clears both arena fields. None of those row/table publications exists here.
The observed phantom table word was produced by ordinary PE section loading.

**First failing public obligation:** QT binding must enumerate only allocated
LS32 connection rows. Direct QT exports are supported independently of LS32
pairs. win16_ls_qt_bind omits the arena-present check used by neighboring
connection scanners; it treats arbitrary nonzero PE bytes as publication state
and calls win16_ft_target before win16_ft_connection validates ownership. gl32
correctly routes the resulting shared-range address to the strict authority.
No authority or gl32 behavior should be weakened to accept it.

## Candidate and evidence limits

The candidate checks arena+412 under DLL_LOAD_LOCK and releases the lock/returns
success from the binding step when there are no rows. It creates no allocation,
owner, driver success or fallback mode. The normal direct QT invocation still
executes the real NE target; all existing connected validation stays intact.
Only the narrowly claimed09e1 hunk is in owned-overlay.json/owned-source.patch;
physical WAT has not been edited. Recovery is current Git plus that immutable
overlay and the new regression retained uncommitted in the shared tree.

New discoverable unit test test-win16-qt-empty-connections.js runs real authored
PE LoadLibrary16/GetProcAddress16/QT_Thunk and an executable NE export. It places
unrelated candidate row words in unused authored PE bytes with no LS32 arena;
normal public execution must ignore them, preserve stack/returns/registers and
execute actual NE scratch writes. It also retains the authority rejection for
unallocated memory. **Published baseline RED** reaches the same ESHAREDHEAP_ACCESS
stack. This is a causal negative, not a candidate pass. JS syntax and unit-tier
discovery pass. Candidate compilation, final GREEN, adjacent connected controls,
fullbuild and the conditional second original remain **UNREADY / not run**.

At the locked-build planning point, conservative peak is10,874,880B (both normal
module outputs, atomic facts, conservative growth and1MiB logs/reports). Locked preflight actual
free space is1,504,993,280B, below required1,510,874,880B. No build is started,
no existing build artifact is replaced and no foreign cleanup is attempted.
Capacity requirement was sent to the owner (Telegram6503 APIaccepted; readunknown).
No native behavior contract is needed to establish this emulator bug. No claim is
made about what the next default obligation will be after this repair.

## Outcome and performance

Default START/move/fire/normalQuit are unproved. No default screenshot or exact
color verdict exists. The separate9288 GDI palette repair and its source235
color limitation remain authoritative; they do not establish this default cause
or qualify default colors. No RGB swap or forced palette is proposed.

The default-thunk-9312 perf directory holds one UNREADY preparation, zero runnable
recipes. No exact WASNAP/WARP is feasible within admitted storage; no snapshot,
replay, CPU or FPS claim. No boxes were created: ID/state/expiry/stop receiptnull.
Publication and final ownership/closure are recorded in the run result, written
last. Source/test WIP is not code-published without the required GREEN/fullbuild.
