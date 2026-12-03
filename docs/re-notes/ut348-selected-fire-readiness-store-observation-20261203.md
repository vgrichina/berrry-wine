# UT348: selected Fire readiness store remains UNKNOWN

Evidence: `scratch/runs/20261203-ut348-selected-fire-readiness-store-observation/`.
**No original route was launched.** Canonical standard-data admission refuses
the still-missing `test/binaries/tlbs/stdole32.tlb`. Separately, the maintained
value observer supplies synchronous expression histograms, but no bounded,
ordered expression-record output for pairing this actor's pre-store and
post-return observations. No observer was implemented or altered. The
selected `PlayerWaiting.Fire` execution and its actual readiness store remain
**UNKNOWN**; Timer, countdown and gameplay remain **UNKNOWN**.

This is read-only inspection of original game instructions solely to make
the old Windows game run in Wine Assembly. Read with the
[original route](unreal-family-demos.md),
[static readiness analysis](ut348-fire-script-readiness-static-20261202.md),
[prior selection observation](ut348-state-fire-selection-observation-20261203.md)
and [standard-data recovery outcome](stdole32-standard-data-fixture-recovery-20261203.md).
Prior commit `7ca405040` proves selection only. No new ready-screen image,
player pointer, descriptor, execution hit or readiness value is claimed here.
There is no speculative fix or promotion.

## Fresh original instructions and a valid observation boundary

`original-code-spans.json` records seven fresh PE-mapped spans with original
VA, RVA, file offset, bytes and SHA-256; the five `fresh-*.txt` files contain
bounded instruction listings from the current installed originals. Core's
preferred base is `10100000`, Engine's is `10300000`. These are **original PE
addresses**, never historical loaded addresses or emulator memory bases.
Core SHA-256 is
`d4b508d2e1669b752f9deb093b02756f87967455b9a3a32fba876a388a2c6ebf`;
Engine SHA-256 is
`cd4b71ae361da2232dadcfa3b4967d2ada8fe8a1e40f6da0f7962f4e8745cf80`.
Fresh whole-file identity matches the earlier notes. Engine.u and BotPack.u
are also hashed before/after, without copying media.

The Engine.u v68 eight-byte serialized script at file offset 308446 is freshly
read as `14 2d 01 6b 17 27 04 0b`. Its compact reference is export 1515;
the prior directory analysis identifies this as PlayerPawn.bReadyToPlay.
This code identity is **not** loaded property layout or live execution.

| Original site | Freshly decoded meaning |
|---|---|
| Core `1014f593` | FindObjectField call-return, before ESI changes from actor to returned function |
| Engine `103611f0` | AActor::ProcessEvent gate; only the enabled path calls Core ProcessEvent |
| Core `1013e510` | ProcessInternal entry; receives the script frame at `[esp+4]` |
| Core `1013e5fc` / `1013e603` | Script-token dispatch / its guaranteed call-return landing |
| Core `1012f540` | execLetBool entry |
| Core `1012f5a3` | Return from RHS evaluation, before destination/class/true tests; ESI=frame, EBX=property, EDI=destination, `[esp+14]`=RHS (hex offset) |
| Core `1012f5eb`–`1012f5f2` | True path: load `[EBX+5c]` mask, load `[EDI]`, OR, then `mov [edi],eax` |
| Core `1012f5fb`–`1012f604` | False path: clear only the mask and store |
| Core `1012f606` | Common no-destination/false-path epilogue; not a true-store witness |

`1012f5f2` is an instruction inside the true-path block, **not an established
block entry**. Count/value/range probes must not simply arm that instruction
and interpret zero hits. The second-expression return `1012f5a3` and the
outer token return `1013e603` are original call-return boundaries. A future
observation would need positive decoder-entry coverage, fresh loaded-byte and
relocation verification, and an ordered pairing through the validated true
path. No such coverage or loaded-byte verification occurred in this task.

## Loaded descriptor and same-actor calculation

Fresh execInstanceVariable (`1012e270`) reads the **loaded script's property
pointer**, loads its Offset at `property+48`, adds the actual receiver ECX,
and publishes the resulting destination. execBoolVariable (`1012e910`)
preserves the bool descriptor; execTrue (`10130310`) writes result 1.
LetBool saves the resulting descriptor/destination across RHS evaluation.
The script-frame fields freshly decoded in ProcessInternal/LetBool are
`frame+4` node, `frame+8` object, and `frame+0c` instruction cursor.

The required live identity is the newly selected Function and its outer
PlayerWaiting state, matched to this frame's node and this frame's object,
then to the loaded property named bReadyToPlay, its BoolProperty class and
PlayerPawn ownership/inheritance. Loaded names must come from the current
Core FName table. The calculation is
`destination = sameActor + loadedProperty.Offset` with valid guest range,
and must equal the observed EDI destination. Offset and BitMask must be
read at `descriptor+48` and `descriptor+5c`; the full destination DWORD
before/after must satisfy `after == before | BitMask` and
`(after & ~BitMask) == (before & ~BitMask)`.

All those **loaded identities, Offset, BitMask, actor, destination and DWORDs
are null/UNKNOWN here**. Serialized package bytes, prior heap addresses and
the prompt do not fill any of them. A true bit alone cannot show execution,
including when an actual true-store writes an already-true bit unchanged.

## Exact observer limitation

`lib/value-probe.js` synchronously evaluates register/indirect-memory
expressions in the executing main instance at a count-slot callback. It
increments `hits` and a histogram Map; `report()` sorts by frequency and
has no sequence records. A synthetic native-JavaScript control shows two
different orders produce the identical maintained report. Expressions can
represent the actor/frame/node/descriptor/Offset/BitMask/destination/old DWORD
tuple; expression grammar is not the missing capability.

The narrow missing convenience primitive is **bounded ordered per-hit value
records from those existing main-instance callbacks**, preserving site,
sequence, frame/node/actor and evaluated tuple, with explicit suppression and
read failures. It would allow the pre-store destination and identity to be
retained for the matching outer token return and its after-DWORD read.
No new guest write, guest call, instruction patch, WAT store hook, general
instrumenter or Timer observer is required by that description. It was not
implemented or monkey-patched into the maintained observer in this task.

`lib/eip-entry-observer.js` retains four synchronous command-entry copies
(ECX/ESP/UTF-16 argument and optional ECX-relative action DWORD), then counts
suppression. It has no configurable script-frame/property/store tuple.
`tools/ut-passive-observer.cjs` has ordered UI/input records, but its fixed
script-function whitelist excludes Fire and it does not observe LetBool.
Detailed synchronous EIP range tracing exists with registers and **fixed**
memory dumps; it has no value-expression sequence sink. Trace-at dynamic
memory reads and watch output run after `run()` returns. The WAT watch checks
for changes at block boundaries, so an unchanged true-store cannot trigger
it. These limitations do not mean every conceivable fixed-dump investigation
is impossible; no complete qualifying substitute was established here, and
the independent missing standard input already prevents this route.

Unordered histograms cannot pair a particular selected invocation with its
store. Zero hits cannot prove absence. No first-following same-actor Timer
ordering is available, so no Timer/countdown conclusion is made.

## Admission, checks and closure

The recovery owner PID2809690 explicitly releases at 01:05:51 UTC after
reporting the exact 7168-byte stdole32 fixture unavailable. Only after that
outcome, this task runs canonical `enumerateStandardInputs` and
`hashStandardInputs` at code page 0. `standard-refusal.json` preserves ENOENT
at the exact missing stdole32 path. The required SHA-256 is
`308e70310b4707f63095db73e67ba080cb67657abdcba7efe66f0f7f5ce017ed`.
The helper does not certify complete app/source/native dependencies or actual
runtime reads; none of those is falsely admitted. H3 NEXT priority is
preserved. There is no source lease, build, compiler/module admission, slot
acquisition, original launch or endpoint contact, and no retry of H3 or UT.

Existing entry-observer checks pass all eight groups without WASM execution;
control-session fake-clock checks pass all 18 elapsed-precedence cases and
existing deadline cases; UT cold-observer checks pass. Each command has a
20-second deadline. Task-local native-JavaScript controls validate supported
tuple expressions, histogram order loss and neighboring-bit preservation
as a model, not guest evidence. No tracked tests were added. The note-only,
prelaunch result requires no full build; shared source remains untouched.

`inputs-before.json` / `inputs-after.json` match for every inventoried source
and four original media files. Exploratory listings were read before those
pins; all retained listings are freshly regenerated between the pins. Git
identity, relevant binary source diff and own new-note patch are retained.
The board watcher is finite and joined before sealing. No owned runtime PIDs
or lock holders exist. No ready/final PNG or quit/EOF/native noLeaks claim is
made for an unlaunched route.

The unused authorized ceiling remains one cooperative 512 MiB original
`ut348_demo DM-MorpheusDEMO -window`, one normal weighted slot, CLI <=720
batches/180 seconds, native <=210 seconds plus 30 seconds cleanup. Actual
counts are zero. No binding/console variant, browser, snapshot, old module,
replay, timing/benchmark, download, worker, guest write/call/patch,
rejected-action retry or deployment occurred. Box ID/state/expiry/create/
delete/stop receipt are all null. Evidence is verified below 60 MB and free
disk above 6 GB. Only this note is committed and published through prescribed
strict SSH pull/push; artifact sizes, SHA-256 and physical containment are
verified, result.json is written last, ownership is released, and work stops.
