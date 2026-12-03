# Original Civ II Win16: observe the returned object before its callbacks

**GetWindowLong(HWND,4) returns at original `64:70be`. Existing read-only
value probes can copy DX:AX and the parent message together there. A positive
callback-entry tuple can then identify the same saved P and its actual caller.
P and callback execution remain unobserved by this static task.**

This inspects the original Windows guest only to determine what the Windows98
WebAssembly emulator must implement. Evidence:
`scratch/runs/20261203-civ2-win16-windowlong-object-observation-plan/`.
Only this note and that ignored run were authored. No game/emulator/browser
execution, input experiment, guest write, forced call, source change, build,
snapshot, replay, download, box or worker occurred.

The [selected-entry observation](civ2-win16-selected-procedure-entry-observation-20261202.md)
at b3da183 already establishes original `64:70a4` entry with HWND011f,
WM_KEYDOWN/UP, Return13 and their respective lParams. Its final map remains
4000BC/50Gold with the end-turn prompt. This task advances only the observation
plan, not gameplay. The [dispatch/callback note](civ2-win16-dispatch-callback-static-20261202.md)
supplies the previously mapped fields and dispatch arithmetic; those are not
rederived here. No historical object address is adopted as P.

## Original bytes and the real return continuation

Original `test/binaries/candidates/civilization-2-win16/cd/CIV2/CIV2.EXE`:
1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
This pins local identity, not external authenticity. Media stays in place;
recover it through the existing Win16 fixture recipe, without substituting MGE.
`original-excerpts.txt` and `ranges-metadata.json` retain bounded disassembly,
relocations, file positions and hashes; no media copy was made.

All segment numbers below are **decimal original NE segments**; offsets,
selectors and stack displacements are hexadecimal.

| Original location | File offset | Original bytes and meaning |
| --- | --- | --- |
| 64:70a4 | 1456a4 | `8c d0 90 45 55 8b ec 1e 8e d8 83 ec 6c 56 57`: AX=SS; INC BP; PUSH BP; BP=SP; PUSH DS; DS=AX; reserve6c; PUSH SI/DI. |
| 64:70b3 | 1456b3 | `8b 7e 0e 57 6a 04`: DI=HWND; push HWND; push index4. |
| 64:70b9 | 1456b9 | `9a ff ff 00 00`: far call, relocation USER ordinal135. Disk operands are fixup placeholders. |
| 64:70be | 1456be | `89 56 fc 89 46 fa`: save DX to BP-4, AX to BP-6. |
| 64:70c4 | 1456c4 | `66 83 7e fa 00 75 1b`: test saved DWORD P; nonnull branch to70e6. |

`70be` is an actual return destination, not an arbitrary interior instruction
invented for a probe. `src/07-decoder.wat` emits operation367 for this 16-bit
far immediate CALL and ends its block. In `src/05c-seg16-ops.wat`,
`th_call_far_imm` pushes the far return and passes the linear continuation to
`win16_far_transfer`, which dispatches an imported API. `win16_api_return`
restores CS:IP from that frame and removes4+argbytes. `th_call_far_imm` then
returns to the interpreter; the next block entry is the resumed EIP. Thus an
ordinary completed USER135 call at70b9 supports a block-entry probe at70be.
The stores at70be/70c1 have **not** executed at that entry. Never read BP-6
there as the new P; use DX:AX. Neither70c1 nor the indirect CALL instructions
below are proposed as independently observable entries.

The current `win16_window_long` implementation reads index then HWND before
opening its Win32 bridge, widens HWND, invokes GetWindowLongA, restores the
task stack and splits the LONG into DX:AX. Index4 follows positive extra-byte
storage; the special -4 wndproc conversion does not apply. Getter argbytes=4,
so the actual API-return stack delta must be8, including the far return.
This is source evidence, not proof the prior transaction returned a value.

## Stack offsets to copy together

Let S be the **linear** ESP at `64:70a4`, B the original segment-relative
BP established by that prologue, R ESP at70be, and C ESP at a directly called
callback entry. The prologue's INC BP affects only the saved caller BP; it
does not add another stack word. With no wrap:

```text
B = (SP_entry - 2) & ffff
R = S - (2 + 2 + 6c + 2 + 2) = S - 74
API entry ESP = R - 8; API return ESP = R
C = R - 2(argument) - 4(far return) = S - 7a
```

| Value | Wndproc entry S | API return R | Callback entry C |
| --- | --- | --- | --- |
| HWND word | +0c | +80 | +86 |
| message word | +0a | +7e | +84 |
| wParam word | +08 | +7c | +82 |
| lParam DWORD | +04 | +78 | +7e |
| saved P DWORD | S-08, only after70c1 | +6c, not yet stored at70be | +72 |
| immediate far return DWORD | +00 | not a callback return frame | +00 |
| callback word argument | — | — | +04 |

The register file stores ESP linearly; BP-based 16-bit memory uses SS plus
the low16 bits of EBP (`src/05c-seg16-ops.wat`). Do not use `[ebp-6]` as a
flat pointer. The ESP-relative expressions avoid that problem. Before relying
on these additions, verify the live SS base/limit, aligned16-bit stack, enough
space for the frame and arguments, and no stack-offset wrap. Otherwise resolve
each slot through SS and its wrapped offset; the simple expressions below are
not qualified for that case. Record low BP as a cross-check, not an address.

The four original indirect callsites are already mapped. Their exact following
instructions provide new **caller identity checks**, without arming them:

| Caller return IP on callback stack | Byte-pinned indirect CALL | Field supplying target |
| --- | --- | --- |
| 7509 | 7505 `26 ff 5f 2d` | P+2d |
| 7530 | 752c `26 ff 5f 35` | P+35 |
| 7566 | 7562 `26 ff 5f 39` | P+39 |
| 759f | 759b `26 ff 5f 31` | P+31 |

These are cdecl word callbacks: the caller removes2 bytes afterward. At the
target's first instruction EBP still belongs to the wndproc, and LES BX,[BP-6]
has just loaded the same P into ES:BX. The fixed C offsets apply before the
target's own prologue and only to these immediate callers. Reject an unrelated
caller instead of interpreting its stack using this layout.

## Smallest supported future observation

In **one future separately authorized ordinary balanced Enter transaction** at
the earned prompt, keep the same input semantics and finite route/closure
bounds. Resolve the original map and compare loaded bytes first; arm existing
probes only around that transaction. No character parameter, WM_CHAR injection,
alternate key, extra Enter, forced call or guest write is implied.

For P alone, one `ValueProbe` at resolved64:70be is sufficient. With the prior
map solely as a syntax example:

```text
0x4f70be@eax&0xffff|edx&0xffff|esp|w[esp+0x80]|w[esp+0x7e]|w[esp+0x7c]|[esp+0x78]|ebp&0xffff
```

Fields are P.offset, P.selector, R, HWND, message, wParam, lParam and low BP.
A positive matching tuple copies P and the message **in the same synchronous
main-instance observation**. Reconstruct unsigned P as `(DX&ffff)<<16 |
(AX&ffff)`. Null is a possible result, not a read failure. A nonnull selector
with an unavailable/invalid mapping is unresolved, not a usable object.

For a positive same-object callback identity, add a callable-entry value probe
at original11:1b80, the previously identified possible key callback. Its exact
original prologue is `8c d8 90 45 55 8b ec 1e 8e d8 83 ec 06 56 57`.
Again using only the prior map as example:

```text
0x1a1b80@esp|[esp]|w[esp+4]|[esp+0x72]|w[esp+0x86]|w[esp+0x84]|w[esp+0x82]|[esp+0x7e]|ebx&0xffff|ebp&0xffff
```

This copies C, immediate packed CS:IP return, actual word argument, saved P,
parent HWND/message/wParam/lParam, BX and low BP. Require current64's selector
in the return, a listed IP, C+7a=S (or C+6=R), correct low BP, and BX=P.offset.
That **single callback sample** establishes its parent message/P independently
of histogram ordering. For example, return7530 with a matching keydown tuple
identifies an actual11:1b80 call through that parent's P+35. Compare its P to
the corresponding70be result. The sample itself records the installed target
that was actually called; it is stronger than a parked slot sample.

Original11:17ef can optionally use the identical expression at its own
byte-verified callable entry (`8c d8 90 45 55 8b ec 1e 8e d8 83 ec 06 56`).
Only a positive parent WM_CHAR tuple and return7566 would identify the P+39
path. It must not be inferred from Return keydown or from a callback count.
No callback address is assumed for P+2d/P+31, and a zero at either named target
says nothing about those fields or about overall callback execution.

At most these three value slots are needed; the known wndproc-entry probe may
be retained as a fourth control. Values are unordered histograms, confined to
the main instance in the current CLI wiring. Include ESP, parent tuple and P
in each key; retain all keys and counts. Repeated indistinguishable invocations,
stack reuse, foreign tasks or cross-instance streams can prevent a unique
API-return/callback pairing. State that limit; no event IDs can be recovered
from sorted keys. A zero at70be leaves the return unresolved; it does not prove
the API failed or the instruction was skipped.

## API trace, register probes and the exact remaining gaps

`--trace-win16` already has an actual return observer. At API entry the
`CA16A9F0` record includes USER135, the continuation and raw argument words
(word0=index4, word1=HWND). After its handler, `win16_trace_ret` emits
`CA16A9EF`, AX, DX, resumed EIP, ESP, popped count and DS. `test/run.js`
formats those as `[win16] ... ret=...` and `-> AX=... DX=... eip=... esp=...
popped=... ds=...`. A complete contiguous getter call/return with matching
70be and popped8 can independently recover P. This simple getter's source
contains no guest callback. **API-return tracing is available**; Win32
`--trace-api` EAX output is not a replacement for split Win16 DX:AX.

However, the Win16 return record carries no API key, immutable call ID or
wndproc tuple. It has no same-object callback field copy. Missing entry/return
halves, nested/mixed streams, truncation or duplicate return destinations must
remain unpaired. The synchronous continuation tuple above supplies P plus
the parent tuple without asking an unordered histogram to supply chronology.

`--trace-eip-range=A-A --trace-eip-detail` can supply synchronous main register
lines at that actual entry; main `regs()` includes DS/ES/SS/CS. It supplies
neither dynamic pointer-followed copies nor the parent argument tuple by
itself. The copied UTF16 `--trace-eip-entry` mode has a different ABI and a
four-record process cap; it is not this observation. ValueProbe supports
GPR expressions and nested flat loads, not `es`, selector-to-base calls,
conditions or a per-hit JS action.

The existing single-address `--trace-at` can print registers and
`--trace-at-mem=es:ebx+0x2d:16,ss:ebp-6:4,ss:ebp+6:10,esp+4:2` at a
**positively parked callback entry**. This would copy all four fields from
that ES:BX plus parent identity. Its formatter runs after `run` returns,
not inside the synchronous entry import; a nested invocation can restore its
caller before then. It cannot replace the synchronous probes or guarantee a
copy for this route. Multiple trace-at addresses force batch-size1; no such
route or timing change is proposed. A post-batch memory read using an old P
would describe that later object state, not the actual API return.

Thus existing probes can establish **P and a positive named callback's
same-parent identity**, conditionally on observing that target. They cannot
promise all live P+2d/+31/+35/+39 contents at the actual API return, identify
an arbitrary unsampled target, or uniquely correlate indistinguishable nested
transactions. If those are required, the exact missing primitive is a
synchronous instance-qualified API-return/entry copier that records the
parent tuple/frame identity, DX:AX, live selector base/limit resolution and
four bounded far-pointer fields from returned P, with an immutable call token
carried to the callback entry. No such extension is implemented or requested
here. Do not substitute historical pointers, force calls, or invent an
interior observation to fill that gap.

## Required actual map and validation

Read `is_win16`, current original-segment mapping/bias, `win16_seg_base`,
`win16_seg_limit` and the live segment registers from the executing instance.
For **any** packed P or callback target, use selector>>3 to obtain its current
table index; resolve the offset using that entry's base, checking span/limit
and nonnull mappings. An original segment number is not a selector. P may use
a dynamic/alias selector outside the157 original segments, so a table of only
original segments is insufficient. Finally translate guest addresses through
that instance's g2w and validate every byte of bounded reads; a zero sink is
not valid object memory. ValueProbe's simple g2w/buffer checks alone do not
prove mapped storage, allocation lifetime or object ownership.

The prior actual map had64 base4f0000, limit a1d4 and selector0207; 11 base1a0000,
limit2c34. Those explain the example probe addresses only. Re-resolve all
addresses and compare loaded entry/continuation bytes against this original
before use. Imported CALL operands must be checked as relocated USER135
targets, not against `ffff:0000` disk placeholders. Do not reuse any WASM
backing address or infer selector bases by arithmetic arena placement.

Run the two task-owned scripts `inspect.cjs` and `controls.cjs` in the evidence
directory; `inspect.cjs --verify` checks before/read/after input hashes.
Thirty-four authored checks pass: nine exact original byte spans, actual
decoder/transfer anchors, production ValueProbe parser/evaluator on synthetic
stack frames, return-IP alternatives, split-pointer/selector checks and
negative flat-EBP/unreadable/unsupported-ES/histogram controls. These execute
no guest instructions and qualify no future runtime. Git HEAD, relevant dirty
binary diff, owned new-file patch, input pins and artifact size/SHA/containment
readbacks are retained. Foreign WIP was not edited; concurrent foreign changes,
if any, are reported in the run. No source build is needed for this docs-only
task. Evidence is bounded below10MB and /home free space above6GB.

All27 before/read/after input pins match and all initially dirty foreign tracked
files retain their hashes. The global evidence checker exits1 with97 foreign
containment errors,62 missing references and294 invalid records; this is not
a global pass. An initial authored audit incorrectly required exit0 from
`git diff --no-index --check`; Git returned1 for a clean differing new file
with empty diagnostics. The corrected audit accepts its documented difference
status and requires empty diagnostics; the subsequent audit passes. This was
an evidence-check assertion failure, not guest execution or an approval rejection.

Only this note is committed on main with the run ID, followed immediately by
strict SSH pull/push. `result.json` is written last. No automatic review
rejection occurred. Box ID/state/expiry/create/delete/stop receipt are all null.
No P value, callback execution, WM_CHAR absence, turn advancement, production
completion or emulator defect is claimed.
