# Captain Claw: completed play updates and limiter qualification (2026-12-25)

**Qualified normal observation boundary:** the existing observer's `46976b`
marker follows the selected actor/pair update, drawing/submission and optional
post-draw helper. It enters the sole normal CPlay epilogue, **before RET**.
`4696f1` is the earlier common continuation after the selected update helper
returns, before drawing. Pair a particular `CPlay::+14` invocation at `4696d0`
with these continuations and its actual caller continuation `427fe0`, where
`EAX=1`, when claiming a normally returned callback. An application GAME
entry/return alone establishes neither selected play work nor actor frequency.

**Limiter narrowed:** the constructed manager and its successful base
initialization explicitly disable `M+1c`. The actual wait requires signed
`M+1c>0`, nonzero previous timestamp `52a898`, and unsigned elapsed less than
`M+28`. The 33-ms countdown is not this limiter. No positive enable/configuration
writer is established here. Offline revalidation of the retained designated
busy interval finds both endpoints and all 120 interior owning-Worker rows at
`enabled=0,duration=0,timestamp=0`; this closes configuration for those sampled
historical points, without guessing a cap or demanding all possible writers.
The existing optimized tail counter can be reused. A normal-speed,
identity-paired, delta-weighted stream is **not** supplied by that marker.

This is Windows 98 emulator compatibility/performance engineering on original
guest code, not security research or real-user capture. No game, emulator,
Chrome, native fixture, Wasm instance, WARP, benchmark or full capture ran.
No guest bytes, clocks, quality, maintained observer or shared runtime changed.
The [previous semantic analysis](claw-callback-update-semantics-20261224.md),
[disk-stopped profile](claw-slow-interval-profile-20261223.md),
[successful flag/onward/Quit/finish](claw-flag-onward-completion-20261224.md)
and all earlier failed/closed cost scopes retain their original verdicts.
No new game rate or full-speed/release qualification follows.

## Original-byte evidence

Run: `scratch/runs/P1-claw-update-light-20261225/`. The installed original
`test/binaries/candidates/captain-claw-demo/installed/clawdemo.exe` is
1,227,776 bytes, SHA-256
`16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`.
Addresses in this note are that PE's guest VAs, not emulator memory-region bases.
The run's `inspect.cjs` uses the existing PE reader/disassembler for 24 selected
windows. `verify.cjs` passes **79 offline controls**, including **40 exact original
byte anchors**, all 81 split deltas, boundary cases, production ValueProbe
parsing/evaluation, record limits and negative completion/identity controls.

The controls execute JavaScript scalar models and the actual parser/evaluator,
not guest instructions. Their constructed receipts are not original runtime
observations. Raw selected listings and all source pins are retained; game media
and source trees were not copied. Five relevant physical WAT function spans
(`dbg_recompute`, `set_count`, `clear_counts`, `logical_frame_set`,
`th_logical_frame`) match published HEAD despite foreign WIP elsewhere in two
of those files. That comparison is source equivalence, not a new module/build
or runtime qualification. No RTTI census was repeated.

Reproduce the offline checks from this checkout:

```sh
node scratch/runs/P1-claw-update-light-20261225/inspect.cjs
node scratch/runs/P1-claw-update-light-20261225/verify.cjs
node scratch/runs/P1-claw-update-light-20261225/audit-retained.cjs
```

## Current observation facility checked against retained actual data

The [historical default-tier busy caller](claw-default-tier-busy-20261224.md)
already moved the optimized logical marker from GAME to **`46976b`**. Its
`observer.cjs::workerState` reads scalar identities, gates, limiter fields,
actor clocks, object-manager slots and surface COM dispatch through the
owner-bound pure `memUtils.g2w/g2wSpan` reader in the actual CPU Worker.
This is the supported read-only boundary-sampling facility, not ValueProbe.
The later successful flag/onward run reuses that observer byte for byte.
All six retained input pins match their original artifact-manifest sizes and
SHA-256 hashes.

`audit-retained.cjs` streams the old 902 raw rows, selects the original declared
interval by its retained owning-Worker endpoint times, and revalidates both
endpoints plus all 120 interior CPU rows with the **actual existing validator**.
It additionally checks disabled limiter `{enabled:0,duration:0,timestamp:0}`,
object targets `+24=4bceb0,+40=4bd290`, paced0, displayVsync1, and stable
A/M/S/O plus endpoint/TID1/slot0 across these rows. Nine counterfactual
controls reject altered marker, Racing identity, enabled/period/timestamp,
object targets, pacing or debug configuration. The existing validator does
not itself assert the limiter configuration: the extra checks are necessary
when declaring that configuration for the next measurement.

The retained rows also have the existing bound surface COM marker/API1012
Flip check. No exhaustive surface-creation proof is needed to preserve that
observed used-path binding. This still does not turn the caller's independent
explicit presentation/submission totals into physical display completion.

The successful later flag run's 803 raw passive rows are separately streamed:
797 contain a logical configuration, all with address `46976b`, verifier0.
Those page samples do not carry the full per-callback Worker ledger. None of
these offline checks computes a rate, promotes historical numbers to current
busy acceptance, proves unsampled state/limiter history, or changes the earlier
diagnostic-retention/finish verdicts. Sparse actor-delta values can occur inside
synthetic substeps; they are not completed-pass weights or branch frequencies.

## Exact completion and identity pairing

Use the already established constructed chain: application A (`4fbb84`), manager
M (`4fbe8c`), state S (`4fc2d4`, CPlay), services V=`[S+c]`, object manager
O=`[V+8]` (`5032b0`). Require `[A+8]=M`, `[M+2c]=S`, `[S+4]=M` and stable
identities through the selected invocation. Racing shares `4696d0`; its
`4fc264` vptr is not CPlay. A menu, loading transition or changed identity
cannot be silently included. Retained historical identities are checked only at the sampled rows above;
this task observes no new live invocation.

| Work | Entry/call and normal continuation | What completion establishes |
| --- | --- | --- |
| Application callback | `4acbc0` entered with A; stack return `4ac8f0` | A's callback returned; gates can have skipped all state work. |
| Play callback | `4696d0`, ECX=S, stack return `427fe0` | At `427fe0`, before `mov eax,[esi+6c]`, EAX is the play return value; require 1 and ESI=M. |
| Actor-list update | O's `4bceb0`, stack return `4697a7` or `4698d4` | The selected `+24` traversal and deferred operations returned normally. No Boolean success result is specified. |
| Actor-pair pass | O's `4bd290`, stack return `4697b2` or `4698df` | The selected `+40` traversal returned, including any selected interactions; an empty list also returns. |
| Complete selected update phase | `4696f1`, ESI=S | Single helper `469780` or split helper `469810` returned, after all its selected passes and post-pass work. Drawing has not started. |
| Existing normal counter | `46976b`, ESI=S | Update, drawing/submission and optional `4c5f20` have returned; epilogue POP/MOV/POP/RET have not executed yet. |

For application entry ESP=a, play entry ESP must be a−8, update-join ESP
play-entry−8, play-return ESP play-entry+4, and application-return ESP a+4
on this tail-dispatched path. At `4696f1`, `[ESP+8]=427fe0`. Pair each O
invocation's saved return word with the corresponding *subsequent* continuation
and correct stack adjustment (`+24` has one callee-cleaned argument; `+40`
has none). Require +24 before +40 in each pass, same O, and the expected
number of passes inside this S invocation. Equal global hit totals do not pair
calls; nested/interleaved owners, lost records, unreadable fields or unmatched
returns must remain unqualified. A partial leading/trailing invocation is an
explicit interval edge, not a completed callback.

Both helpers restore callee-saved registers on their normal returns. In the split
path `4698fa → 42a3b0` restores the saved manager time/delta/accumulated tuple
and actor clocks before the helper finally returns at `46994e`. Verify this
restoration against the entry tuple; do not sum synthetic and restored clocks
as separate progress. The single path returns through `4697f3` or `469803`.

Successful callback return does not certify successful presentation: after
`4696f1`, drawing leads to `469754 → 4ad400`; `469759` immediately continues
without checking that call's EAX. `4ad400` has surface-call error/restore paths,
whereas CPlay's tail still loads EAX=1 at `46976c`. The draw call and callback
return therefore cannot stand in for independently completed publications.
Exact surface-interface creation remains outside this path qualification.

## State gates and limiter configuration on this path

* Application `4acbc0` checks nonzero `A+240` and `A+244` before tail-dispatching
  M. `4ac400`, reached from `42cfbd`, stores its first argument in `A+240`.
  Successful new-state initialization and entry at `4287a8`/`4287c6` set
  `A+244=1` at `4287cc`; no selected state clears it at `428789`.
  This does not resolve every activation message or failed initialization edge.
* Manager `427fa0` samples the clock, then dispatches S only when `M+b0=0`
  (`427fd2 → 427fd8`). `M+b0` is a transition gate, not a proved universal
  pause flag. CInGameMenuState is a different state/vptr and not an active
  CPlay update, regardless of continued application callbacks.
* Base constructor `4abd80` writes zero to `M+1c` at `4abda2`. Derived
  initialization `424bf1 → 4abdc0`, on its successful path, again writes
  zero at `4abde9`. Neither operation establishes an active limiter or an
  initialized period at `M+28`. A raw disabled-period value is not a cap.
* `4abe78..4abea5` contains the complete selected limiter decision. If signed
  `M+1c<=0`, no limiter timestamp update or wait happens there. If positive,
  a zero previous timestamp skips the comparison/wait but initializes the
  timestamp. Otherwise unsigned `now−previous < M+28` calls
  `4abe9e → 4abf30(remaining)`, returning at `4abea3`. The helper polls until
  `now>deadline`, not `>=`; it is not an exact reciprocal-FPS promise. The
  enabled path then samples time again into `52a898`.
* `4abf10` resets manager time/delta and limiter timestamp. State-entry/reset
  helper `42a160 → 4abf10` additionally resets actor time/delta when services
  exist. `428793` invokes that reset before new-state initialization. Do not
  treat an entry/resume reset as elapsed gameplay or limiter disabling: the
  reset zeros the timestamp, not `M+1c`.
* `424c35` sets **`52a8a0=33`**, a separate countdown reload used earlier in
  `4abe30`. There is no countdown branch suppressing S dispatch. Manager delta
  is sampled **before** the optional wait; normal single-pass actor delta is
  sampled later, after it. Disabled M limiting also does not exclude other
  pacing, including drawing or the host; no numeric game cap is established.

The remaining enable-origin question is deliberately bounded: the actual
retained selected configuration is disabled at every checked point; no new
enable-origin chase is needed for repeating that declared configuration. Observe
`M+1c`, `M+28`, prior `52a898` at `4abe30`, their values at dispatch, and
the wait entry/return if selected. A positive configuration writer outside
these selected initialization/update edges remains unknown. Finding every
possible writer or all menu paths is not a prerequisite to measuring this
identified, stable normal-play path; guessing enablement is not permitted.

## What measures ordinary progress

There is no single simulation-FPS denominator in these bytes. For a common
interval of T real seconds, retain four separate quantities:

| Metric | Definition and limit |
| --- | --- |
| Application callbacks/s | Existing GAME entry count/T; may include menus, skipped work and an in-flight call. |
| Completed play updates/s | Matched `4696d0 → 4696f1 → 46976b → 427fe0(EAX=1)` count/T; the existing tail marker alone counts completed **update/draw work reaching the epilogue**, without observing RET. |
| Actor passes/s and offered actor-ms/s | Completed +24/+40 pairs/T and sum of their actual selected actor deltas/T. Offered time is not proof every actor logic used that much time. |
| Presentation events/s | Separately count the actual event supplied by the renderer for the same owner/interval. Existing explicit submission counts are not physical/compositor completion; completion needs its own actual receipt. Neither callback nor rAF substitutes. |

For unsigned manager d=19..99, the completed actor deltas are 18-ms substeps
plus a positive remainder: their sum is exactly d. Thus 19 gives two passes
but only 19 actor-ms; 37 gives three passes but only 37 actor-ms. For d≤18
or d≥100 there is one pass with argument 1 to +24. It samples its **own**
timeGetTime delta; it is not specified to be 18, d, or a clamped 100. In the
split branch +24 receives 0 and uses synthetic `52c62c`. Read actual delta
at the convergent `4bcf5a` (ECX, cross-check `52c62c`) and credit it only when
its actor/pair calls and enclosing update complete.

Elapsed-time coverage at this manager interface is therefore
`sum(actual completed-pass delta) / (1000*T)`, alongside completed update
cadence and the distribution of d, especially the ≥100 branch. Dividing by
18 gives **18-ms equivalent offered-work units**, not simulation frames; 18
is a splitting threshold, not a 55.56-Hz presentation cap. Near-unit elapsed
coverage alone cannot prove full speed: large deltas can enter a single pass,
and per-actor logic may skip, clamp or use time differently. Neither a low
callback rate nor a high pass count alone answers ordinary full-speed progress.

In particular `4bd760`'s logic countdown and logic `+24` skip counter can
suppress `[logic+10](actor)` in a pass. Deferred-removal processing also has
another logic call. If counting logic, identify the particular actor/logic
pointer, actual call target and matching return, and say which call sites
are included. The protocol below does not claim an all-actor logic count or
an actor-motion/simulation-seconds oracle. Ordinary full-speed assessment
needs the qualified update cadence/time coverage **and visible ordinary
busy-play consequences/presentation**, with long-delta handling disclosed.
No new numeric acceptance threshold is derived here.

## Minimal supported observation and next measurement

1. **Short semantic diagnostic, separately authorized.** The run's generated
   `protocol.json` contains exactly 16 main-instance ValueProbe specs (all
   parse and evaluate with the current facility), including A entry/return,
   M before clock/dispatch, S entry/update join/return, O entry/delta/return
   and pair entry/return, the existing epilogue marker and limiter wait entry.
   Use the existing `--value-probe --value-probe-records=256` control workflow, arming only
   after a visibly identified ordinary La Roca play state. No plain count
   slots or verifier may compete for these 16 slots. Bind original hash,
   source/module, invocation and the single actual main execution owner in
   the envelope; ValueProbe rows themselves have no per-thread owner field.
   Keep the observation finite and reject suppressed/unreadable/mismatched
   rows; retain raw ordered rows before reducing. Two complete callbacks
   are sufficient to test identity/pairing on the actual used branch; there
   is no demand to force every d value or deliberately slow the game.
   Split cases not naturally observed stay unobserved, with the original
   byte/scalar checks above supporting their static semantics.
2. **Do not time that diagnostic.** ValueProbe enables `dbg_any`, disabling
   chaining/uop execution, so it can change which delta branch is selected.
   Its branch frequencies, limiter frequency and rates cannot be transferred
   to normal play. The CLI installs this probe on the main instance, not a
   production browser Worker; these specs do not magically supply a browser
   Worker observer. `ValueProbe.disarm()` parks slots but leaves
   `hit_count_n>0`; source inspection shows `clear_counts()` is needed to
   remove that debug cause. A fresh ordinary browser runtime is the clean
   next measurement scope; do not reuse a closed endpoint or label a merely
   disarmed diagnostic normal speed.
3. **Concrete next normal measurement using today's facility:** one fresh,
   separately authorized ordinary browser run, newly earned onward La Roca
   traversal/encounter, and one predeclared continuous 30-second busy interval.
   Reuse the current owning-Worker scalar reader and existing
   `configurePerf({logicalFrame:{label:'PLAY DONE',address:0x46976b}})`
   configuration. Keep presentCap0, verifier0, displayVsync1, normal chain0/uop1,
   debugTier0 and unchanged normal clocks, quality, rendering and original
   audio. Require sampled limiter `{enabled:0,duration:0,timestamp:0}` without
   writing it. A changed value is a different observed configuration to report,
   not a reason to patch the guest or assume an intended cap.
   Record a baseline *after* configuration completes; changing the marker
   does not zero the cumulative count. Use **the actual owning Worker count**,
   endpoint/TID1/slot0 and its start/end timestamps, not the page shadow or
   multi-instance aggregate. The exact existing validator plus the extra
   target/limiter/pacing checks in `audit-retained.cjs` are executable against
   its current rows. Require CPlay, both application gates, manager gate0 and
   bound A/M/S/services/O at endpoints and retained interior samples; state
   transitions and unknown samples must remain explicit exclusions/limitations.
   Keep worker/page request brackets and all boundary work. Retain the full
   predeclared interval, original audio/input/visible busy consequences,
   independently named presentation/submission events, and ordinary
   Quit/nonretaining census/acknowledged finish. Do not select a replacement
   favorable interval or carry the historical result into this new run.
   Label the result **scoped normal play update/draw tail entries/s**. This
   boundary follows completed selected work but does not observe RET, actor
   logic frequency or successful displayed frames. The marker also covers
   CRacing; unknown/intervening identity prevents an unconditional CPlay claim.
   No marker relocation, new per-hit hook or change in pacing is needed.

For a **strict matched-return or elapsed-weighted normal-speed claim**, the
remaining observer blocker is now specific: today's single optimized marker
does not retain owner/identity, pair per-invocation entries/returns, or sum actor
deltas at completed passes. The debug probe supplies semantics at changed cost;
asynchronous memory polling supplies snapshots, not a lossless weighted stream.
Do not silently enable a verifier, add per-hit JS, reconstruct missed events
from polls, or substitute manager accumulated-clock differences. A separately
scoped observer change would need those bounded owner/stack/return/weight
properties and its own overhead qualification on the actual normal path.
It need not trace the whole program. The existing-facility tail measurement
above is executable without claiming that stronger result.

`protocol.cjs` includes a scalar receipt reducer and fail-closed controls for
the stated stronger envelope; it is an offline specification, **not an adapter
that already decodes original rows or an installed runtime observer**.
Run `result.json` records no box: ID/state/expiry/stop receipt are all null.
Only this report and the game-note pointer change; docs-only reference/evidence
checks apply, with no gratuitous full build.
