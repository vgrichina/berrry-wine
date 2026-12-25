# LF2 documented 16-bit desktop and green forest, 2026-12-25

**Published mode support and forest/combat PASS; complete caller closure FAIL.**
Commit `8e93aba52337084981c28c5d671ecebb4ce7d3d5` implements real 16-bit launch
desktops and selects that documented configuration for the original LF2 v1.9.
One fresh stock game rendered a continuous green forest floor, accepted ordinary
movement/attack/jump/defend, produced original audio activity and exited naturally
through Escape. A caller state-normalization bug then rejected the independent
census and prevented actual `client.finish()`. The failed scope was canceled and
fully cleaned up. Neither whole-game finish acceptance nor a second guest is
claimed. The [earlier Stage 1–2 and finish PASS](lf2-stage-and-finish-20261225.md)
remains separate and valid.

Evidence is local ignored `scratch/runs/P1-lf2-floor-fill-mode-20261225/` (`D`).
This is Windows 98 emulator compatibility engineering: guest input and inspection
concern only original emulated game state, not real-user capture or security
research. No encoded `.dat` decoding, game/media patch, recoloring, renderer,
window, clock, quality or control-bound change was made. No Wine reference,
generated/external audio, extra worker, external box or deployment was used.

## Primary requirement and implementation

The actual installed original
`test/binaries/candidates/little-fighter-2-installer/installed/readme.txt`, line32,
says **“Resolution: 800 x 600 or above, _MUST BE_ 16 bit colors”**. Its SHA256 is
`67b065ee4774993a364e146d5e99ce90f3da58a1acece186ea6d5a8ba4689345`;
`D/primary-readme.json` binds those bytes. See the [game provenance](little-fighter-2.md).
The previous desktop setter accepted only8/32. The
[owning-Worker trace](lf2-owning-worker-blit-trace-20261225.md) did not establish a
bad sprite-copy rule or capture actual fill intent; its failed oversized reply
and missing ordinary closure remain failures.

`src/10e-gdi-metafile.wat` now retains16 in the existing shared desktop mode state
and returns it from the desktop-depth helper. Zero/invalid values still select32;
indexed8 remains supported. `host.js`, `lib/browser-shell.js` and `test/run.js`
forward16 through their existing launch/app option, and the exact LF2 entry in
`lib/apps.js` specifies `desktopColorDepth:16`. Existing DirectDraw allocation,
format conversion and rendering consume that real mode. Surface storage is two
bytes per pixel with RGB565 masks; no32-bit allocation is advertised as16-bit.
The window compositor remains unchanged.

New `test/test-desktop-rgb565.js` uses real x86 Win32/COM dispatch, not extra-WAT
replacement handlers. It tests BITSPIXEL, GetDisplayMode, primary/offscreen
creation, GetSurfaceDesc/GetPixelFormat/Lock, literal masks and aligned pitch.
Real Blt COLORFILL `0x01000400` with DDBLTFX+80=`0x1262` fills every pixel of a
7×3 offscreen surface with actual packed two-byte words, preserving the complete
100-byte input structure. The same calls retain four-byte32-bit and byte-indexed8
semantics. Defaults, zero and invalid15/24/−1 are covered. The restored-format
test adds desktop16 to nine mode transitions, existing/explicit surface behavior,
RestoreDisplayMode and a fresh actual Node Worker inheriting shared16-bit state.
Both tests are discovered by the normal `test-*.js` collector.

Baseline canonical module `99d5…` fails the new production-path test at
`BITSPIXEL:32 !=16` (`red.log`). The fresh module passes it and the restored-format,
DDraw depth/geometry and indexed-desktop focused tests. `full-3.log` records a
normal physical `flock /tmp/wine-build.lock bash tools/build.sh` PASS before the
explicit nine-path code commit and immediate strict pull/push. Earlier FULL
attempts correctly failed this author's missing host callback review and shifted
union-site anchors; those gates were corrected, with their failures retained.
No foreign change was adopted.

## Fresh published module, caller and admission

The game instantiated newly compiled **2,950,442-byte** module SHA256
`fdacac5aa6ae09799604c4a05e825f240134115bcbb2b4d5d070741940ebbb8c`.
All176 actual compiler input reads match published `8e93aba52`; this is new code,
not baseline99d5 relabeled. The physical FULL module contains shared foreign WIP
and was excluded. Preparation authenticates7,815 Git source entries, all128 actual
Web scripts with query/CJS MIME and real globals, and all524 stock media files.
The intervening `96078f63a` publication changes only documentation. Post-run
`source-authority.json` verifies420 HTTP deliveries,90 source reads, all media,
the actual compiled hash and22 complete CRC-checked1280×900 screenshots.

The bounded receipt uses only ROOT's exact `6bdd1a93…` caller lineage. Its unchanged
stop function saves every field locally and returns a small file/count/bytes/SHA
receipt. The consumer verifies file identity, size, hash and counts before loading
the complete observation. Ten complete controller/framing + maintained queue/
driver + actual-client consumer controls preserve all4,033,753 retained bytes and
exercise removal/save/read/invalid/hash/size/count/missing/truncation failures,
without expanding the1MiB bound. These controls did **not** prove the later
retirement/capture sequence; the actual failure below exposes that omission.
Five actual entry/preloader controls cover isolation and genuine EEXIST. An
initial freeze enumeration encountered a test-output directory named `.js`;
the corrected regular-file enumeration passed and froze52 callers before launch.

The exact `06bf76e0…` owning observer and qualification3 fixture were revalidated
by source/hash equivalence. Their pixel producer supports32-bit surfaces only.
No owning observer was installed in this16-bit guest, no new pixel producer or
tiny Worker fixture was used, and no32-bit pixel oracle was applied to16-bit data.
Current shared-state observations below are read-only metadata, not operation
before/after or guest API-call traces.

ROOT registered this worker2961110 at02:45:34 with whole deadline03:45:34.166Z.
The sole game started02:56:57 under all four heavy/emulator leases, identity,
cancel, deadline, disk/RAM and combined64MiB Chrome/TMP/output guards. Its native
deadline was03:26:57.072Z, cleanup03:27:17.072Z; the independent finite watchdog
was also armed. Prior failed endpoints stayed closed. ROOT's guardian was untouched.

## Actual stock forest, input and audio

`mounted-before-first-slice.json` verifies unchanged original exe/data-index hashes
and, **before the first guest slice**, option16/shared desktop16, explicit mode0,
stored request bpp0 and zero DirectDraw surfaces. Thus LF2 receives its documented
desktop before guest window/surface creation, without inferring intent from navy
pixels. Stock menus selected Stage1 Easy, Henry/P3 and Deep/Template/Deep Team1
CPUs. Image03 records the unchanged arrows/Enter/Shift/Ctrl bindings.

Full images18–21 personally show forest, grass, mountains, fighters, shadows and
a continuous green floor, including active combat in20. Actual paused metadata
in responses069/092 records **all255 live surfaces16bpp, format kind1 (RGB565)**:
primary1280×872/pitch2560 and back794×550/pitch1588. Source color keys remain
present on253 surfaces; primary/back remain unkeyed. Read-only PNG analysis of
the prior floor rectangle's screen coordinates finds zero exact old navy
RGB(0,18,98) pixels in each of four136,568-pixel regions. The predominant captured
floor color is RGB(16,76,16). This is lossless screenshot analysis, not a16-bit
guest copy oracle or proof of a particular actual Blt payload. Actual Fx+80 was
not captured; the native real-API `0x1262` storage proof is independent. No new
sprite-copy defect, Windows-reference equivalence or unseen rendering behavior
is claimed.

Balanced ordinary right movement and Enter attacks moved Henry from the left to
center/right while fighters, enemy positions and health changed. Shift jump,
Ctrl defend and F1 pause/resume were exercised. Responses070/091/095 identify
Stage1-1/code0, pause1 then0 and singleStep0; this run does not claim Stage1-2.
Complete stock-combat telemetry includes322 samples with101 positive peak/RMS
observations; max peak1.4512758255/RMS0.7587966971, context time
151.2431746032→252.8885260771. This proves signal activity, not listening quality
or speed. No performance acceptance is earned.

## Natural guest Quit, caller failure and cleanup

Response096 removed/drained diagnostics and lossless telemetry before Escape.
No owning observer existed. Response097's ordinary balanced Escape produced
unforced exit0/process exit0, stopped=true/running=false, runtimeRetired and
memoryReleased, no pin/errors or guest/starting/thread/render managers, all
physical keys up, empty input queue and zero memory/native bytes in former
renderer/key owners. Image22 shows LF2 gone. Its before/after states independently
retain the same retirement facts and a **nonnull complete/stopped diagnostic
link with no Worker/legacy endpoint**.

The actual client first accepted response097. Capture098 then cleared
`guestRetired` because it contains `value.after.running`, but its reacceptance
branch checked only top-level `value.exitCode`. It therefore failed to recognize
the valid nested retired state. Census100 was locally rejected before reaching
the queue. The subsequent finish request failed the local `nullSafeRetired`
assertion; `client.finish()` itself was never invoked. No full independent
census, final-handler scalar save, finish submission or ACK occurred. An early
WeakRef-null hypothesis was wrong and explicitly corrected on the board; the
actual saved link is nonnull. Existing final-handler/null controls did not cover
this complete client sequence.

The failed scope was permanently closed without endpoint retry. Queue parent
cancellation required SIGTERM/SIGKILL of the controller and native sweep;
normal Chrome close/join is absent. `scope-closure.json` verifies cleanup only,
with scopeOutcome FAILED/acceptancePass=false: nine native receipts have no leaks
or poll errors, all95 recorded PIDs are absent, TMP/FIFO are removed and five
locks are free. The independent watchdog exited naturally without signals.
All52 frozen callers and17 foreign files remain unchanged. No second game ran.

Nine gzip streams have EOF/finish/fsync and independently decoded lengths/hashes.
The complete1,134-row passive stream is3,129,239 raw bytes, SHA256
`486161195349e06f6caa8e258230e6dfde60a01710f2dae1b59ba5a5af8964b6`.
Separate browser raw-hash receipts were not produced before the forced controller
closure; their gzip bytes/hashes are retained, and this limitation is explicit.
Resource guard minimum disk6,310,891,520 bytes/RAM2,889,834,496 bytes and maximum
combined output32,038,912 bytes satisfy the unchanged floors/cap, with no trigger.

## Offline next caller and remaining work

`D/next-caller-offline/client.cjs` normalizes top-level and nested captured state,
invalidates prior census authorization on new state, and applies the unchanged
strict retired-link helper alongside all scalar/input predicates. It leaves the
actual frozen failed client untouched. Final28 controls plus nine ordering controls
reproduce the exact097→098→100 failure RED and exercise the candidate GREEN:
top-level/nested retired positives, explicit-null positive under strict guards,
active/partial/wrong state negatives, retained-alias census failure, census before
retirement, finish without census, and captures invalidating an earlier census.
Synthetic positives execute the actual frozen browser handler/framing, maintained
queue/driver and actual candidate `client.finish()` with ACK and saved-before-
assertions final scalar. No browser/game or old endpoint is used. This is offline
qualification only; it does not repair or relabel the actual failed whole run and
does not authorize a second game for a caller-only correction.

The remaining release criterion is a separately authorized fresh ordinary run
earning the independent censuses and actual finish/normal host joins together
with the now-proved16-bit forest/combat. Earlier successful Stage1–2/finish remains
valid. Recovery and final result metadata are written last after report publication.
Git archives source; retained module, unique evidence, explicit owned patches and
foreign binary diff bind recovery without source/media snapshots. External box
ID, state, expiry and stop receipt are all null.
