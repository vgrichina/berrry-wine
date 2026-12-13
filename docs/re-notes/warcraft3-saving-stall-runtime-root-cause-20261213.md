# Warcraft III ordinary Save diagnosis, 13 December 2026 (5024)

**5004's cause remains unestablished. No emulator repair was made.** One current
published original, restored from the unchanged4940 three files through normal
LoadGame, completed both an early checkpoint Save and the closest repeated
camp/learned Chain Lightning Save. Both sets were exported unchanged while live
and verified by host length, SHA-256 and reread before Stop. Neither new export
has been restore-tested;4940 remains the verified restore input.

Evidence: `scratch/runs/warcraft3-saving-stall-runtime-root-cause-fix-20261213T5024/`.
Read `result.json` last, `runtime-analysis.json`, `retained5004-analysis.json`,
`diagnostic-samples.jsonl`, each `checkpoint-*/sequence.json` and `export.json`,
`served-validation.json`, `closure-validation.json` and `RECOVERY.md`.

## Retained failure and diagnostic question

5004's354metadata samples show the new file reaching1,880,005bytes and staying
that size for451.921seconds while Saving remained visible through the guard.
The selected final capture confirms the predicate's visible result. That run
has no executed-EIP/file-call/wait trace, so stable size cannot distinguish
continued serialization, incomplete I/O, a missed completion/wait or UI state.
4988's selected capture shows a completed Save; its export was lost to Stop
ordering. It is not a stall.

The question here was whether execution and file calls still advance after
size stabilizes, or a particular completion/synchronization wait remains
unresolved. Source review found synchronous VFS backing-entry writes before
WriteFile returns and synchronous FlushFileBuffers validation, with no deferred
host write queue. The associated-overlapped WriteFile/IOCP completion path and
host Worker wait scheduling were reviewed. The finite IOCP queue's ignored
push failure is a possible independent concern, **not an observed cause**:
this evidence establishes neither overflow nor lost completion in5004.

## One bounded original

Launch Git `7bf3849fd9f8d063f52ff0ba585eade404c868b5`; canonical module
SHA-256 `d38bbd660153cfac967da61a4c3157f4502b15d90cf73ce7ba551cdbef650ee3`.
160source fingerprints, compiler/build facts,393served JS/HTML responses,
12media pins and unchanged4940 input hashes were verified. Node24 LoadPE
caller gate passed. No source was changed or full build performed for this
diagnostic/docs-only task; unrelated GDI function ownership was preserved.

The fixed primary ran11:14:33.038–11:34:33.038UTC, cleanup reserve40seconds.
Normal app defaults, private VFS, Worker512MiB, expanded cache, SwiftShader,
audio/clock/CPU/backend and `defaultViewport:null` were retained. No snapshot,
WARP, forced ticks/clock/RAM, asset/config patch or remote box was used.

The tested5004 save-sequence and exact-once Stop implementations were reused
byte-for-byte; no substitute mock-only repair or new acceptance task was made.
Before the first Save, a run-only observer wrapped public VFS methods and
recorded counts plus a256-call metadata ring (no contents). At most240samples
with at least5seconds between samples read existing slice progress and owning
Worker scalar exports, plus16read-only stack DWORDs per Worker. Stack and
register observations are asynchronous, not atomic. No private game arrays,
hidden map, save decoding/editing or guest writes were used. This observation
can perturb scheduling and cannot exclude a race in the untraced5004 run.

| Ordinary new Save | Bytes | Live export SHA-256 |
|---|---:|---|
| `cause5024` at restored scout checkpoint | 1,779,393 | `7cac0161713157bc5174a23b476a11e1b71055d873b8191c1f2de67065f751d5` |
| `camp5024` after camp and learned ability | 1,949,008 | `1a978f9ae190d11758ba609e5022c284d29cc7df2ee0f746668bb4e991736611` |

Early Save exported11:19:06.129UTC. The same run used ordinary visible orders
to rally the four-unit group, resolve the camp automatically, confirm the
narrator's level-two message and learn Chain Lightning (Level1,120mana tooltip).
All four survived; Thrall550/550HP330/330mana. No later route was attempted.

Camp Save started11:29:07.142UTC, issued11:29:25.062. Main-thread EIPs and
slice counts advanced, with nonempty compute slices and successful MPQ reads
before writes. Its1,641write calls returned success; the file closed normally
at11:29:54.608. Execution and MPQ reads continued after close; Saving disappeared
at11:29:59.534, then selected metadata stabilized and host export was verified
at11:30:04.793. This is bounded evidence of continued computation and successful
completion in5024, not proof about5004's452-second post-size boundary.

Normal Stop followed verified export, retiring runtime/render/memory/audio.
Native exit0, null signal/termination cause, leaked=false;28tracked runtime
PIDs absent, server closed and browser profile removed. Separate finite watcher
and outer receiver closure are retained. The earlier external command-waiter143
is retained as unknown; the detached original remained live and its existing
command was not retried. A later current-frame helper refused terminal state
before connecting, after automatic successful Stop. No stale endpoint contact.

The task stops at this boundary: **no failing live state identifying a concrete
emulator defect, no production fix/regression/exact-reversion claim, and no
postfix original**. The unchanged exports are useful retained bytes, with
restorability still unproved. All frozen actions remain untouched.
