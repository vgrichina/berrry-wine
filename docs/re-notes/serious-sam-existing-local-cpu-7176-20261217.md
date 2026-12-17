# SeriousSamCPU7176 — existing-local IP bookkeeping (2026-12-17)

This is Windows 98 emulator CPU compatibility/performance work. Guest binary,
memory and input observations establish emulator behavior only.

Evidence is in the ignored
`scratch/runs/serious-sam-existing-local-cpu-20261217T7176/` directory. This
bounded result is nonadoption after a harness preflight failure. The native
premise is supported; complete runtime qualification and a CPU gain are not
earned.

## The one encoding

The candidate changes only `th_fpu_mem_ro` (function 1094). It first loads the
base register, saves the original IP briefly in the existing `$g`, advances
IP by four, then loads displacement through the saved original IP. The
existing group assignment follows immediately and is unchanged. ROOT7164's
source facts establish that `$g` had no prior read or write. All eight i32
and two f64 local declarations, other functions, globals and layout remain
unchanged. No second lever or 7116 extra-local encoding is used.

Strict initial pull selected `310b04f1e4e678a62c6f6123c456480e52627608`.
The compiler pins 173 canonical Git inputs and the runtime inventory pins
247 physical files, preserving foreign WIP. The source change is retained
as `owned-candidate-source.patch`; physical `src/06-fpu.wat` remains unchanged
through closeout. Maintained `Q.compatible` passes sole function 1094, identical
noncode sections and identical local declarations for both named and current
snapshot twins. The rejected 7116 nine-i32 encoding is not eligible.

Candidate raw SHA-256:
`a92fc378e1494defd512d6ed1e4c08ef40082cf28781846f1c39171cf82c9957`.
Named SHA-256:
`8f61eb25277ff8fb8df06fea4a7fa543eb4a6548006dbacb1ccd0169a475b55a`.
Current snapshot twin SHA-256:
`6779c73449d3754e7d92892c72e56dc8d469ca1dd7cc56e984bd7d193e01ee11`.

## Fresh lowering, before game qualification

Fresh Node 24.18.1 / V8 13.6.233.17-node.50 captures show LF entry 19 to 15
instructions, with 11 to 9 memory instructions. The ordinary automatic-tier
synthetic hot TurboFan entry is 11 to 10, with memory instructions unchanged
at five. LF prologue initialization remains 0xc words in both arms. Forced
LF images are 8128/8128 bytes; automatic LF 9664/9600; synthetic hot TF
5440/5440. The latter is not the historical game-trained 8896-byte image.

Fresh V8 15.7.57 optimized shell images are 6272/6272 bytes, entry 11 to 10
instructions with memory five to five. SpiderMonkey C158.0 Ion images are
7733/7733, entry 13 to 12 with memory seven to seven. These counts support
the native premise only. They are not CPU measurements, game qualification
or FPS evidence. Full image gzip recovery and each inspected native slice
and disassembly are retained with actual closure receipts.

There was a retention-order error in this first native helper: eight closed
raw images were removed after an in-memory gzip roundtrip, before an actual
new-file recovery. `native-retention-order-erratum.json` discloses that
deviation. All eight exact files were subsequently restored and hashed.
A separate fresh retirement then recovered each to a distinct new path,
fsynced it, compared complete bytes and hashes, and fsynced the proof journal
before removing those restored duplicates. That later proof is in
`native-closed-duplicate-retirement.json`; it does not retroactively establish
the required earlier ordering. The prospective game helper was corrected
before admission. No runtime/native scope was rerun for this correction.

The original recording uses a legacy export layout. Current default snapshot
preparation of its base changes section 7 only; the maintained full module
compatibility check rejects that export difference. An old calibration
qualification also refuses the current producer fingerprint. Both refusals
are retained and are not represented as current qualification.

The existing 6960 note documents the explicit compatible execution-twin
transport. For the original 450-batch WARP, unchanged legacy exports reproduce
the original module exactly; original-to-control compatibility declares
the already-landed function 8335 change, and original-to-candidate declares
8335 plus 1094. Control-to-candidate remains sole 1094. Authentication of the
original checkpoint and recording is distinct from the declared executing
module. No checker, expected state, input or producer identity is rewritten.

## Recovery and limits

Git is the source archive; no source-tree snapshot is retained. The run holds
the selected source patch, full binary patches against pinned controls,
compiler facts and manifests. The new proposed fault-order regression is
retained as `owned-new-test.patch`, with an exact new-file recovery proof.
Its unit-tier discovery and execution against both control and candidate
pass. The uncommitted proposed test was removed only after another exact
new-file recovery from its retained patch; it is not published as a test
addition.

All heavy phases require exclusive ALL3 admission, 4500 MiB and 2100000000
free bytes at entry, and continuous 2500 MiB / 1610612736-byte floors. The
incremental board reader requires both a global release delay and an observed
ALL3-free window of at least 3500 ms, resetting after failed resource checks
or slot probes. Admission expires at 2026-12-17T13:59:19.478Z. Peer waits do
not cancel admission or extend a phase. Initial metadata fixture errors and
the compile launcher identity correction are retained explicitly.

The original 6992 START, 6900 actual END, 7072 A-end and 7116 recovery bases
remain protected. No deployment, DESKTOP_APPS, Spelunky Delphi, laptop
SEH/CALLRET/PIC or UT implementation is changed.

## Matched original-game native evidence and focused checks

The game-native phase admitted at 09:37:30.134Z with all three slots,
5088.78 MiB available RAM and 2488565760 free bytes. The observed ALL3-free
window was 3549 ms, and the last global release preceded admission by
7316 ms. Both ordinary automatic-tier Node24 children and the enclosing
phase exit0 with BOTH_EOF and no leaks. Both replays retain the original
19251..19701 marks, 8908 run calls, 490232 export calls, 122034 import calls,
two instances and strict FULL hash 1057472958:2766553269, without settings,
flushes or loose comparisons. This is native training, not full acceptance.

Fresh game-trained LF images are 9664/9600 bytes and their entries are
19/15 instructions, memory11/9, with identical 0xc-word initialization.
The hot TF images are **8896/8896 bytes**, entry11/10 instructions,
memory5/5, and both frames remain0x80. Control entry0x28..0x5b uses
ADD/store/SUB; candidate0x28..0x58 uses LEA/store and retains oldIP in r12.
Its base load0x3a precedes IP write0x4a, then displacement load0x51 uses
that original IP. Group initialization starts0x58. All four fresh images
are included in `game-native-comparison.json`. Synthetic TF5440 is not
substituted for the actual game body. No speed ordering follows from these
counts or equal whole-body sizes.

Focused admission at09:40:47.133Z retains the same floors and handoff.
All five children exit0/BOTH_EOF/noLeaks. All400 maintained x87 sequences
compare complete C/V state independently in fast and slow modes, totaling
1600 executions; baseline case376/seed1144999785 remains the sole disclosed
fast/slow discrepancy. Both arms pass the production raw-operand/caller
controls and six new malformed-thread fault-order, wrapping-IP and aliased
operand cases. The new test was discovered in the unit tier. These checks
do not replace original450 runtime, all-instance or lifecycle evidence.

## Bounded failure and disposition

The full WARP exactness phase admitted at09:42:16.333Z and released at
09:42:18.018Z. Its first original-only preflight exits1 with no termination
cause, signal or leaks and with BOTH_EOF. The helper incorrectly calls
maintained `Q.compatible(original, original)`. That checker deliberately
requires distinct code bodies, so it reports `distinct code bodies required`
before snapshot reads, WARP replay or WebAssembly instantiation. The
candidate's already-passed sole1094 check is unaffected. This is the author's
harness error, not an emulator counterexample, an unsupported native premise
or a measured CPU negative.

The failed scope, helper and output paths remain closed and unchanged.
There is no retry, checker modification or second lever. The dependent
native-exact queue never admitted; its PID/start identity was checked before
SIGTERM, and actual143/BOTH_EOF/noLeaks is retained. No native CLI game,
Worker lifecycle or internal transactional checkpoint qualification was run.
The prepared tiny observer/format/recovery controls are not substituted for
those missing game gates. Metadata-only fixture and review-reader errors
are retained separately, including the wrong META-key expectation and
extensionless JSON receipt loader; neither reran a native capture. The first final-audit watcher-token literal
is explicitly invalidated; corrected audit v2 derives the token from its
retained actual stat and confirms the original process identity is absent.

The combined original450 full512/every actual raw global+instance at
START/originalMARK/actualEND, FULL/GHASH/FP99 every crossing, native
HOST/API/GPS/PNG/exact work, every internal checkpoint and actual Worker
exit+awaited joins gate remains **unearned for this candidate**. The training
strict FULL checks above remain passes; they do not fill the missing gates. Endpoint-only7116 evidence does not fill
the gap. No quiet measurement or bench allocation follows. Box ID, state,
expiry and stop receipt are null. There is no instructions:u, CPU-time or
FPS improvement claim.

Physical06 remains SHA256
`d2b638dd76394c10a849f76b3ce66bdab263d975bcd80f170d8a8ebddc627a1b`.
No emulator source or test change is adopted. This is a documentation-only
publication; the compiler-only build and focused tests above do not establish
a Node24 flock full-build pass, and no such full build is claimed.

## Recovery recipe

The run's `RECOVERY.md`, `selection.json`, `binary-differences.json` and
`owned-candidate-source.patch` bind the initial Git revision, source hashes
and complete raw/named/snapshot module identities. The three unique candidate
modules remain retained. Recover a byte-exact closed-file copy to a new path
with `node scratch/runs/serious-sam-existing-local-cpu-20261217T7176/recover-retained.cjs candidate.wasm NEW_PATH`
(or `candidate.named.wasm` / `candidate.snapshot.wasm`). All three commands
were independently exercised with actual new files, fsync, full byte equality
and SHA checks before retiring only their closed recovery duplicates.
This tests recovery from retained modules, not application of the Git binary
patches and not runtime qualification. Git binary diffs are also retained.

Native full-image gzip receipts retain raw lengths/hashes and selected
1094 slices/disassemblies. The earlier retention-order deviation remains
explicit above. Protected6992 START,6900 END and7072 A-end are also the7116
recovery bases and are verified without mutation. No source-tree copy,
media bundle or game binary copy is an archive. Failed scopes and spent
output paths must not be used by a future task. Publication, delivery and
ownership release precede `result.json`, written last.
