# Warcraft III: successful frame returns, early child-list end

Task T-121de89c, 2026-12-02. Original game disassembly, tracing and ordinary
input here serve Windows emulator compatibility only.

**No failed construction/registration operation or violated emulator contract
was proved, so no emulator repair was made.** The missing loader body is now
captured: `SinglePlayerProfileText` and `ProfilePanel` both return their objects
successfully. Their construction walks reach an end marker after the first
child. The writer/parser that produced those lists remains untraced.

This corrects the destruction interpretation in the earlier
[CRT float report](warcraft3-crt-float-20261202.md): original Game.dll
`0x6f010880` is `mov eax,1; ret 8`, a successful boolean callback, **not a
destructor**. Its hits do not prove destruction of either object, an unwind,
or removal of CancelPanel/CancelButton.

Evidence: `scratch/runs/20261202-warcraft3-first-frame-failure/`.
Blocker: `W3-FRAME-CHILD-LIST-EARLY-END-8331-20261202`.

## Fresh source and original execution

The retained predecessors were read as text. No historical module, snapshot,
WARP, retired frozen GetCaps patch, game patch, substituted return or forced
menu was executed. A fresh locked build used source Git
`657867a01ac0bf6188fdc414056f339bb121bb0c` plus the shared dirty source patch.
All **152 actual compiler-read inputs** match the before/read/after hashes.
The admitted DirectX source remained
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.

- Canonical module: `4443ed29a09ef87be2b8f2302cb5d0a283a5a7cce469039d5e4c88c2b003aa27`.
- Fresh named module actually loaded in both runs:
  `a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
- Original Game.dll:
  `286823c37a1083e91f07d040e46a9df7af4c4952e01fcbba460589bd4e297654`.
- Original war3.mpq:
  `9e19d7ffb65054e4bdd3add7e26d70e16f063cdc20fa5b57639f3b9b7a196f9c`.

Both runs booted normally with `-opengl -window`, software GL/GPS,
`--no-threads`, 20,000-block batches and entropy seed 12189. Inputs were
mouse movement at 7500, movement onto Single Player at 7520, down/up at
7560/7600, and S down/up at 7900/7920. The complete exact command arrays,
admissions and native supervision receipts are retained separately.

`ordinary` traced original `0x6f0130b4..0x6f01b000`, with a stack capture at
`0x6f010880`, from batch 7900. It reproduced the null at batch **8251** and
identified the loader's actual caller outside that range. It was closed before
the separately admitted `body2` from-boot investigation.

`body2` traced original `0x6f0af140..0x6f0b5100`, from batch 7900, with
register details and a breakpoint at the callback return `0x6f0af1bb`.
It reproduced the null at batch **8331**. Game.dll loaded at `0x00561000`;
addresses below use its original `0x6f000000` base. Batch differences between
instrumented runs are not evidence of an interpreter defect.

## Complete observed loader path

Original loader `0x6f0af140` calls the selected constructor at `0x6f0af18b`,
applies frame properties through `0x6f0b4f40`, resolves relationships through
`0x6f0af1f0`, then invokes virtual slot `+0xe0` at `0x6f0af1b5`.

At `0x6f0af1bb`, a zero callback result takes `0x6f0af1bf`, invokes virtual
slot `+0xdc` and returns zero. A nonzero result takes `0x6f0af1d6` and returns
the object in EAX. This is the actual success/failure boundary, rather than
the unrelated flag-update return at `0x6f012fb8`.

The fresh trace observes:

| Definition | Constructor return at `0x6f0af18d` | Callback EAX at `0x6f0af1bb` | Loader return at caller `0x6f0b1c33` |
|---|---|---|---|
| SinglePlayerProfileText, `0x0cb73990` | `0x0e5d0eb0` | 1 | `0x0e5d0eb0` |
| ProfilePanel, `0x0ca814e0` | `0x0e580200` | 1 | `0x0e580200` |

Both take `0x6f0af1d6`. There are **zero observed hits of the loader's
failure branch** in this bounded trace. The breakpoint reads the actual
`SinglePlayerProfileText` name through object field `+0x13c`.

The text vtable is original `0x6f4edf40` (runtime `0x00a4ef40`); the Profile
vtable is original `0x6f4ede28`. Both slot `+0xe0` entries point to constant
success callback `0x6f010880`. Their `+0xdc` entry points to `0x6f01afa0`,
which actually calls unregister helper `0x6f00d6f0`, releases the name and
clears object field `+0x13c`. These are distinct routines.

Root SinglePlayerMenu construction returns `0x0e4700b8` from its constructor.
Its loader reaches the post-load call with this nonzero object. Root vtable
`0x6f5311c8` has a different `+0xe0` target, `0x6f2ea070`. That original
callback calls helper `0x6f2e94e0`, whose CancelButton lookup/receiver chain was
identified in the [earlier receiver report](warcraft3-singleplayer-receiver-20261202.md).
The null happens inside this work; no root callback return, either zero or
nonzero, is observed. It must not be reported as a failed loader return.

## Narrower boundary: child enumeration already ends

Child walker `0x6f0b1bf0` reads the definition's list head at `+0x44`.
For eligible nodes it calls loader `0x6f0af140` at `0x6f0b1c2e`, then follows
`[node+4]` at `0x6f0b1c33`; only positive next values continue the loop.

| Parent definition | First node | Child definition | Next after successful child return |
|---|---|---|---|
| SinglePlayerMenu `0x0ca813d0` | `0x0ca43698` | ProfilePanel `0x0ca814e0` | `0xf357ebef` |
| ProfilePanel `0x0ca814e0` | `0x0ca436b0` | SinglePlayerProfileText `0x0cb73990` | `0xf357eadf` |

Both next values are negative and the trace takes the loop exit at
`0x6f0b1c3a/3b`. Their complements are respectively `0x0ca81410` and
`0x0ca81520`, each parent definition plus `0x40`, consistent with the end
marker convention. The text definition's captured `+0x44` is already negative
(`0xf348c62f`), so its own child walk is empty.

Thus neither walk attempts a later child constructor in this window. This
explains why tracing a supposed text-constructor failure was misleading;
it does not establish how the list acquired this state. There is no captured
failed registration operation that removes either required Cancel control.

Earlier read-only original MPQ extraction established that
`UI\FrameDef\Glue\SinglePlayerMenu.fdf` contains ProfileMessage after the
first text frame and CancelPanel/CancelButton later (lines 20, 125 and 130).
The extracted text's SHA-256 is
`be0b47d014bc30aa51f16d26d25794ad590f82a77d1601512b03e28ac1b6dc86`.
Its extraction recipe remains in the receiver run; this task retained no
media copy. The next useful bounded investigation is the original parser/list
builder that writes these definitions' `+0x44` heads and nodes' `+4` links,
with input text and return values. This loader trace does not cover that
writer or identify a violated Win32/CRT/interpreter contract.

The final null still has previous block runtime `0x005740a1` and stack return
`0x005740b0`, identifying original indirect call `0x6f0130ad`. The correct
`Fonts\FRIZQT__.TTF-0-0.025000` key and equal `strncmp` appear again; these
are observations, not proof of formatter causality. No allocator, font,
palette or input repair is justified by this evidence.

## Validation and closure

- Fresh `flock /tmp/wine-build.lock ... bash tools/build.sh` passed via the
  retained compilation wrapper; actual 152-input validation passed.
- `node --test test/test-warcraft3-current-controller.cjs`: 13/13 passed.
- Task-owned trace analysis checks two nonzero callback returns, the returned
  object pointers and zero observed failure-branch hits.
- Both original scopes were stopped on the observed null with a five-second
  finite cleanup grace: exit 143, `leaked:false`, all tracked PIDs absent.
  Receipts' generic `supervisor undefined` labels are paired with the explicit
  task stop records naming `guest EIP zero`; these were failed runs.
- Both runs' post-transition PNGs were personally inspected: main menu remains
  visible with Single Player disabled. No mission or responsive gameplay.
- Postflight finds zero drift in the compiler inputs, observed synchronous
  source/module/media reads and all 93 prepinned media files. The audit wraps
  `readFileSync`; it does not claim coverage of every possible I/O mechanism.
  Additional test/tool/pngjs reads were hashed when read, not all prepinned
  before execution. Exact patch/manifests and untracked source recovery patches
  are retained, with no source-tree copy.

The EIP trace is batch-buffered while TRACE-AT rows print immediately. Compare
the ordered EIP rows and breakpoint values, not the interleaving of their raw
log positions. `causal-analysis.json` records selected original-address rows
with source line numbers.

No maintained runtime source or test was changed. No S/A/C/R, strict FULL,
performance-suite admission, quiet benchmark queue, CPU measurement or public
deployment was earned. No Boat box was created: box ID/state/expiry/create/
delete/stop receipt are all null. All owned runtime scopes and the board watcher
are closed before the final evidence metadata is published.
