# Drakan loading API investigation — 2026-12-19, task 9168

**No causal emulator repair was demonstrated.** The previous loading failure
is a call to `IDirectDrawSurface::GetPalette` with a **NULL surface pointer**;
it is not evidence that a valid surface has a missing vtable entry. The fresh
bounded run reached the main menu, then its invoking tool sessions ended with
143 before the native deadline. The termination cause is UNKNOWN and the
native terminal receipt is missing. World, player consequence and normal Quit
remain unproved. No second original was launched.

Evidence: `scratch/runs/drakan-loading-api-9168-20261219/`.
[Performance preparation](../perf/recipes/drakan_demo/loading-api-9168/README.md)
is **UNREADY**. Guest disassembly, tracing and input served Windows 98 emulator
compatibility only. No game bytes, settings seed or production code changed.

## What the loading call actually requires

The prior [9152 run](drakan-current-world-9152-20261219.md) retained the first
NULL transfer at batch 15522, previous block `00439c85`, return `00439c93`.
Its stack contains `0` at `074ffadc`, the first stdcall argument immediately
after that return address, and `074ffaf4` as the output-pointer argument.
The original instructions are:

```text
439c85  mov eax,[ebp+44]
439c88  lea edx,[esp+10]
439c8c  push edx
439c8d  push eax
439c8e  mov ecx,[eax]
439c90  call [ecx+50]
```

Thus the pushed `this` pointer itself was zero. The prior logger omits zero
register pointers; absent EAX/ECX dump lines are consistent with that stack,
not separate retained nonzero object/vtable operands. EBP and the texture's
other fields were not saved at that failure. No live vtable can be identified
from a null object.

The maintained surface vtable starts at API 1001. Its slot `0x50/4 = 20`
is API 1021, `IDirectDrawSurface_GetPalette`; slot `0x58/4 = 22` is API 1023,
`GetSurfaceDesc`. The original subsequently calls `+58` with a zeroed,
124-byte descriptor, confirming the surface interpretation. Original code
at `0043112e` takes the address of texture field `+44`, then at `0043113a`
calls DirectDraw slot `+18`, `CreateSurface`, with that output address.
`system-texture.asm`, `field44-writers.asm` and the prior `surface-create.asm`
retain these instruction paths. Several other guest paths copy or clear
`+44`; their relevance to the failing texture is UNKNOWN.

[Microsoft's CreateSurface contract](https://learn.microsoft.com/en-us/previous-versions/ms785028%28v%3Dvs.85%29)
requires a valid surface output on success. Its failure HRESULT must be
interpreted separately from that output. [GetPalette](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-getpalette)
returns an associated palette and increments its reference count; an
unattached palette can produce `DDERR_NOPALETTEATTACHED`. Neither contract
permits diagnosing GetPalette from a call through a null surface. The
emulator's GetPalette handler was never reached by the prior failing call.
A demonstrated repair still needs the failing texture's creation/result and
subsequent field lifetime; assigning allocation, palette, VFS or guest causes
now would be speculation.

## Fresh bounded observations and interruption

Pulled main first; tested base was
`9cfa758a2adf7f54797c34790974de753f8903c1`. The explicit VFS route references
all 62 previously authenticated cabinet assets at their original guest paths.
Every file was rehashed before and after the run. The EXE alias and module
are hard links, not media copies. The incomplete historical 64-path registered
closure remains incomplete. No missing installed file, manifest, INI or
registry/configuration value was invented; the generator's 2 GiB guard was
unchanged.

Node 24.18.1 launched batch size 20000, one-million-batch work cap, 580-second
internal limit and a fresh 600-second native scope, with cleanup deadline
620 seconds after launch. Emulator slot 2 was held; slot 1 was occupied and
was not disturbed. Default clocks, audio, quality and service rate remained.
No remote box was created and no CPU or desktop setting changed.

The actual warning at batch 10 was reviewed and dismissed with balanced
Enter. The actual options sheet at batch 61 was reviewed and its unchanged
defaults accepted by balanced click at its OK button. At batch 4062,
`post-options.png` personally shows the ordinary menu. An additional balanced
DirectInput Enter pulse ran at 4062–4072. The last completed ACK was **4703**;
the requested 1000-step operation did not complete and produced no final PNG.
No New Game/Normal click or loading-failure operand capture occurred here.
Batch positions differ from 9152: the armed ValueProbe changes execution
tiers, so those positions do not establish equivalence or performance.

Maintained API tracing records CreateSurface, surface QueryInterface,
GetSurfaceDesc and GetPalette. ValueProbe retained **111** clone-creation
returns at `00439d44`, all HRESULT zero with nonzero source and output
surface pointers. Its failure-site probe `00439c85` had **zero hits**.
These are successful earlier objects, not the later failing object and not
absence evidence for later failures. The ordered records did not saturate.
`early-values.json` was written and the probes disarmed after ACK 2212;
no loading rearm was reached. Selected API tracing continued.

The initial controller used single-batch requests with a fault check after
each reply. At batch 4062, a task-local log observer was installed through
maintained control eval: on the exact existing `[eip-zero]` diagnostic it
would synchronously write ValueProbe state and exit 1. This was intended to
prevent the old continued-stepping error; no NULL diagnostic occurred, so
that termination path was **not exercised**. The disk helper was revised to
permit 100-batch requests only after that observer was installed, but the
already-running controller continued single-batch requests until interrupted.
No fault-path verification is claimed.

Invoking tool sessions 72970 (launcher) and 15526 (controller) both returned
**143** near 07:15:19 UTC, before the launch deadline of
07:21:39.951 UTC. The child was briefly still visible, then absent; no further
endpoint request was sent. `original/receipt.json`, `launch-close.json`,
final ValueProbe output and the runtime source-read ledger are **absent**.
The sender and precise supervisor/child exit sequence are UNKNOWN. These
missing receipts are not substituted with a manufactured native exit status
or leak verdict. The interrupted original was not repeated: an unexplained
signal is not a demonstrated task-local launcher error or tested causal repair.

## Validation, limits and recovery

`audit.cjs` passes under Node 24: all 62 media hashes, 163 canonical compiler
input hashes, unchanged module identity and actual compilation observation,
the vtable/API mapping, prior NULL-this stack, all 4703 completed single-batch
ACKs, and all 111 retained successful clone outputs. Its first offline check
assumed the last ACK was 4702 from a live observation; the completed journal
contained one later ACK, 4703, and the assertion was corrected. No new guest
process was used for that correction.

The reused production module SHA-256 is
`90891bc0609bac33acb4b7fe6189310f0e302a06f5470d47ea456a6d46919cf0`.
`preflight.json` records its unchanged compiler closure and the previous
passing Node 24 locked full build. The canonical Git source reader excluded
foreign WIP; its exit ledger was lost with the interrupted process, so this
run does not claim a completed per-read source audit. The excluded binary
patch and exact base are retained. No production code was committed, so no
new emulator regression or full build was required for this documentation
change. The excluded perf preparation passes maintained validation with the canonical
Git source reader. A first direct validation read the foreign `src/06-fpu.wat`
WIP and refused its compiler-input mismatch; no foreign file was changed.

The recorded guest PID 1362163/start 149033915 is absent, no task launcher
or controller remains, port 19368 has no listener and slot 2 is free. The
audit observed 1,639,243,776 free bytes; no sampled native disk-minimum receipt
survived. No stale endpoint was contacted. Foreign WIP, Forsaken9160, frozen
Rainbow8088/Moto/open-tier8840 and recovery maps/donors were preserved.
Box ID, state, expiry, creation/deletion and stop receipt are all **null**.

No snapshot or WARP was made: gameplay and a complete exact future input
plan were not reached before interruption. Raw 512-MiB snapshot headroom is
insufficient; maintained compressed/reference storage was not evaluated and
is not declared impossible. Any future authorized capture must bind the full
future plan before saving, verify exact full comparisons and finish a WARP
with END/replay. CPU and FPS remain null. Recover the media by reference to
9152's `media.json` and cabinet recovery recipe; preserve its original inputs.
