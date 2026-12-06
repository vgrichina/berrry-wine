# Alpha unit9 scheduler branch, 2026-12-06

Evidence: `scratch/runs/alpha-centauri-unit9-work-boundary-20261206T030008/`.
Native disassembly and ordinary guest input here serve emulator compatibility
engineering. No emulator/game-state fix was made.

**A concrete owner-mismatch skip is observed, but the requested confirmed
ordinary boundary and owner1 work decision remain incomplete.** The supervisor
received incoming SIGTERM at 03:06:36.966 UTC, sender UNKNOWN, before the
post-turn base-growth/production check. Neither the deadline nor disk guard
triggered. This closed the original scope; no subsequent endpoint contact,
resend, second original or second restore occurred.

`analysis.json` verifies 70 ordered synchronous entry/successor pairs in
`game-stacks.jsonl`. At 0x56084d, EBX=9, ESI=0x91e9d6 (unit9+10) and the
established frame's faction argument is copied. The next selected block is
0x560906, with the same instance, ESP, EBP and EBX, ECX=1 and EDI equal to
that faction. The narrow native excerpt establishes the intervening sequence:

```
0056084d  mov edi, [ebp+8]
00560850  xor ecx, ecx
00560852  mov cl, [esi+4]
00560855  cmp ecx, edi
00560857  jnz 0x560906
```

Thus the actual branch at **0x560857** skips unit9 in these observed faction
passes because owner1 differs from the scheduled faction. Seven scheduler
entries at 0x560800 have copied faction arguments 2,3,4,5,6,7,0 and return
0x515d1e; each supplies ten unit9 owner-mismatch pairs. All original retained
records are instance0, syncDepth0. This is stronger than endpoint absence:
it directly observes the unit9-attributed comparison path and its successor.
It does not explain the unobserved owner1 processing route or claim this is
the reason mine work failed over a confirmed boundary.

There are 169 retained selected records: seven scheduler entries, seventy
comparison entries, seventy skip successors, and twenty-two allowance59e6f0
entries with copied unit argument9. Allowance entries return to other callers,
including 0x54331b and 0x59ed3f. Their **entry EAX is not a return value**.
No retained unit9 helper552d70 return, scheduler allowance return/subtraction,
dispatcher4cdc30, mode1 entry4c9880 or work-store execution establishes those
later decisions. These missing samples are not global absence evidence.
The earlier mode0 display query was not repeated or counted as work proof.

The passive run-local hook wraps the existing synchronous `log_eip` import,
copies registers, four stack DWORDs, three frame argument DWORDs and the
verified 52-byte unit9 record, then forwards the original import unchanged.
No guest memory/register or diagnostic-setting writes are made by this hook.
The existing range is 0x4c9880..0x59e6f0, armed at 5757 through 12256;
the actual original ends at S6036. A fixed selected-site set filters copies,
retaining at most 2,048 process-wide. The normal copied-entry observer still
runs unchanged and suppresses its own records after its existing four-record
cap. The selected-copy cap was not exhausted; its suppression counts are zero.
The wrapper was attached to all three restored import closures. This does not
qualify Workers/child processes or turn block-entry observations into interior
instruction/store observations. In particular 0x4c9d1f is not guaranteed to
be a block entry; a selected address alone cannot prove its store or absence.

Before Alpha, a harmless authored fixture was saved and strictly restored with
delayed arming. The first fixture quit normally but failed its allowance-entry
argument qualification: its authored allowance call omitted arguments. That
failure and its pins remain retained. A corrected fixture was saved separately
and restored in a fresh scope with the same final runtime/hook closure used
for Alpha. It proves exact entry arguments (9,2,0), actual helper return0 and
allowance return4660, each in main, a real synchronous callback and both
cooperative instances. Balanced mouse100,100 was consumed and dispatched;
the exact planned unit-record read expression, snapshot, PNG/window-geometry
queries and ordinary quit passed. No numeric key was planned or sent.

ONE strict S5756 restore matched all 512 MiB, every one of 4,411 mutable
globals in each of three instances, and all 19 host-part digests before arming.
Exact saved execution arguments, module613b8a3e, snapshot8d7bf7e3 and all512
media identities passed pre/postflight. Historical complete host-load identity
is unavailable; qualification records current host bytes. The requested
`docs/re-notes/alpha-centauri-formers-work-branch-diagnosis-20261206.md` was
absent; its retained predecessor `diagnosis.md` was read instead, along with
the attributed query, rearmed trace, tracer coverage and project documentation.

Five ordinary choices were sent: open Gaia's Landing, close it, Turn Complete,
visible Yes, visible OK. The personally reviewed live pre-turn base capture
`03-base-settled.png` shows growth9 turns and Colony Pod production8 turns.
The Yes selection and dismissed prompt/map were reviewed. The post-confirmation
map shows year2111/energy46 versus year2110/energy45 before. **These do not
replace the missing post-turn base counters. A confirmed ordinary boundary is
not claimed.** No cancellation, mine reissue, extra turn or guest write occurred.

The initial read and every retained synchronous unit9 copy have position46,22,
prototype1, owner1, order6, work2, spent0. The final synchronous copy precedes
the interruption; no final endpoint unit read completed. Equality establishes
neither zero intermediate changes nor zero unchanged-value stores.

The original advanced280 batches through73 matching immutable request/reply
envelopes, at most5 TOTAL advances each, using5 of8 choices and280 of6500
allowed advances. All published requests have matching replies; no UNKNOWN
request or stale contact was introduced. The original controller/child exited0
with both streams EOF after incoming SIGTERM; this was not ordinary quit.
Both fixture generations quit ordinarily. All recorded launcher/controller/
runtime PIDs are absent, native receipts report no leaks, the board watcher
was stopped, and owned admission descriptors closed. Minimum sampled /home
free space across these runs was3,281,043,456 bytes.

All400 final pins remained unchanged, including runtime MIDI dependencies,
compiler inputs and retained module facts. Actual final fixture-save/fixture/
original loads (136/138/140 distinct files) match those pins. Absolute
Node24.18.1 path, binary SHA and native zstd round trip were enforced in owned
Node children. Recovery records exact Git0f9efe38820b plus relevant binary/
untracked patches and owned-input patches; module/media remain at referenced
paths. No maintained code, build, WARP, full dump, module/media copy, worker,
benchmark box or deployment. Box ID/state/expiry/stop receipt are null.
