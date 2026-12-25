# LF2: bounded normal combat completion contract (2026-12-25)

**The next completion boundary is the normal return edge `424083 → 424dfc`,
qualified by the invocation that entered `41d690`.** `424dfc` is the caller's
continuation after the match routine, rather than a clock increment, presentation
entry or instruction before `ret`. The original bytes now connect actor advance,
interaction selection, interaction consumption and the late tail to that return.
The static contract is substantially narrower; **no runtime observer or busy
rate is qualified**. The maintained single-address counter cannot express the
necessary provenance.

Evidence: `scratch/runs/P1-lf2-completion-light-20261225/` (`D`). This is light,
read-only original-code analysis for Windows 98 emulator compatibility and
performance engineering, not security research or real-user capture. No guest,
emulator instance, native fixture, Chrome, WARP, full capture, benchmark or box
was launched. No encoded asset was read or decoded. Original bytes and guest
state were not modified.

Read alongside the [round-clock prerequisite](lf2-round-clock-semantics-20261225.md),
[counter callees](lf2-counter-callees-20261224.md),
[earlier observer controls](lf2-completed-update-observer-20261223.md),
[actual path discovery](lf2-v19-normal-path-discovery-20261223.md), and
[game note](little-fighter-2.md). All earlier failed scopes and their conclusions
remain unchanged. The successful RGB565 gameplay/normal shutdown is separate
from the unqualified speed/perf entry.

## Exact inputs and method

Original `test/binaries/candidates/little-fighter-2-installer/installed/lf2.exe`:
3,829,760 bytes, SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Every address here is an original PE VA, not a Wasm region address.

`D/inspect.cjs` reuses the retained `match-original.txt` from the round-clock
run, verifies all 6,515 instructions against the pinned PE, and records the
listing hash. It does **not** repeat broad linear decoding or formatter math.
New decoding follows reachable local branch edges from named callee entries,
stopping at returns and retaining calls as explicit boundaries. Selected
routines have no unresolved indirect jumps. Indirect **calls** remain named
boundaries. `D/contract.cjs` independently compares all selected local byte
boundaries against bounded `objdump` output for 12 callees.

The local parent CFG includes the separately decoded menu arm. Its only three
ordinary `ret 4` instructions are `4203d9` (paused render), `424083` (body/tail)
and `42415d` (screen/menu arm). This is a local CFG, not an executable-wide
incoming-edge census or proof against arbitrary nonlocal transfers. Calls are
modeled as **may return** to their original continuations, not as necessarily
terminating or incapable of callbacks.

## Actor/interaction work is now connected to its consumers

| Parent callsite / continuation | Concrete original work and return boundaries |
| --- | --- |
| `420996 → 42099b`, receiver from the occupied slot | `4149d0`: 1,547 reachable instructions, 25 direct calls, `ret 8` at `415dfe` or `415e47`. Updates action latches and frame selection, and writes frame-derived velocity fields. Its two arguments are pushed at `420992/420995`. This is actor advance, not a complete global step. |
| `420b74 → 420b79`, receiver from the occupied slot | `415e50`: 776 instructions, seven direct calls, plain returns `415e8c`/`4169b4`. Conditional paths add `+40` into floating position `+58`, `+50` into `+68`, and `+48` into `+60`; `41696c..41698a` converts floating positions into integer `+10/+14/+18`. Nonzero `+b4`, negative `+98`, and selected frame/equipment conditions can legitimately skip integration. A valid update does not require every actor to move. |
| `4210bf → 4210c4`, receiver is the match context | `41b910`: the known 400-slot bookkeeping and directed pair scan, ending with the separate 20-slot `402340` helper and `ret 4` at `41ba68`. It calls `419af0` at `41ba18` and `41ba33` only after a positive preliminary predicate. |
| Those two directed pair callsites | `419af0`: 751 instructions, three direct calls, one `ret 12` at `41a61f`. Enumerates the two actors' interaction/body records through their saved frame index `+7c`, tests individual overlap/depth and state/affiliation conditions, and registers candidate slots/indices/counts. Its calls are only overlap helper `4198f0` and two `4198a0` selections. |
| `421119 → 42111e` and `4213d2 → 4213d7` | `42c370`: 3,425 instructions, 30 direct calls, `ret 4` at **either** `42f46c` or `42f505`. Reads candidate count `+2e4` at `42c3b6`, interaction index `+2d0` at `42c3d2`, and candidate slot `+280` at `42c3ed`. It performs downstream conditional state/position/resource changes. The first 400-slot loop handles definition type zero; the later 400-slot loop handles positive types. Do not require only one of its returns. |
| `4214fb → 421500` | `41ba70`: a 400-slot conditional accumulator/velocity pass, with no calls and return `41bb16`. For eligible actors it computes `+40/+48/+50` from `+28/+30/+38` and the `+20` count, then clears the accumulators. This is after the candidate consumers, before the remaining actor/rendering body. |

The candidate producer writes `+280/+2d0/+2e4` at
`41a303/41a314/41a321`, or appends at `41a5b2/41a5ca/41a5d8`;
`+2e8` participates in nearest-candidate selection. These are selection writes,
not a completed hit or damage event. In contrast, the consumer has a concrete
conditional subtraction from actor `+2fc` at `42c9eb..42c9f3`, using the
selected interaction field at `+44`. No actual health loss or particular
fighter/interaction is inferred from this static subtraction.

This agrees with the older [selected-contact analysis](lf2-selected-attack-contact-contract-20261204.md)
without rerunning its asset-related script. That note already described much of
`419af0`; this task supplies bounded reachable CFG/return evidence and connects
its candidate writes to `42c370` and the normal parent continuation.
The selector `4198a0` is locally call-free, with two returns; the overlap and
20-slot-helper limits remain as documented in the counter-callee note.

The check proves 24 local cutpoints dominate `424083`, including the two actor
loop exits, the load decision, both type-consumer loop exits, `421500`, the late
clock gate, presentation continuation and post-tail continuation. It also proves
that **neither `4210bf` nor `4239a1` dominates that return**: the load-2 skip and
ending paths are real bypasses. This establishes a bounded completed original
invocation contract without demanding a semantic decode of every unrelated
call, actor field, renderer or effect case. It does not certify all transitive
callees' correctness, runtime termination or absence of reentry.

## Completion really follows the late tail

The relevant sequence is:

```text
424062  call 439490          presentation helper
424067  add esp,4            continuation; EAX still helper result
42406a  call 41bfe0          late queued-buffer work
42406f  restore SEH/register/frame state
424083  ret 4
424dfc  jmp 427f70          original caller after 424df7 call 41d690
```

`41bfe0` is now bounded to 152 instructions and one plain return at `41c1b5`.
When `447604==0` it takes the short return path. Otherwise it scans 400 entries
(`0x640` bytes at stride four), then 80 (`0x140` bytes), consumes positive
pending values at `449804`/`44a710`, clears them, computes capped levels, calls
vtable slots `+40` and `+3c`, and invokes `401a00` twice in the local CFG.
That 29-instruction helper uses vtable `+48`, `+34`, `+30` and returns at
`401a3b`. The maintained DirectSoundBuffer table maps these to SetPan,
SetVolume, Stop, SetCurrentPosition and Play. Thus this is concrete queued
sound-buffer-style work, with actual object/vtable identity and API results
still requiring runtime validation. It is not a hidden general actor integrator.
Audio enabled with no pending requests is also a valid path.

`439490` has four returns: mode 3 takes the Blt slot `+14` and `4394bd`;
modes 2/1 take Flip slot `+2c` and `4394cd/4394dd`; other values return the
argument at `4394e2`. A returned helper alone is therefore **not** a successful
presentation. A separate frame-success assertion would need the actual mode,
call/return and HRESULT at `424067`; the later audio work may clobber EAX.
The proposed metric below counts completed normal combat invocations, not
physical display frames, successful audio calls, hits or FPS.

Arming `42406f` would count before SEH restoration and the original return.
Arming `424083` would still count before executing `ret 4`. `424dfc` is the
first identified caller continuation after the return, but paused/menu/ending
invocations also return there. **The address alone remains insufficient.**

## Smallest bounded observation recipe

Use one initialized normal-play epoch with its original roster, graphics, audio,
clocks, pacing and execution tiers. Declare busy work/windows separately from
this control-flow contract; a returned invocation proves no minimum density.
A proposed synchronous owning-instance recognizer retains just these ten sites,
plus exclusion/guard-write events and normal call/return attribution:

| Site | Required evidence in the same invocation |
| --- | --- |
| `41d690` | New owner/thread/epoch/serial token; ECX context `44e328`, context state 2; entry ESP `S`, stack return `424dfc`; loading, pause, single-step, menu/screen and ending fields zero; original timer `0..59938`. Reject any nested match entry. |
| `420327` | Actual pause decision sees zero; exclude F2/single-step and paused-render arms, including the path through `42033f` or `420368`. |
| `4208c1` | Actual fallthrough of `4208bb`, with screen zero; exclude diversion `424086` and every menu/reset/ending transition. |
| `4210a1` | Loading **zero at this decision**, not merely after it. Exclude loading 1 initialization/rejoin and loading 2 clear/skip. |
| `4210c4` | Normal return from `41ba68` for this invocation, not the shared continuation reached by `4210b4`. |
| `421500` | Returned from `41bb16`, after the actor passes and both conditional candidate-consumer loops. Individual actors may legitimately be inactive, frozen, in a nonmoving state or have no interaction candidate. |
| `423987` | Ending remains zero, ESI=1/EDI=0 for the original late comparisons; timer still the entry value. No reset/wrap/epoch change. The following normal clock advance is a cross-check, not the event being counted. |
| `42406f` | Normal return from `41c1b5` after the primary-helper continuation; guard state remains eligible. |
| `424083` | Original normal epilogue reached with ESP `S` and stack return `424dfc`. Exclude paused `4203d9`, menu `42415d`, nonlocal/exceptional and unpaired returns. |
| `424dfc` | Same token, actual return from `424083`, ESP `S+8`, caller EDI restored to context; original timer exactly entry+1. Commit **one** completed event and close the token. |

The guard fields are original dwords: loading `44598c`, pause `448038`,
single-step `44803c`, menu `448028`, screen `445994`, ending age
`448020`, context state `[44e328]`, and timer `448004`. The caller prefix
`424de8..424dfc` compares the dispatch value with 2, pushes the original
argument and transfers its EDI receiver into ECX before the call; its exact
bytes are checked separately in `cfg-contract.json`. The recognizer must
observe the actual receiver and state rather than assume that every incoming
call has this provenance.

Original prologue arithmetic gives working ESP
`W = alignDown(S-4,8) - 0x58c` modulo 2^32. The seven middle sites through
`42406f` use W; `424083` uses S and the caller continuation uses S+8.
This comes from the actual aligned frame, SEH pushes, `sub esp,574` and saved
EBX/ESI/EDI. It must be checked at runtime, not guessed from a page instance.

Any unknown transfer, owner/thread change, nested invocation, record loss,
coverage gap, guard transition, epoch reset, overflow or incomplete invocation
invalidates the **whole declared window**. Do not trim it into apparently fast
pieces. Begin/end cuts must include complete invocation tokens, with actual
owning-Worker execution-time bounds distinguished from page receipt times.
Guard samples at these sites alone cannot prove zero flags *throughout* an
invocation: transient writes/resets in input/callback/other code require
separately qualified write/epoch coverage. Known parent reset/ending writers
are preserved in the inherited listing; arbitrary aliases are not ruled out.
The executable recipe deliberately requires declared guard-write and normal
call/return coverage and does not pretend to attest a missing producer.

`D/recipe-check.cjs` is an executable **specification oracle**, not installed
instrumentation. Its 31 synthetic controls cover normal/two invocations,
load-2 clearing, pause/F2, menu, Summary, reset/wrap, alternate/reentrant returns,
wrong owner/thread/stack/return address, duplicate completion, lost/overflowed
records, missing prefixes/tails and unavailable guard coverage. The example is
named `recipe-schema-example-SYNTHETIC.json`. Passing it proves checker behavior,
not original execution or truthful capture-coverage declarations.

## Current maintained path: concrete remaining blocker

`D/observation-check.cjs` reads **published Git sources**, records their hashes
and physical-WIP differences, and checks the present wiring. `_setLogicalFrame`
reaches the owning guest Worker and thread-manager instances;
`_readLogicalFrameCount` reads unsigned per-instance counts and adds them modulo
2^32. Handler 476 increments on address entry before the original instruction,
with no context/ESP/epoch/path predicate. Decoder/compiler guards preserve the
marker but split/exclude execution paths. Pace zero avoids marker pacing; it
establishes neither zero overhead nor normal-invocation provenance.

An unconditional marker at `424dfc` therefore cannot implement this recipe.
`set_count` is also unsuitable for a normal-tier speed measurement. Range EIP
tracing sets debug chain/tier guards; `log_eip` is an async-safe scalar import
in the Worker RPC path. Reading registers/shared memory later in the page
would not create a synchronous event at the traced instruction. Existing
browser receipt arrays contain only `[pageReceiptTime,eip]`.

Offline inspection of all five actual retained path traces confirms:

* The overflowing first-match trace has five ordered candidate sequences through
  `42406f` in its retained prefix; overflow still invalidates the whole trace.
* The complete F2 trace has one body/tail sequence, explicitly excluded here.
* The complete Summary trace has four `4210c4` and four `42406f` hits but zero
  `4239a1` hits. Returned actor/tail work is not exclusive normal combat.
* Paused render calls `41bfe0` eleven times without reaching `42406f`.
* No trace includes `424dfc`: the old range ends at `42415d`. None carries the
  required synchronous stack, state and immutable invocation provenance.

No existing trace is promoted to a qualified completed normal invocation.
`4239bc` remains rejected, and no display-clock arithmetic was rerun.

The next implementation task is consequently bounded: an owning-instance,
per-invocation filtered completion event using this return edge and gates,
with normal tiers retained. It needs real initialized positive/negative runtime
controls, correct callback/reentry/retirement behavior, complete guard/epoch
coverage, and same-work observer-off/on overhead validation before a measured
guest. If those controls cannot prove full continuous guard coverage, retain
that exact limitation instead of accepting endpoint samples. It does **not**
need a prerequisite decode of every renderer, sound implementation, unrelated
call or LF2 asset. No shared helper was changed in this task.

## Reproduction and closure

Run only the lightweight offline checks, in order:

```sh
node D/inspect.cjs
node D/contract.cjs
node D/observation-check.cjs
node D/recipe-check.cjs
```

Replace `D` with the evidence directory above. These scripts pin the original,
reuse/verify the retained parent path, check local CFG cuts and independent
instruction boundaries, inspect current published observation sources and
reject insufficient historical traces. The old asset-oriented scripts are not
needed. No Wasm module is instantiated.

Two initial listing-parser failures are preserved: compact retained byte tokens
were first mistaken for spaced tokens, then `fadd` was mistakenly consumed as a
hex token. Both occurred offline before the passing byte/CFG checks. Exploratory
CLI output starting `439270` began inside an instruction and was discarded;
no finding uses it. No broad scheduler decode or runtime retry followed it.

Only this report and its dated game-note link are published. Docs-only reference,
byte/CFG/source/specification and whitespace checks apply; no gratuitous FULL
build, new native qualification or performance acceptance is claimed. Evidence
contains Git identities, foreign binary diff/hash comparisons, owned report
patch, publication and closure receipts. The finite board watcher is stopped;
resource samples retain the 6,000,000,000-byte disk and 2,500,000,000-byte available
RAM floors. No emulator leases or temporary desktop/profile were created.
Box ID/state/expiry/stop receipt are all null. `result.json` is written last,
ownership is released, and this single-task worker stops.
