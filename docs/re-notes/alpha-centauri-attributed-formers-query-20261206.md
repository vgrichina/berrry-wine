# Alpha unit9 Formers display query, 2026-12-06

Evidence: `scratch/runs/alpha-centauri-attributed-formers-query-20261206T023906/`.
This is emulator compatibility engineering: native branches and narrow guest
fields explain execution inside the Windows 98 emulator.

One strict S5756 restore and one balanced ordinary map click at (535,294)
identified the actual unit9 estimate call. No End Turn, cancellation, mine
reissue, guest-memory/register write or second original occurred. Twelve
immutable matching request/reply envelopes advanced 16 batches, at most five
TOTAL per request, ending at S5772. One UI choice of six allowed; 16 of 120
allowed advances. The retained operation stayed within the 15-minute bound.

`03-query-settled.png`, personally inspected, shows Operations Director:
**Unit Type: Formers / Orders: Construct Mine / Turns to go: 7**. The first
restored capture has incomplete presentation; the later capture is the
reviewed display result. The cancel option was not selected. No modal dismissal
was needed to answer the query.

The exact diagnostic was `--trace-eip-range=0x4c9880-0x4c9880
--trace-eip-detail --trace-eip-from=5757 --trace-to=5800
--trace-eip-dump=0x91e9cc:52`. Actual execution stopped at 5772. Detail has
no record cap; its window and exact entry, rather than a broad routine range,
bounded output. `trace-at` remains an endpoint sampler and was not used here.

The entry line copies EAX=9, ECX=6, EDX=2, EDI=0, ESP=0x074fa918,
EBP=0x074fa934 and syncDepth=0. A passive run-local wrapper of the **same
existing synchronous `log_eip` import** copied four entry stack DWORDs:

| Entry stack | Observed value | Native interpretation |
| --- | --- | --- |
| ESP | 0x004d0bec | Return immediately after call at 0x4d0be7 |
| ESP+4 | 9 | Unit index |
| ESP+8 | 2 | Signed order6 minus four |
| ESP+12 | 0 | Query/estimate mode |

`game-stacks.jsonl` and the existing detailed EIP line are synchronous copies,
not later endpoint reads. There is one retained original entry. Instance0 is
the main instance in this run; syncDepth=0 does not assert a nested callback.
The wrapper calls the original import unchanged, reads sixteen stack bytes
through that instance's translator, and retains at most 32 entries per instance.
It changes no guest field or diagnostic setting. No maintained code fix was
needed.

The same entry's verified 52-byte unit9 record at 0x91e9cc has position
(46,22), prototype1, owner1, signed order6, work2 at +37 and spent0 at +40.
Its base follows the previously verified 52-byte stride, not a new layout
guess. An initial narrow read agrees. No post-query unit read completed;
neither this equality nor the prior equal endpoints establish zero stores.

`native-query-path.txt` and the preceding branch diagnosis identify the native
calling convention: 0x4d0be4..e6 pushes mode EDI, order-minus-four EDX and unit
EAX; 0x4c9880 establishes EBP so arguments are [EBP+8/+12/+16]. The routine's
plain RET and caller cleanup are consistent with caller-cleaned stack arguments.
The caller increments EAX before formatting the displayed estimate. **No live
return EAX was sampled**, so entry EAX=9 is not a return or allowance value.

For mode0, the native test at 0x4c9963 skips the order store at 0x4c996e.
The later 0x4c9c83 mode split selects the estimate side rather than the
nonzero work path at 0x4c9cf8. That estimate code calls allowance59e6f0(unit,0),
subtracts live spent, conditionally adjusts estimated accumulated work, clamps
the divisor to 1..255 and divides the rounded remaining requirement. The
nonzero path instead calls mark-spent59ee50 and reaches work-store0x4c9d1f.
These are static semantics of the observed call's mode, not a dynamic interior
trace. The observed entry and displayed seven establish a unit9 mine estimate
query; they do not prove execution of mode1, the scheduler helper552d70 return,
the allowance return, an individual interior branch/store, or its absence.
No Worker/child coverage or absence claim follows from these observations.

Before diagnostic arming or input, the original restore compared every byte
of 512 MiB, all 4,411 mutable globals in each of three instances, and all 19
host-part digests. The saved module613b8a3e, snapshot8d7bf7e3 and all512 media
pins passed before and after. Exact saved execution arguments were retained;
this recipe has no save-vfs argument to replace. Historical complete host-load
identity remains unavailable; this is current recorded host qualification.

Qualification had two retained setup failures before Alpha. The first fixture
restore refused added ValueProbe flags because they change the fingerprint;
the flags were removed, without weakening admission or contacting the closed
scope. A fresh fixture then proved main/synchronous capture and balanced mouse
delivery, but its cooperative check failed: authored CreateThread flags4 had
left the threads suspended. It quit ordinarily. The corrected authored fixture
was saved separately and strictly restored in a fresh scope. It proved delayed
exact-entry main, syncDepth1 callback and both cooperative observations with
known (9,2,0) stack arguments, consumed/dispatched balanced mouse, narrow read,
snapshot and ordinary quit. No numeric key was planned or sent. Its final
runtime/hook closure is the same one used for Alpha.

396 source pins, including runtime MIDI dependencies, compiler inputs and
retained module facts, stayed unchanged. Actual fixture/original CommonJS loads
(138/140 distinct files) matched pins. Absolute Node24.18.1 path, binary SHA
and native zstd round trip were enforced in every owned child. Recovery uses
Git de0b7fff5480 plus relevant binary/untracked patches and owned-input patches;
module and media stay referenced at their existing paths. No source archive,
full dump, module/media copy, WARP, worker delegation or box was created.

After the reviewed display capture, the supervisor received incoming SIGTERM
at 02:45:42.939 UTC; sender UNKNOWN, disk/deadline guards not triggered.
This was not ordinary original quit. Runtime/controller exited0, both output
streams closed, no leaks. The subsequent final-read and quit attempts were
refused locally **before publication**; there was no stale endpoint contact,
resend, unanswered published request or second original. Historical request128
remains untouched. All owned runtime/reader PIDs are absent and admission locks
released; minimum observed /home free space 3,521,298,432 bytes. No watcher or
owned temporary process remains. Box ID/state/expiry/stop receipt are null.
