# UT348: bounded ProcessInternal token-return frame ABI

At original Core `1013e603`, immediately after the indirect CALL at
`1013e5fc`, the frame expression is **`esi`** under the original member-handler
ABI. For the inspected LetBool handler, both normal epilogues explicitly
restore that ESI. Frame node, object and cursor are **`[esi+4]`, `[esi+8]`,
`[esi+0xc]`**. Neither `[ebp+8]` nor a consumed stack argument is a reliable
substitute here. This establishes a static ABI recipe, not an observed return
from the selected PlayerWaiting.Fire invocation or its bReadyToPlay store.

Evidence: `scratch/runs/20261203-ut348-return-frame-bounded-trace/`.
Disassembly is solely for compatibility of the original Windows 98 game with
the WebAssembly emulator. No original/game/emulator execution, stdole recovery,
build, test, download, binary copy, worker or Boat operation occurred.

Read with the [store boundary](ut348-selected-fire-readiness-store-observation-20261203.md),
[ordered consumer](ut348-ordered-readiness-record-consumer-20261203.md),
[consumer ambiguity review](ut348-readiness-consumer-ambiguity-code-review-20261203.md),
[static script](ut348-fire-script-readiness-static-20261202.md) and
[observed selection](ut348-state-fire-selection-observation-20261203.md).
The predecessor `20261203-ut348-token-return-frame-abi-static/result.json`
explicitly stopped before disassembly, with original identity unverified and
frame ABI UNKNOWN. It supplies no prior ABI finding.

## In-place identity and bounded original bytes

`test/binaries/candidates/unreal-tournament-348-demo/extracted/System/Core.dll`
is 774144 bytes, freshly verified SHA-256
`d4b508d2e1669b752f9deb093b02756f87967455b9a3a32fba876a388a2c6ebf`.
`static-evidence.json` retains ten PE-mapped spans (852 code bytes), exact hex,
hashes, file offsets, RVAs, read-input pins and original preferred base
`10100000`. The four-byte registration pointer is retained separately.
All instruction addresses here are **original PE VAs**, not current loaded
addresses, emulator region bases or callable-entry declarations.

`inspect.cjs` regenerates these small static listings from the original in
place. `relevant-source.diff` records the relevant tooling/observer/consumer
working-tree diff (empty at inspection). Foreign WIP is neither changed nor
adopted. Git identity and the new-note patch are retained in the run.

## Caller and frame layout

ProcessInternal entry `1013e510` executes `push ebp; mov ebp,esp`, reserves
`408` hex bytes and saves EBX/ESI/EDI. At `1013e51b`, `mov esi,[ebp+8]`
loads its first stack argument, originally `[entryESP+4]`. The receiver enters
in ECX and is initially copied to EDI. `ret 8` at `1013e64a` matches two
stack arguments with callee cleanup: a thiscall-style member convention.

Independent construction in ProcessEvent supports the field meanings. Its
local frame starts at `[ebp-38]`; `1013e747/74a/74d` store respectively the
function argument, receiver and function's script pointer (`function+44`)
at frame+4/+8/+c. `1013e7ac–7b6` passes that frame address as the first
stack argument to the function's indirect `+7c` implementation, with the
receiver in ECX. This construction supports the generic layout; this task
does not prove a particular live function's `+7c` target or gate passage.

Within ProcessInternal, `[esi+4]` supplies function flags (`node+6c`) and
name (`node+20`); `[esi+8]` becomes each token handler's ECX receiver;
`[esi+0xc]` is dereferenced as script bytes, advanced and written back.
These independent uses agree with node/object/cursor, respectively.

There is a critical overwrite at `1013e591/59a`:

```text
lea edx,[ebp-0x408]
mov [ebp+8],edx
```

Thus `[ebp+8]` now holds the **local result-buffer pointer R**, not the frame.
`rep stosd/stosb` initializes 12 bytes there; EBX becomes zero and EDI advances
to R+0xc. Neither register is a descriptor/destination in this caller.

## Dispatch and exact stack accounting

Let E be ProcessInternal's established EBP and S = E-0x414 its balanced ESP
after local allocation and three saved registers. On the dispatch path:

```text
1013e5df  mov ecx,[esi+0xc]
1013e5e2  mov al,[ecx]
1013e5e4  cmp al,4
1013e5e6  jz 1013e60c
1013e5e8  and eax,0xff
1013e5ed  inc ecx
1013e5ee  mov [esi+0xc],ecx
1013e5f1  lea ecx,[ebp-0x408]
1013e5f7  push ecx
1013e5f8  mov ecx,[esi+8]
1013e5fb  push esi
1013e5fc  call [0x101f1810+eax*4]
1013e603  mov ecx,[esi+0xc]
```

| Boundary | Frame expression and stack |
|---|---|
| ProcessInternal entry, before prologue | `[esp+4]` frame; ECX receiver; `[esp+8]` output pointer |
| Immediately before CALL `1013e5fc` | ESI frame; ESP=S-8; `[esp]` frame; `[esp+4]` R; ECX=`[esi+8]`; EAX zero-extended token |
| Handler entry after CALL | ESP=S-0xc; `[esp]` return `1013e603`; `[esp+4]` frame; `[esp+8]` R |
| Normal handler return to `1013e603` | ESP=S after `ret 8`; ESI frame under member ABI; `[ebp+8]` still R |

The caller supplies no subsequent `add esp,8`; normal handler cleanup must
remove both arguments. ESI is nonvolatile in this ABI and the caller directly
uses it after the call. This is the general calling-contract derivation,
**not** an exhaustive audit of every table target or a guarantee against
exceptions, corrupt frames or ABI violations. No live token/table target was
sampled. The specific LetBool normal returns are byte-verified below.

The caller advances past the dispatched token **before** calling. Its return
cursor is the handler's resulting cursor, not the original token address.
At `1013e603` ECX still has the handler's return value until the displayed
`mov` executes; AL likewise is not yet the next-token byte. Use the frame
loads directly at this boundary. `1013e603` is the exact seven-byte CALL's
return landing; it is not an independent callable entry. The CALL address
and arbitrary interior stores are not thereby established probe block entries.
Fresh loaded relocation/bytes and positive decoder-entry coverage would still
be required for any separately authorized observation.

## LetBool proves restoration, and destroys the stack fallback

Registration code `1012f641–650` loads `[101a83b4] = 101011e0`, sets token
number `14` hex and writes this pointer to `101f1860`, exactly table base
`101f1810 + 4*0x14`. The thunk `101011e0` jumps to `1012f540`.
`10101e06` is a different default thunk to `1012e1a0`; it is not LetBool.
These are static initialization bytes, not a sampled live dispatch table.

Let H be ESP at LetBool entry. Its prologue pushes ECX, EBX, ESI and EDI;
`1012f543` loads the frame from `[esp+10]` after the first three pushes.
At its RHS return `1012f5a3`, ESP=H-0x10, ESI is the frame, EBX the saved
property, EDI the saved destination, and `[esp+0x14]` the RHS DWORD.
Both epilogues (`1012f5f4–5f8` and `1012f606–60a`) pop EDI, ESI, EBX, ECX
and execute `ret 8`. ESI is restored to the caller's frame value. EBP is
not repurposed by LetBool; nested member calls must respect the same ABI.

Crucially, `[esp+0x14]` at that RHS boundary is **H+4**, the consumed first
argument slot. `1012f579` zeros it and RHS evaluation writes into it. After
return to ProcessInternal, that address is **`[esp-8]`**. It contains the RHS,
not a reliable frame pointer. This rules out a tempting stack-based fallback
even for the inspected normal handler.

EBX/EDI are preserved as the **caller's incoming registers**, not as the
property/destination roles seen inside LetBool. After return, EBX is the
caller value zero, EDI its R+0xc value on this path. EAX/EDX are volatile;
ECX is explicitly restored from LetBool's entry value but is overwritten
immediately by ProcessInternal. Neither the descriptor nor destination may be
recovered from those return registers by assuming their inner roles survived.

## Expression recipe and exact unresolved edge

The frame-only return tuple is supported directly by the maintained grammar:

```text
esi|[esi+4]|[esi+8]|[esi+0xc]
```

For the ordered consumer's eight-value `after` tuple, let P stand for a
freshly validated **current loaded descriptor literal** known before the same
arm. Replace every P with that literal before parsing:

```text
esi|[esi+4]|[esi+8]|P|[P+0x48]|[P+0x5c]|[esi+8]+[P+0x48]|[[esi+8]+[P+0x48]]
```

P is documentation notation, not a grammar identifier or a value supplied by
this trace. The grammar evaluates operators left to right with no parentheses;
nested brackets perform real memory loads. Thus the destination expression
adds the loaded object to the loaded Offset, and the final nested expression
reads the full destination DWORD. The cursor is optional extra diagnostic
data, not part of this consumer's fixed eight-value role. No probe was armed.

**Stop here:** the static post-return frame-expression premise is resolved for
the normal LetBool return contract. The exact unresolved edge is a freshly
validated loaded observation of this selected Function/node/object returning
through this dispatch, with a current descriptor's identity, ownership,
Offset/BitMask and destination, and an invocation-specific store witness.
There is no current loaded frame, node, object, descriptor, destination, cursor
or DWORD measurement here. Even ordered matching tuples and correct
`after == before | mask` arithmetic cannot prove the selected Fire invocation
or its particular bReady store, including an already-true unchanged store.
Pointer reuse, nested/repeated invocations, suppression and coverage remain
separate premises. Timer, countdown and gameplay remain UNKNOWN. Existing
stdole route closure and prior review-rejection boundaries are untouched.

Only this new note is published. Evidence is bounded below 1 MB; original
identity, retained spans and input pins are read back before closure. No code
or focused test/build is run for this documentation change. The global evidence
checker exits 1 with 158 existing errors, 68 missing and 400 invalid records;
this run has no published result yet at that check, so this is not a global
PASS or validation of a pending result. Box ID/state/expiry/stop
receipt are all null. Ownership is released and result.json is written last.
