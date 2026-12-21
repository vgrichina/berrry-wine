# Win16 LineDDA signed endpoints

Task10504, 2026-12-20. Compatibility for emulated guest callbacks, not real
user input capture. Self-contained authored public NE fixture; no raster,
original-game support claim, Wine reference or Windows VM measurement.
Read CLAUDE, build/concepts, callback census/ownership and Win16 callback
implementation, plus the released deferred-position note. Explicitly adopted
released10500 ALL19 (09e and nine tests/notes), added this note and the new
regression. Help12 released10496 and every other WIP remain unadopted.
Base main: aec78a900e4a098c8d1aff74d17742e124d7c2e9.

## Contract and minimal change

Microsoft [Windows3 SDK reference volume1](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#linedda)
requires four int endpoints, successive point callbacks with unchanged lpData,
exclusion of the final endpoint, and an exported FAR PASCAL callback passed
through MakeProcInstance. [Volume2 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. Historical lpData is LPSTR, treated as an opaque DWORD
by this callback bridge. No CW_USEDEFAULT convention is specified for LineDDA.

Only FOUR call targets in win16_LineDDA change: win16_coord -> win16_short
for x0/y0/x1/y1. The global creation-default helper, stepping/iteration policy,
callback state ownership/reentrancy/lifetimes/return ABI and all other APIs
are unchanged. Reversing exactly those four targets reconstructs adopted09e
SHA256 bbdb6a3fd78659f537e9501a1cfe45698cbf86bbc0850ab99f0c38743f2bff65.
Candidate09e: 40ef2d59fe0d6ee4a535939e7d3491b182eda6526b6ada5e712f4f2cb26f0cc7.
All eighteen adopted tests/notes remain untouched by this task.

## Actual RED before own production change

Full current RAM modules, normal/compat:
dffeb4f46c00fed2d671f4f691bf6e4b315f2787c19685c14bc5f549f0d1b523 /
95c715b0eb47b9d22d8dd4e3bb022c3b1b513b2ca358bced65f3246a833c8952.
The public NE loader relocates KERNEL51/52 and GDI100. Guest code takes the
actual MakeProcInstance DX:AX result, calls LineDDA, executes real callback
RETF8 returns, resumes the caller and releases the procedure instance.
No test API substitutes for the public entry or callback continuation.

Both modes first passed ordinary negative/positive and zero-length controls.
Then each endpoint minimum independently failed its literal point assertion:

| Probe | Callback | Actual | Expected |
|---|---:|---|---|
| min x start | 0 | [0,11] | [-32768,11] |
| min y start | 0 | [13,0] | [13,-32768] |
| min x end | 1 | [-32765,12] | [-32766,11] |
| min y end | 1 | [14,-32765] | [13,-32766] |

This is current-source behavior, not a missing-canonical-import failure.
An initial fixture used nonexistent FS/GS getters; corrected to real guest
selector stores before establishing the semantic RED. No production edit
preceded these eight public failures. The previous sentinel can expand the
walk enormously: poll one guest block, reject the first incorrect callback
or excess count, cap execution at512 polls, and park the callback before a
ninth buffer record. Parent test commands also have finite timeouts.

## GREEN, meaningful faults and neighbors

Discovered unit test: test/test-win16-linedda-signed.js. Final fixture SHA256
59188578abe7f42382529fde2fb566fcc5c764d8510c73b716f51fc9ece46ad5.
Each mode passes21 short lines,54 callbacks and63 public API invocations:
minimum/maximum each axis, horizontal/vertical, 45-degree diagonals/reverses,
ordinary negative/positive, cross-zero and three zero-length controls.
Expected points are independent literals, not a copied Bresenham algorithm;
no uncertain tie-breaking/native Windows parity claim is made.

Records check signed points, exact count/end exclusion, full opaque DWORD,
actual callback return CS:IP, callback frame BP and CS/DS/ES/SS/FS/GS.
Uninterrupted guest calls/returns retain full non-result registers and
selectors, exact Pascal cleanup, immediate stack perimeter guards and
callback-buffer guards. Host polls only read observations during a call.
Existing LineDDA void-result-zero policy is explicitly preserved.

Final full current-source RAM module SHA256:
normal2b84559f58464d2afaa802775fc93f0ebaf37881cb3e408717ffc28701ba19b2;
compat8668f239f37fc9561dbf8e0067a656ed5020034798f829499f4e79fe0318c81f.
Foreign WIP is included, not adopted or certified. No module was written.

Ten fresh normal-mode RAM faults fail intended semantic assertions:
four individual sentinel reverts (minimum points), four individual unsigned
widenings (cross-zero direction at callback1), disabled count decrement
(excess callback count), and changed lpData (identity). Unsigned WORD aliases
alone prove nothing; these short cross-zero lines expose the actual wrong
walk without reading private internal state. A separate exact endpoint-
inclusion fault is checked in both modes. Initial ten used the final bounded
callback fixture before count-only reporting/closer lower-guard additions;
all their point/count/data assertions remain unchanged.

All NINE adopted public NE suites pass unchanged in both exact final modes:
Palette37, Debug17/seven logs, Rgn43, MsgTime42 plus mixed Win32/Win16 backend,
SetRect68, PtOffset138, DCPosition121/52 queries, WindowPosition146/96 queries,
Defer215/69 queries. Existing deferred real far/nested/busy callbacks, Z-order,
public NE current-position-ex, USER225 task enumeration/USER54, public PE
LineDDA callbacks/DC adjustment, process/thread callback-retirement lifecycle,
and GDI70/330 font callback contexts at actual TIDs1 and16 pass both modes.
Neighbors keep their assertions; only RAM module selection, compiler mode
and async-entry Promise capture differ. No persistent module/source view.

Manifest, fragment balance, logical AND, handler ESP, silent-stub pins,
no-Python/scratch dependencies, JS syntax, scoped whitespace and unit discovery
pass (3843 tests; this test is unit). Callback census:497 boundaries unchanged.
The optional source-only test-win16-thunk-offsets fails on the PRE-EXISTING
WIN16_CONT_MDICREATE/WIN16_DDE_PUMP collision at ff70. Reversing just this task's
four conversions in its RAM source reads reproduces the identical failure.
It is preserved, not repaired or counted as a pass.

## Publication, evidence and limits

Known /home floor remains breached. No capacity polling, build/game/media,
run allocation, cleanup or reservation6531/6848 execution. Required Node24
WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh is UNRUN; focused tests used
installed Node20.20.2 with experimental return_call. All21 owned paths remain
UNCOMMITTED WIP. No commit/pull/push: publication requires safe headroom,
the required build/focused checks and explicit owned-path commit, followed by
strict-SSH pull --no-rebase --no-edit origin main then push. No waiver implied.

Conditional scratch/runs/win16-linedda-signed-10504-20261220/result.json is not
allocated under this restriction; no fabricated result file. Exact owned Git
diff/new-file patches and hashes are retained in the session; no binary diff
exists because no module was written. Git plus patches recover sources;
regenerate modules with the same complete shared input state for those hashes.
Originals/holds/donors/recovery/UT proofs preserved; pending owner oracles not
repeated. No workers/boxes/Python/Wine/security work/CPU levers/deployment/
DESKTOP_APPS. Box ID/state/expiry/stop receipt: null. No automatic review
rejection. All focused subprocesses/leases must be closed before release.

Closeout: endpoint-inclusion fault failed the intended count assertion in
both modes. Telegram progress/completion API accepted message6888; read
status unknown. Conditional result.json absence checked. Every focused
process has exited, emulator flock leases released, no watcher/tempfile/box
created. Ownership is released in the final board entry.
Final Telegram completion API accepted message6889; read status unknown.
Twelve intended semantic fault checks in total (ten normal plus exact
endpoint inclusion in each mode). No further code changes after final GREEN.

Task10520 adopted after MDIDDE10516 explicit release: callback-owned44-byte
DDA state now preserves nested walks. This test retains every endpoint/data/
count/register/selector/cleanup assertion. Exact callback BP moves from
SP-14 toSP-58; same74-byte lower stack guard moves from[-96,-22) to
[-140,-66), with initialization expanded accordingly. Both RAM modes pass
all21 short lines/54 callbacks unchanged. This supersedes only the former
physical frame placement; it does not weaken the guarded byte count.
