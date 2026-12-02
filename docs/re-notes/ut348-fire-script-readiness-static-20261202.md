# UT348: script Fire selection and readiness boundary

Evidence: `scratch/runs/20261202-ut348-fire-script-readiness-static/`.
Task `T-c2cdfca7-6fdf-4927-aa08-823742849143`. **Cause and release remain
UNKNOWN.** The first unresolved downstream boundary is whether the bare alias
component reaches the player's ScriptConsoleExec and resolves to the current
state's Fire. Static lookup gives the current state priority; compiled
PlayerWaiting.Fire assigns true to bReadyToPlay. Neither happened observably
in the retained live evidence. No API fix or promotion follows.

This is bounded inspection of original game code for Windows 98 emulator
compatibility. No emulator/game/browser/native guest, build, replay, profile,
timing, snapshot/WARP, network acquisition, box, worker, guest write, forced
call, console/cheat, or input/focus/binding variant was used. Git pull/push is
only publication of this note. Foreign running files and WIP are preserved.

Read with [live command entries](ut348-synchronous-command-observation-20261202.md),
[earlier static mapping](ut348-fire-command-static-20261202.md),
[accepted input](ut348-ready-input-20261202.md), and
[UT route](unreal-family-demos.md). The retained four main-instance entries are
Fire, Button bFire | Fire with DWORD 1, then the same pair with DWORD 2;
all text/action reads succeeded. The cap suppressed 26 later callbacks.
**DWORD 2 is not identified as release.** The predecessor personally viewed
Press Fire to start persist. That image does not identify a live player,
class, state, property descriptor or readiness value. No image was newly
reviewed or runtime retried here.

## Identity and selected records

`input-pins.json` pins 39 read inputs; `original-code-spans.json` retains exact
bytes, SHA-256, preferred VA, RVA and PE-mapped file offset for 28 bounded
instruction listings. Originals match the earlier original-media identities:

| Original System file | Bytes | SHA-256 |
|---|---:|---|
| Engine.dll | 1,605,632 | `cd4b71ae361da2232dadcfa3b4967d2ada8fe8a1e40f6da0f7962f4e8745cf80` |
| Core.dll | 774,144 | `d4b508d2e1669b752f9deb093b02756f87967455b9a3a32fba876a388a2c6ebf` |
| Engine.u | 1,118,823 | `cb5847bf0ebc3338a33be3f036a50af6e447688adb047ec2a85196c3ae8a393d` |
| BotPack.u | 24,151,194 | `a569c379921dc48925335b69488d07e70d50f88510c523f5d539464427f72e0b` |

Every code address below is an **original guest PE VA**. Engine's preferred
base is `10300000`, Core's `10100000`; subtract to get RVA. The retained spans
verify raw offsets through PE sections. Package offsets below are decimal file
offsets, and signed package references are indices, never pointers. None is a
WASM address or a current loaded address. Historical relocation is pinned only
as retained evidence; it is not substituted for fresh loader identity.

`selected-metadata.json` reads package directories and emits selected records,
small object headers and named Function/State payloads, not whole-package
extraction or PE-object serialization. Its 13-entry PlayerWaiting child chain
reaches Fire. Additional artifacts pin its parameter, Timer's local bool,
TournamentPlayer's state/Fire census and exact selected compiled predicates.

## Callable selection before the assignment

The existing viewport/UPlayer route is reused rather than remapping delivery
or aliases. UPlayer::Exec (`103c5870`, RVA/file offset `c5870`) uses its FExec
subobject's `+4` actor reference. It tries the engine consumer, two related
objects' ScriptConsoleExec calls, then that actor's virtual `+48` call at
`103c5953`. Any earlier handled result short-circuits the route. An actor-owned
chain is tried later if this call is unhandled. The actor call is not a direct
call to a statically named Fire or proof that this actor is TournamentPlayer.

Core ScriptConsoleExec (`1014f500`) requires its original script-enabled global,
a parsed token and a non-None FName. At `1014f58e` it calls the exported
**UObject::FindObjectField**, thunk `10103184`, body `1014f7f0`, with the
second argument zero. This is the state-aware lookup; it does not first pick
PlayerPawn.Fire and then ask ProcessEvent to replace it:

1. Read the object's state-frame reference (`object+0c`); if present, read its
   state node (`frame+18`). With a state node and global-lookup argument zero,
   search the state hash bucket `state+84+4*(FNameIndex & ff)`.
2. Compare full names at `field+20`, following collision links `field+30`.
   Low-byte equality alone is insufficient. The first full match returns.
3. With no state match, no state frame/node, or nonzero global argument, search
   the class hash using `object+24` and the same bucket/name/collision rules.

These are generic original layout accesses decoded from machine code, not
proven live actor/class/state addresses. UState::Link (`10126c90`) copies the
superstate's 256 buckets or zeros them, then prepends locally owned child fields
(`child+18` outer identity test, linked children via `+2c`). Thus an active state's
local Fire shadows inherited entries and class Fire. The lookup does not
establish that PlayerWaiting is active now.

After lookup, ScriptConsoleExec validates that the returned field is a
Function and that `FunctionFlags & 200` is nonzero (`1014f599–1014f5af`).
It zeroes parameter storage and imports parameters; an absent optional argument
can reach the virtual ProcessEvent call at `1014f706`. Export 3360 is
PlayerWaiting.Fire.F, a FloatProperty with serialized property flags `90`
(parameter plus optional), so the bare command need not supply F.

There are still execution gates after a correct lookup. The original
AActor::ProcessEvent thunk `10302e2d` reaches `103611f0`: it reads
`[actor+5c]`, tests byte `[that object+3dc] & 02`, and calls the imported
Core UObject::ProcessEvent only when set. `actor-event-import.json` proves the
IAT identity. The flag's live value and semantic property identity are
**UNKNOWN**; no guessed property name is assigned. Core ProcessEvent also checks
its script-enabled global, a virtual object predicate, and the function's native
index before executing. A correctly selected function or a handled console
return alone therefore does not prove that its assignment ran.

## The shipped waiting Fire writes readiness, not a weapon action

Engine.u v68 selected metadata:

| Export | Object | Export record | Payload offset / bytes |
|---:|---|---:|---:|
| 497 | PlayerPawn.Fire | 1042465–1042481 | 94800 / 188 |
| 3552 | PlayerPawn.PlayerWaiting | 1091773–1091789 | 260337 / 44 |
| 4375 | PlayerPawn.PlayerWaiting.Fire | 1105090–1105106 | 308425 / 36 |
| 1515 | PlayerPawn.bReadyToPlay (BoolProperty) | 1058799–1058815 | 117313 / 15 |

Record endpoints are exclusive. Export 4375 has outer 3552 and super 497;
its serialized UField super reference independently agrees. The state child
chain includes 4375, and its package friendly-name index 36 is Fire (not a measured loaded FName index). Its UStruct header
ends at **308446** and declares **10 expanded script bytes**. The eight on-disk
script bytes there are:

```text
14 2d 01 6b 17 27 04 0b
LetBool BoolVariable InstanceVariable [compact export 1515] True Return Nothing
```

The object reference `6b 17` expands from two package bytes to a four-byte
loaded property pointer, explaining 8 serialized versus 10 expanded bytes.
The v68 trailer contains native index 0, precedence 0, and FunctionFlags
**00000202**, including the `200` exec bit. No conditional branch, weapon check
or explicit role check occurs in this tiny body. Core's selected serializers
and token registration cases support these boundaries; serialized script sizes
must not be treated as raw byte counts.

Core execInstanceVariable (`1012e270`) obtains the destination using the loaded
property descriptor's Offset (`+48`) plus the actual object. execBoolVariable
(`1012e910`) supplies the bool descriptor; execTrue (`10130310`) produces 1.
execLetBool (`1012f540`) preserves other bits and, on true, stores
`oldDWORD | descriptor.BitMask` (`+5c`) at `1012f5f2`. Its false path clears
only that mask. A missing destination has a separate no-store path.
**The live bReadyToPlay property offset, mask, destination and value all remain
UNKNOWN.** Its serialized 15 bytes are not a live packed-layout measurement.

BotPack TournamentPlayer class export 3 extends imported Engine.PlayerPawn.
Its export-directory census has no locally declared PlayerWaiting or general
Fire; it does have GameEnded.Fire (6248), demonstrating why state identity
matters. This class metadata does not identify the live pawn or exclude other
classes. PlayerWaiting.BeginState's spectator-related replication flags also
do not make the actor a member of class Spectator: Timer uses IsA('Spectator').

## Exact downstream eligibility, conditional on the original Timer running

BotPack export **862**, DeathMatchPlus.Timer, has record offset **24029137**
(see selected metadata for exact record bounds), payload **313851 / 1228**,
script start **313871**, expanded script size **1686**. Export 4419 StartMatch
remains the earlier mapped payload 6756765 / 448. The shipped Timer source
excerpt is rechecked against exact original bytes; these selected compiled
predicates independently resolve package references and native operators:

| File offset / bytes | Compiled predicate |
|---|---|
| 313878 / 4 | bNetReady |
| 314071 / 15 | bRequireReady AND CountDown > 0 |
| 314181 / 38 | (NumPlayers == MaxPlayers OR NetMode == 0) AND RemainingBots <= 0 |
| 314248 / 49 | P.IsA(PlayerPawn) AND NOT P.IsA(Spectator) AND NOT PlayerPawn(P).bReadyToPlay |

NetMode literal 0 corresponds to the source's NM_Standalone. The exact
player-count check is equality, not >= or a generic “enough players” threshold.
Signed references resolve NumPlayers to Engine.GameInfo import -189,
MaxPlayers to -407, and bReadyToPlay to Engine.PlayerPawn import -552.
Native registration pins identify AND 130, OR 132, NOT 129, > 151, <= 152,
and == 154. The IsA call is native 303. Skip operands and context metadata are
retained in the decoded trees; they are not new property offsets.

The full relevant control flow, using the earlier shipped-source excerpts:

- Super.Timer runs first. While bNetReady remains true, the NetWait/player/bot
  branch refreshes progress and returns before ordinary readiness checks. If
  that branch clears bNetReady, it fills needed players, clears bRequireReady
  and calls StartMatch by that separate route.
- Otherwise the ordinary ready branch requires bRequireReady and positive
  CountDown. It first tries AddBot while RemainingBots > 0 and decrements that
  count only for successful additions. Failure can leave RemainingBots positive.
- After player/mode/bot eligibility, local bReady starts true (compiled offset
  314219) and becomes false for **any** linked PawnList entry satisfying the
  unready-player predicate (314297). Bots and Spectator class instances do not
  veto this particular quantifier. This is not a single-player-only test.
- If bReady remains true, StartCount becomes 30 and CountDown decrements
  (314331). Only the resulting CountDown <= 0 calls StartMatch (314339).
  Positive CountDown instead produces countdown progress. A Timer call with
  an initially nonpositive CountDown does not enter this ready branch.
- Failed eligibility displays startup messages; an eligible but unready list
  uses StartCount-dependent waiting messages. Neither visible prompt uniquely
  establishes which branch executed. StartMatch's restart/state changes remain
  unobserved, as do Timer occurrence, all operands and PawnList membership.

## One minimal next read-only observation, not executed here

In a separately authorized finite scope, take **one correlated bare-Fire to
first-following-readiness-Timer observation**, with three necessary facts:
(1) the actor's ScriptConsoleExec lookup result and its function/outer-state
identity, (2) whether that same actor's resolved bReadyToPlay receives the
LetBool true store, and (3) the first Timer's actual blocking predicate or
countdown decrement. This is one command transaction, not another binding or
input-delivery experiment. Revalidate loaded original media, relocation and
actual object/descriptor identities first; derive Offset/BitMask from the
loaded reflected property, never this package's serialized bytes or historical
pointers. Existing read-only EIP/register traces, value probes and bounded
control memory reads provide the relevant observations; no guest call or write
is requested. Histogram keys must include actor/function/frame identity;
histogram order is not callback order, and probe entry coverage needs validation.

A proven different lookup result establishes “waiting Fire not selected.” A
proven target store plus a false Timer gate establishes “readiness written,
countdown gated,” naming that gate; a decrement with CountDown still positive
is countdown progress instead. A selected function without its store is a
separate execution boundary. Zero hits, an unreadable descriptor, no Timer in
the finite window, an already-true bit without a witnessed store, or uncorrelated
actors leave the distinction **UNKNOWN**. No single prompt or lone bool read
can honestly distinguish these cases. Stop at this boundary, without gameplay
promotion or a speculative emulator fix.

The task-local 107 authored positive/negative controls pass for decoded
predicates, state/class precedence, name collisions, optional/native metadata
and preserving neighboring bool bits. They are static models, not guest
execution tests. Initial scratch assertions caught a manually guessed compact
reference, a repeated bNetReady occurrence and a misread flag value; those were
corrected against original bytes before final checks, with no runtime retry. An unused
listing started mid-instruction at 10128200; it was excluded and removed before
sealing. No conclusion relies on it.
Evidence includes exact Git identity, relevant binary diff, owned-note patch,
readback verification and strict main publication. This docs-only change needs
no code build. Evidence is below 10 MB and free disk above 6 GB. No box was
created: ID/state/expiry/create/delete/stop receipt are all null. result.json is
written last, board ownership is released, and this single task stops.
