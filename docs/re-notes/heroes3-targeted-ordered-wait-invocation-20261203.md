# Heroes III targeted ordered wait invocation, 2026-12-03

One fresh original Orrin south walk supplies **18 positive ordered same-stack
wait invocations**, each taking the initial already-due branch and returning
to the walk caller. All **72 records** are retained, generation **1**, with
**zero suppression**. Narrowing to five actual block-entry sites addresses the
positive record-cap blocker in **14b64faae** without resetting, rearming or
bypassing the maintained observer. This does **not** complete Dashboard
**T-44b9e20f-570d-4c4c-b6f4-10e49c062790**'s separate quiet-browser comparison.

Evidence: `scratch/runs/20261203-heroes3-targeted-ordered-wait-invocation/`.
`probe-sites.json` preserves exact existing expressions and stack operands;
`probe-through-5965.json` preserves actual ordered tuples;
`runtime-findings.json` contains their checked contiguous sequence groups.
`analyze.cjs` validates these against raw control replies and closure receipts.
Only this note changes in Git.

This is original guest input/disassembly observation for Windows 98 emulator
compatibility and performance engineering, not security work. The Dashboard
request, H3 base note, predecessor observation/specs/findings/controller, and
clock-dependency and static wait-service notes were read. Existing original
listings were consulted for stack/branch semantics; no new static callgraph or
broad helper probe run was performed.

## The actual ordered invocation

The observer was armed **once at frozen boundary 5711**, immediately before
the known second destination press at scheduled batch 5711 (release 5715).
The immediate report has generation 1 and zero observations. Its only sites
are `0x4d2290`, `0x4d22a0`, `0x4d2355`, `0x4d2361`, and `0x4748f7`.
Periodic, helper and walk-start sites are omitted. At boundary 5781 there are
16 records; at 5965 there are 72. Both reports have zero suppression, and the
first 16 records remain unchanged in the final stream.

The **first four consecutive actual records**, all generation 1:

| Sequence / observed entry | Copied values |
| --- | --- |
| 1 / `0x4d2290` | ESP `0x074fc444`; `[esp]=0x4748f7`; deadline ECX `0x8d4bd` (578749); both copied outer guards zero. |
| 2 / `0x4d22a0` | ESP `0x074fc420`; saved caller `[esp+0x24]=0x4748f7`; clock EAX `0x8d8d7` (579799); ESI and `[esp+4]` both `0x8d4bd`. |
| 3 / `0x4d2361` | Same ESP and saved caller; EAX `0x41a` (1050); saved deadline `[esp+4]=0x8d4bd`. |
| 4 / `0x4748f7` | ESP `0x074fc448`; EBP `0x8d4bd`; EDI 0; `[esp+0x14]=3`; `[esp+0x18]=0x32`; ESI `0x088f0400`. |

At entry ESP=S, the initial clock landing and supported exit have ESP=S−0x24,
the copied saved caller agrees at `[esp+0x24]`, and the caller continuation
has ESP=S+4. The deadline agrees at entry, clock return, exit and caller EBP.
Original `sub eax,esi` at `0x4d22a0` yields signed **1050 >= 0**; original
`jns 0x4d2361` therefore selects the positively observed common exit. Its
recorded EAX is exactly that subtraction result. The next observed boundary is
the original walk continuation. No ret-interior observation is claimed.

The remaining sequence groups are 5–8, 9–12, …, 69–72, with the same four-site
order and checked stack/caller/deadline relations. All 18 initial predicates
are nonnegative. This pairing uses contiguous retained records with copied
operands, **not histogram bins**, a fabricated call token or per-tuple TID.
The subtraction is recorded for the signed branch test; no duration or wait
share is calculated.

| Configured block entry | Positive hits / retained records |
| --- | ---: |
| Wait entry `0x4d2290` | 18 |
| Initial clock return `0x4d22a0` | 18 |
| Loop clock return `0x4d2355` | 0 |
| Supported exit `0x4d2361` | 18 |
| Walk caller continuation `0x4748f7` | 18 |

These invocations exit before the wait's message/helper service loop. No
positive early-wait loop or helper nesting was obtained, and no global helper,
Sleep or recursive-wait absence follows. ValueProbe covers synchronous
main-instance callbacks; boundary getters at 5711/5781/5965 report TID 1.
There is **no per-tuple TID, immutable call token, cooperative/Worker coverage,
or cross-thread TICK/RPC join**. Unconfigured execution remains outside the
record. Instrumentation changes fast paths and does not qualify browser timing.

## Original route, build and closure

The existing successful fresh route was retained, including the character
panel/chest interactions and ordinary paired controls. No snapshot was loaded
or compatibility override used. Personally inspected captures at **5681,
5781 and 5965** show Orrin moving south relative to the castle, with the camera
following and southern coastline/objects revealed. Gold remains **21,500**.
This establishes travel; combat, audio and further game completion are unknown.

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed;
the lock was released before gameplay. Maintained entry-observer **8 groups**,
ordered-observer **8 checks**, and control-session framing/lifecycle/deadline
tests passed. The optional actual-WASM entry fixture was not requested.

Qualified Node **24.18.1** / libuv **1.52.1**, null `NODE_OPTIONS`, clock domain
and actual CLI procfs executable are recorded. The current canonical module
was used in place: SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Build provenance passes at admission/postflight. All **24 original media**
and **27 actual CLI-mounted standard inputs** match the predecessor and pass
postflight identity checks. The additional explicit predecessor comparison was
made after startup; admission had already pinned and verified current inputs.
Absent optional `stdole32.tlb` is unselected by the actual CLI rule. Existing
shell32/ole32 fallback warnings are retained without a new failure attribution.

Relevant Git identity/binary diff, the untracked runtime-file patch and compiler
facts provide recovery information. The bounded source pins and module are
unchanged at postflight. This is not a complete runtime-read journal, exclusive
source lease or edit/read/revert detector. No module/media copies were made.

The one native-supervised scope held free **weight-1 slot 1** throughout,
without a slot queue or yield. It used 800×600, batch size 200000, one
cooperative thread slice and frozen batch clock at 100 guest ms/batch.
Max step was 2000; ACK/action/quit bounds were 180/1900/90 seconds,
CLI 2000, native game/cleanup 2100/2130, outer/cleanup 2160/2190.
Requests were capped at 250, console output at 8 MB, with three named captures.
Native sampled free disk stayed above **6 GB**; the task workspace is below
**100 MB**. Incidental CLI throughput summaries were filtered, with no timing
flags or analysis.

All **19 requests have matching ACKs** and scheduled controls balance.
Quit ACK, stdin finish, both EOFs, CLI exit/close 0, and native game/outer exit
0 with `leaked:false` are recorded. All **49 recorded build/game/outer PIDs**
are absent; slot-release receipt and free-slot probe pass. The board watcher is
stopped before sealing; no closed endpoint was contacted. No shared source,
guest write, forced call, patched save, optimization, browser, WARP/replay,
new performance recipe, download, Boat box, worker or deployment was used.
Box ID/state/expiry/create/delete/stop receipt are all null.

The ready note is explicitly committed and immediately strict-SSH pulled/pushed.
Small `result.json` is sealed last after artifact readbacks. The runtime result
resolves the predecessor's ordered-cap blocker for this walk while leaving
early-wait service behavior and the owner's quiet-browser comparison open.
