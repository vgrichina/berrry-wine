# Moto Racer DOS seek error contract — 8512, 2026-12-18

The public KERNEL.102 DOS3Call seek error contract is repaired. An unallocated
BX previously reached the general handle translator's internal assertion;
AH42 now rejects that index through the existing host-file failure path and
returns CF=1, AX=6. It neither maps the invalid handle onto another file nor
reports success. The original postfix reaches the same 00106d0c/72f8 call,
receives that error, continues, and traps later at 001053e3. Installation,
generated shortcut, solo race, owned driving, lap and normal Quit are UNREADY.
The bad handle/frame producer is still UNKNOWN; this is not an underlying
installer repair or a font-cause claim.

Read together with [8488](moto-racer-after-font-8488-20261218.md),
[8464](moto-racer-font-enum-8464-20261218.md), and their 8448/8424 links.
Guest instructions and input were inspected solely for Windows emulator
compatibility engineering. No Wine reference, guest patch, payload launch,
seeded registry/files, fake font, space/read-count constant or handle remap.

## Exact call and caller path

Owning worker instance1/TID2 records681..686 are distinguished from the main
RPC mirror (whose CS is zero), and from other TIDs with their own sequence
numbers. At record681: EIP00106d0c, CS000f, AH42/AL02, BX72f8, CX0002,
DX0002, DS=SS034f, ES01ff, BP0301, SI fd84, DI fd2a, SPfc6a,
linear ESP0078fc6a, CF0. The stack begins words 6d11,000f,01ff,e003,
ff6e,0301,72f8,01ff. The bridge temporarily uses its host-call stack
(ESP0084fff0) while savedESP remains0078fc6a. The actual host seek is
(-1,131074,2), returning -1. Record684 returns AX0006/CF1; BX/CX/DX,
BP/SI/DI, DS/ES/SS/CS, guest ESP, captured stack, file map and general map
are unchanged. Upper EAX is ffff after the existing bridge; DOS's error ABI
uses AX. No new callback/context behavior was added.

The exact original SETUP.EXE segment1 disassembly shows the returned far
address6d11 jumps to6d15. This middle seek does not immediately test CF:
it performs arithmetic, then6d3a..6d43 reads DX/CX/AL from SS:BP+6/+8/+10.
The captured data there is text `allShield_Win\0_iserr31.i`, not a coherent
stack frame. Its words6c65/5f64 and byte57 exactly explain record685's
second seek AX4257,CX5f64,DX6c65,BX72f8 at00106d4e. That call returns
CF1/AX6 too; 6d57 branches to6d5e and then675f cleanup.

The wrapper's ordinary6c9a load is BX=[SS:BP+4]. At the captured BP0301,
that word is6968, not72f8. Thus the current bad frame alone cannot explain
how the earlier handle was loaded: an earlier BP/control-flow/argument
producer is missing. Do not equate that inference with proof of a callback
bug. The final trap is at SETUP's53e3 `lea -2(%bp),%sp` epilogue with
BPffff (previous reported EIP53a8); the actual prior corrupting instruction
has not been observed.

## Handle provenance and callback limits

The existing file allocator uses a dense shared small-handle table, starting
at5 (0..4 reserved); general aliases start at0100. All captured maps and719
owning host-call records, including open/create results, close, seek and
per-instance/TID context, are retained in seek-contract-proof.json and raw
events. At the bad call live small slots are5,6,7,8,10,11,12. General allocation
count is115, the maximum observed. No72f8 allocation or DOS45/46 duplication
was observed. Existing global-table visibility across parent/child contexts
was preserved; no new inheritance semantics were implemented or proved.
No capture establishes a valid inherited file becoming72f8. Earlier guest
writes and any unobserved provenance remain UNKNOWN.

The five preceding genuine font enumerations have matching DS/SS034f and
stable BPfd86 across entry/callback/resume. Their public controls pass.
This does not locate the later BP0301 transition; fonts are not blamed.

## Public regression and validation

New test/test-win16-dos-seek.js emits authored NE instructions with genuine
relocated KERNEL.102 FAR calls and real host files. Baseline fails at the
first unallocated general index0101 with CA16A9F3(257,0); fixed passes16
cases: valid absolute, negative-relative, end, high-word65538 and beyond-EOF
positions; invalid7/255/256/257/72f8/fffe/ffff; stale closed handle; independent
cursors. It checks CF/AX, failure DX preservation, BX/CX, Pascal SP,
BP/SI/DI/DS/SS, unchanged file lengths and cursor preservation. Unit-tier
discovery is verified. Standard-device behavior and all general aliases are
outside this regression's coverage; existing mapped aliases remain on the
same translation path.

Nine related controls pass on baseline, fixed and diagnostic modules:
64 public EnumFonts context cases,144 EnumFontFamilies cases, interleaved
file copy, system module files, DOS boot drive, directory attributes, legacy
seek, GetMenuString and Win32/NE context. Four additional fixed controls
pass: WAT GDI enumeration, font sizes, lazy file read, Win32 seek/write gap.
A real Worker selective-observer control also passes16 public seek cases.
The corrected once-only observer passes; an earlier beforeExit reporting
loop failed its finite180s native deadline (143), retained losslessly in a
verified gzip. Initial development failures (standard handle4 aliases a real
legacy host file; two review-census builds; observer assertion) are retained,
not counted as passes. Standard-device assertions were removed from the
regression rather than changing their unrelated implementation.

Locked canonical build: `flock /tmp/wine-build.lock bash tools/build.sh`
passes (compiler366.8MB). Production fixed module SHA256
`de1de3e0128ee1fafcb4d820533e22d1d94007ea597d53cacdb1a178dd622bc0`;
baseline `1873fe975bc513d47035086b1814e0681d67a0c3ef41de7b6f8eb5a5902aef7b`.
The source view pins Git fed0d6ac46ead456f41aa9fb697180a712e179f3 and only
this task's WAT/test/review paths. All162 source hashes, module identities,
364 served HTTP JS/module/map records and independent fetches are checked.
Foreign host/GDI/FPU/uop/allocator/review changes were excluded and preserved.

## Exactly two original scopes and recovery

8488 stage.cjs was reused against retained MOTORACE.rar SHA256
`1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33`.
All16 members match8424 and SETUP.PKG is immutable. Recover from the retained
RAR at scratch/runs/coordinator-motoracer-intake-20261218T1825Z/MOTORACE.rar
using this run's stage.cjs. Start original setup, keep its default path and
use only its generated shortcut if installation ever succeeds.

Original1 uses canonical baseline plus a run-local read-only global Win16
trace sink. Its route differs (malformed message boxes, then worker-loop
unreachable); it does not reproduce72f8 and proves no installation. Original2
uses production fixed plus recoverable selective diagnostic WAT markers and
read-only exports, with the selective sink on host and actual worker. Those
markers change no guest API result/input; diagnostic controls ran before this
retake. It reproduces72f8 and the error return above, then001053e3. This is
an instrumented postfix, not an uninstrumented-production gameplay claim.

Both use visible /opt/google/chrome/chrome, normal Auto/clocks/quality/browser
configuration, original setup and no donor recovery map changes. Both native
scopes exit0/no leaks, Chrome exits0 with both EOFs/profile removal,
guestRetired and memoryReleased. Cleanup is forced, not normal Quit. Failed
scopes were closed and never contacted again. Both hold all three existing
emulator locks in ascending order, whole-set retry, finite queue, >=2GB disk
and >=2.5GB RAM admission,1.75GB live guard. Original2 admission2061037568B,
sampled minimum1997438976B; no guard waiver or peer kill. No external Boat
box was created (id/state/expiry/stop receipt null).

Evidence: `scratch/runs/moto-racer-seek-handle-8512-20261218/`, especially seek-contract-proof.json,
coherence.json, baseline/fixed/diagnostic module facts, control logs, both
native summaries, HTTP hashes, fatal screenshots, and source patches.
result.json is written last after publication, delivery and release.
The [perf preparation](../perf/recipes/moto_racer_bmg_demo/seek-handle-8512/README.md)
has zero runnable measurements, no gameplay WASNAP/WARP and no timing claim.
