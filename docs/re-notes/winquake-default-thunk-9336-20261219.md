# WinQuake absent LS32 arena repair, 9336 (2026-12-19)

**The proved absent-arena bug is repaired and tested. Default gameplay remains
blocked by a later guest-execution trap. Colors remain UNREADY.**

Evidence: `scratch/runs/winquake-default-thunk-9336-20261219/`.
This continues the [9312 diagnosis](winquake-default-thunk-9312-20261219.md),
whose original failure and baseline RED remain unchanged. Current main was
strictly pulled at `c49f168b5b06bc7cf06ba7876a86bec247263aac`.
This work implements Windows98 APIs inside the emulator. No restricted game or
companion disassembly, binary patch, Wine oracle, fallback switch, fabricated
ownership, authority relaxation, download, media copy, subworker or deployment.

## Cause and narrow repair

The earned 9312 default trace rejects shared-heap operation **10**, a four-byte
read at **0x80a3029a**. The address is phantom table **0x80a30046 + 149*4**.
The LS32 arena pointer and slot are both zero. Row54 therefore resolves to
linear110592, unrelated loaded WINQUAKE.EXE section bytes. All17 captured row
fields match the original image, including its nonzero publication word and
spurious table pointer. Authority sequence1 has liveCount0/top0/identitynull.
There is **no connection owner, allocation or lifetime: none was created**.

The real producer, `win16_ls32_pair` in `src/08c-ne-loader.wat`, allocates four
arena slots under DLL_LOAD_LOCK, publishes the arena fields and zeroes the
262144-byte row storage. `win16_bridge_ft_publish` validates a real pair and NE
target table, stores row+232, then publishes row+224. Arena retirement clears
both arena fields. None of these publications occurred at the original failure.

The first failed public obligation is enumeration of allocated connection rows.
`win16_ls_qt_bind` scanned rows without first establishing that their arena
existed; its call to `win16_ft_target` preceded connection ownership validation.
`gl32` correctly classified the resulting address and the shared authority
correctly rejected it. Neither needs a permission change.

The three-line repair checks the arena pointer while holding DLL_LOAD_LOCK,
releases the lock and returns successful *binding* when there are no connection
rows. Direct QT exports already support invocation without an LS32 pair; the
actual NE target still executes. A present arena follows the existing validation
unchanged. No owner, allocation, target table or driver result is fabricated.

## Validation and original

`prepare.cjs` freshly verifies all163 canonical compiler inputs against the
preserved pre-repair module, 29 mounted fixture hashes, all9 original WinQuake
ZIP members byte-for-byte, and all3 retained package pins. The shared original
PAK SHA256 remains
`35a9c55e5e5a284a159ad2a62e0e8def23d829561fe2f54eb402dbc0a9a946af`.
No package or mounted member was copied or downloaded.

The unchanged public regression `test/test-win16-qt-empty-connections.js` has
earned baseline RED in9312 and fresh candidate GREEN here. Its two unrelated
authored PE row patterns must never trigger shared authority reads; real
LoadLibrary16/GetProcAddress16/QT_Thunk execution, NE scratch writes, registers,
stack, returns and ordinary FreeLibrary16 remain checked. Unallocated shared
reads still throw ESHAREDHEAP_ACCESS. The test is discovered in the unit tier.

Fresh direct QT controls pass four real PE/NE execution cases and foreign-owner,
unload/pin and teardown checks. Compiled LS32 controls pass local and cooperative
real pairing, distinct targets, mutation rejection, reference lifetime,
foreign/stale/cancel/attach rollback and retirement checks. The scratch harness
ends before the existing Worker section; Worker execution is not claimed.
The FT fixture-only checks in the initial suite are explicitly static checks,
not compiled FT execution. `focused-green.log` and `connected-green.log` retain
the distinction.

Node24.18.1 locked `bash tools/build.sh` passes **53/53 gates and the unchanged
build budget**. WINE_SKIP_COMBINED_WAT=1 suppresses only optional text output.
Canonical Git plus the immutable owned hunk supplies all163 compiled inputs;
physical foreign WAT is never used or modified. No source-tree copy is made.
The conservative10874880-byte peak preflight passes; sampled build minimum is
1575346176 bytes. Native exit0, no signal/cause/leaks.

Final module SHA256:
`a1ba8fae4ae5e777ffde2220da408f43882c198befa944d9451242a2e4aff720`
(2917261 bytes, +21). `candidate-proof.json` binds all inputs/artifacts;
`validation.json` records before/after artifact identities and size differences.
Recovery is pinned Git plus owned-source.patch/owned-test.patch and the normal
build recipe; no duplicate module or source snapshot is retained here.

Exactly **one** fresh post-repair default original is admitted,
11:21:43.852–11:21:49.182UTC, with600s native/620s cleanup bounds, all3 emulator
locks and the build lock. Registered renderer/audio/clocks/quality are ordinary;
guest arguments are empty. Preflight reserves4MiB above the1.5GB floor, a finite
output guard bounds compact evidence, and sampled runtime minimum is1574166528B.

The original passes the former QT failure, resolves subsequent WDIR/PM exports
and reaches further QT requests. It then reports **RuntimeError: unreachable**
inside `$run` (compiled16691), reached through wrapper17840 and `invokeNeQtSync`.
The log's final diagnostic words are retained without assigning an unproved
instruction or native-contract meaning. Runtime source ledger records exit1.
Control EOF closes the scope permanently; the controller sends SIGTERM to its
supervisor. Consequently the native receipt reports signalSIGTERM/incoming-signal,
the launcher exits143, both pipes reach EOF and no tracked identities leak.
This is neither normal Quit nor a natural native exit1 receipt.

There is no new ESHAREDHEAP_ACCESS or authority-fault record. The later trap's
precise guest operation and cause remain **UNKNOWN**; it is not attributed to
palette code, ownership or an undocumented native contract. No retry, stale
endpoint contact or further behavior edit follows. Port19336 is retired.
No default world, START/movement/fire or normal Quit is proved.

## Colors, performance and closure

No default image was obtained: default colors are UNREADY. The separate
[9288 GDI result](winquake-device-palette-9288-20261219.md), including unresolved
source235 nearest-color substitution, remains authoritative for its explicit
`-dibonly` scope only. It does not explain the new trap or qualify default colors.

The [9336 preparation](../perf/recipes/winquake_shareware/default-thunk-9336/README.md)
contains one UNREADY preparation and zero runnable recipes. A fatal startup
provides no gameplay capture point, and no admitted bound exists for complete
WASNAP/globals/host state plus WARP within current headroom. No snapshot/replay,
CPU/FPS claim, quiet box or deployment. BoxID/state/create/delete/expiry/stop
receipt are all null. All old scopes remain closed; foreign WIP, frozen holds,
recovery helpers and RAW donors are preserved. Publication, Telegram and final
release are recorded in result.json, written last.
