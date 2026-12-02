# UT348: the boundary after accepted Fire input

Static compatibility investigation, 2026-12-02; evidence:
`scratch/runs/20261202-ut348-fire-command-static/`. **Cause remains UNKNOWN.**
The earliest unobserved boundary is the live binding passed from
`UInput::Process` to `UInput::ExecInputCommands(const unsigned short*,
FOutputDevice&)`. In the original UInput::Process implementation, return 1
means a nonempty binding was dispatched; it does not prove the binding was Fire, an alias expanded,
`bFire` changed, a script ran, or a match started. No public Windows contract
defect is demonstrated and no fix is proposed.

This inspects original guest input consumers to establish Windows 98 emulator
compatibility requirements, not real input capture or security research.
Only retained logs, original module disassembly, INI and selected package
metadata/script text were read. No game, browser, emulator, replay, build,
profile, timing, acquisition, remote box, endpoint contact or signal was used.
No input/focus/DI experiment, rejected action, temporary-cleanup retry, forced
call, console command, cheat, or guest/configuration patch was attempted.

## Evidence identity and address discipline

Read together with [accepted input](ut348-ready-input-20261202.md:56),
[current world/blocker](ut348-current-gameplay-20261202.md:1),
[grooming task 1](dashboard-cpu-light-task-grooming-20261202.md:29), and the
[established UT route](unreal-family-demos.md:537). This supplemental note is
the only tracked edit; the established note and TODOS.md remain with their owners.

`source-pins.json` records exact bytes/SHA-256 of every cited input. The five
installed originals used here match the predecessor's original-archive
manifest (`full-original-media.json`, archive SHA-256
`59e65276c67af7859935d79001b93934928b3e1c3a8cc300807cdfa95208f708`):

| System file | Bytes | SHA-256 |
|---|---:|---|
| Engine.dll | 1,605,632 | `cd4b71ae361da2232dadcfa3b4967d2ada8fe8a1e40f6da0f7962f4e8745cf80` |
| Core.dll | 774,144 | `d4b508d2e1669b752f9deb093b02756f87967455b9a3a32fba876a388a2c6ebf` |
| User.ini | 15,914 | `061ea0a4630b05af65cb5777ee6dcda0ea79afeb7f74401c2c97713564466156` |
| Engine.u | 1,118,823 | `cb5847bf0ebc3338a33be3f036a50af6e447688adb047ec2a85196c3ae8a393d` |
| BotPack.u | 24,151,194 | `a569c379921dc48925335b69488d07e70d50f88510c523f5d539464427f72e0b` |

All offsets below refer to these original files. `addresses.json` records
preferred VA, RVA, raw file offset and the corresponding historical runtime VA.
For these selected code entries raw offset equals RVA; that equality was
checked through PE section mapping, not assumed generally.

| Callable | Original VA | RVA / file offset | Retained-run VA, derived |
|---|---|---|---|
| UInput::Process | `10384240` | `84240` | `10d9a240` |
| UInput::ExecInputCommands | `10383a40` | `83a40` | `10d99a40` |
| UInput::Exec (FExec subobject) | `10383c50` | `83c50` | `10d99c50` |
| UInput::FindButtonName | `103834a0` | `834a0` | `10d994a0` |
| UViewport::Exec (FExec subobject) | `103674b0` | `674b0` | `10d7d4b0` |
| UPlayer::Exec (FExec subobject) | `103c5870` | `c5870` | `10ddb870` |
| UObject::ScriptConsoleExec (Core) | `1014f500` | `4f500` | `10ab1500` |

The original export names/thunks are preserved in `Engine.dll-exports.json`
and `Core.dll-exports.json`. Engine's original UObject vtable `10412c08`
has slots `+5c -> 10302004 -> 103841c0` (PreProcess),
`+60 -> 103022b6 -> 10384240` (Process),
`+74 -> 10302513 -> 103834a0` (FindButtonName), and
`+7c -> 1030287e -> 10383a40` (ExecInputCommands).

Relocation is observed independently of those static pointers:
`20261202-ut348-ready-input/engine-event/output.log:15–17` records Engine
loaded at `10d16000`, original `10300000` (delta `00a16000`), and Core at
`10a62000`, original `10100000` (delta `00962000`). Lines 43–52 show the
runtime Engine export thunk `10d17573` and input body `10d8a560` bytes;
`engine-consumer/output.log:43–45` shows engine vtable slot `10e28e2c`
containing `10d17573`. The latter log's wrong inferred-body dump at
`10d6e560` is explicitly excluded. Selected line-numbered excerpts are retained
locally. Derived runtime consumer addresses in the table are **not observed
entries**. None is a compiler-placed WASM region base or a portable live address.

## Command resolution, with observation separated from static behavior

1. **Binding text only:** original `User.ini:8–9,49,56` says
   `[Engine.Input]`, `Aliases[0]=(Command="Button bFire | Fire",Alias=Fire)`,
   `LeftMouse=Fire`, and `Alt=Fire` (`bindings.txt`). These bytes do not
   establish the live UInput binding or alias table.
2. **Actually observed return:** retained `engine-event/output.log:81–87`
   and `170–176` executes the preprocessor and processor calls, with EAX 1
   at `10d8a6f5` and `10d8a71b`, then the handled return. These observations
   cover the balanced press/release, not the command body. The live input
   object's vtable target was not dumped: identifying slot +60 with the
   original UInput::Process is the static default mapping above, not a
   separately observed body entry. The console event's
   handled field was zero. Upstream delivery and GetKeyState are already
   established by the predecessor and were not reinvestigated.
3. **Why Process can accept without a consequence:** original
   `1038428f–103842a4` indexes a 12-byte binding entry at
   `UInput + 0x2ac + 12*key`; its count at `+4` must exceed 1.
   `103842a6–103842b2` stores action/delta at `UInput+ea8/eac`, then
   `103842c6–103842cf` calls virtual `ExecInputCommands(binding, Ar)`.
   `103842d2–103842de` clears action/delta and unconditionally sets EAX 1.
   ExecInputCommands returns void; no command-result check occurs here
   (`input-process.txt`). This makes the live command argument the first
   missing observation even though processor completion is observed.
4. **Splitter and alias, conditional on live text:** `10383a76–10383a8f`
   repeatedly calls Core `ParseLine` with a 256-wide-character buffer and
   final argument 0. Core's matching export `1010307b -> 10146ae0` treats
   unquoted `|` as a separator at `10146b3a–10146b3e`, consuming it at
   `10146ba8–10146bc4` (`parse-line.txt`, `selected-imports.json`). Press
   action 1 dispatches through the viewport's FExec at
   `10383ad3–10383ae4`. Release action 3 normally dispatches directly to
   UInput's FExec at `10383ac4–10383acf`; an `OnRelease` prefix takes the
   viewport branch. Thus an ordinary release is not another script Fire.
   UViewport::Exec first tries its input object's FExec
   (`103674ff–10367519`). UInput::Exec's alias lookup
   `10383f72–1038401f` resolves a token to FName, searches up to 40 entries,
   sets the original module recursion guard `1056998c`, recursively calls
   ExecInputCommands on the alias string at `10384000`, clears the guard,
   and returns 1. This is original guest module data, not an emulator base.
   Actual runtime alias text and guard state remain UNKNOWN.
5. **Button bFire is distinct from script Fire:** `10383c7a–10383c93`
   recognizes the original UTF-16 literal `BUTTON`. It requires an actor at
   `viewport+30`, tokenizes the property name and calls FindButtonName.
   That function matches a UByteProperty and returns
   `actor + property.Offset` (`1038362a–10383678`). Press writes byte 1 at
   `10383cfa`; release clears a nonzero byte at `10383d14`. Exec's ECX here
   is UInput's FExec subobject at `UInput+28`: its `+e78/+e80` accesses
   are the same viewport/action fields as full-object `+ea0/+ea8`.
   `Pawn.bFire` is a serialized ByteProperty (Engine.u export 190,
   payload offset 84348, 14 bytes). No actor instance, resolved property
   offset or changed byte was observed. No guessed bFire memory offset is used.
6. **Player script dispatch is conditional:** if input/console handling does
   not consume the bare Fire command, viewport code eventually calls
   UPlayer::Exec at `10367cc6`. That function tries engine/related consumers
   before the actor's `ScriptConsoleExec` virtual slot `+48` at `103c5953`;
   an earlier consumer can return handled. Core's ScriptConsoleExec resolves
   the function at `1014f58e`, checks the function-class relationship and
   flags (`[function+6c] & 200`), parses parameters and dispatches through
   ProcessEvent at `1014f706`. These static routes do not show which
   object/function/state was chosen at runtime. The bare command's actual
   arrival at any of these consumers remains UNKNOWN.

## Original readiness contract, not an observed state transition

`package-selected.json` retains only 20 selected export records/prefixes from
Engine.u/BotPack.u. `script-excerpts.json` pins exact original payload offsets,
excerpt lengths, hashes and source line numbers. TextBuffer text was extracted
from its observed nine-byte zero prefix, compact text length and final NUL;
length/containment checks pass. Only short relevant source excerpts are retained,
not copies of the packages or complete source trees. Source text is static
intent; it is not proof of executed bytecode or the active state.

Engine.u contains both `PlayerPawn.Fire` (export 497, payload 94800/188 bytes)
and `PlayerPawn.PlayerWaiting.Fire` (export 4375, payload **308425/36 bytes**;
outer PlayerWaiting export 3552). The shipped source in export 4936
(`PlayerPawn.ScriptText`, payload 467914/111987 bytes) says:

- General `exec function Fire(optional float F)` sets `bJustFired`, checks
  menu/pause/role conditions and requires a Weapon before calling Weapon.Fire
  (source lines 1777–1795; excerpt starts at original file offset 513925).
- **PlayerWaiting's Fire only sets `bReadyToPlay=true`** (lines 4034–4054;
  excerpt starts at 565124). That field is a BoolProperty, export 1515,
  payload 117313/15 bytes. Its live packed offset/mask and value are UNKNOWN.
- BotPack.u `TournamentPlayer` extends Engine.PlayerPawn (class export 3,
  super import Engine.PlayerPawn). This is class metadata, not identification
  of the live actor. No current waiting-state identity is inferred from the prompt.

BotPack.u export 5529 `DeathMatchPlus.ScriptText` (10339111/41243 bytes)
contains the later readiness consumer. `Timer()` lines 657–678 require
`bRequireReady && CountDown>0`, sufficient players or standalone mode,
`RemainingBots<=0`, and every nonspectator PlayerPawn ready before decrementing
CountDown and calling StartMatch at zero. `StartMatch()` lines 575–615 changes
players to their default restart state and calls RestartPlayer. The compiled
StartMatch export is 4419, payload 6756765/448 bytes. None of those conditions,
timer executions or state changes is observed here. Even proven readiness
would not alone establish an immediate started match or a fired weapon.

## One bounded next action; not executed in this static assignment

In a separately authorized finite scope, observe **only the next command
handoff** for the same ordinary balanced press/release: entry to
`?ExecInputCommands@UInput@@MAEXPBGAAVFOutputDevice@@@Z`, original thunk
`1030287e`, body `10383a40` (historical Engine delta gives `10d99a40`).
At entry record ECX (full UInput), the UTF-16 string pointed to by `[ESP+4]`
(at most 256 code units, stop at NUL), and `UInput+ea8` (action). Retain
at most four invocations: expected outer `Fire` and nested
`Button bFire | Fire` on each edge. Record actual strings or zero hits;
neither expectation is an assertion. Revalidate the actual loaded Engine
identity/relocation before choosing an address. Use ordinary existing
read-only diagnostic facilities; no injected guest call or write. Stop
after this handoff is characterized; do not extend into a delivery/focus/DI
or gameplay trial. This distinguishes live binding/alias resolution from the
known accepted return with the smallest new observation.

All five required originals and retained consumer logs were available; no
recovery/download is needed for this boundary. Earlier lost historical
screenshots are not needed and are not blanket-refetch prerequisites. Static
source/byte checks and artifact containment pass; doc-only work requires no
code build. The evidence records exact Git identity, relevant source diff,
new-note patch, publication and ownership release; result.json is written last.
Disk stayed above 6 GB. No gameplay or FPS qualification is earned.
Box ID/state/expiry/create/delete times/stop receipt are all null. Foreign WIP
and the predecessor's rejected-cleanup temporary file were left alone.
