# Original Civ II Win16: key dispatch and byte-command callback are separate

**The original static chain is resolved through registration and object fields:
`64:70a4` sends WM_CHAR to the field that can hold `11:17ef`; WM_KEYDOWN
uses different fields and translates Return to `0x00d0`. Actual procedure
execution, object identity, callback argument and turn advancement remain UNKNOWN.**
This is bounded original Windows guest inspection for Wine Assembly compatibility.
No emulator defect or fix is established.

Evidence: `scratch/runs/20261202-civ2-win16-dispatch-callback-static/`.
Only this note and that ignored evidence directory were authored. No build,
guest execution, input, endpoint contact, binary copy, image serialization,
network retrieval, snapshot, replay, timing run, box or worker was used.
The required Git publication is the sole network operation.

## Identity and address domains

Original `test/binaries/candidates/civilization-2-win16/cd/CIV2/CIV2.EXE`,
1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
Local identity is pinned, not external authenticity. Original media remains at
its existing path; recover through the maintained Win16 fixture recipe, not
by substituting MGE. `read-pins.json` pins the EXE, LABELS/MENU, current source,
inspection tools and retained observation artifacts. Git `git-before.txt` plus
`relevant.diff` preserves current relevant source; no source archive is retained.
`original-excerpts.txt` contains bounded decoded instructions with original
bytes and relocation annotations; `ranges-metadata.json` gives file positions
and span hashes. `bounded-data.json` holds only selected table bytes.

All `N:offset` references here mean **decimal original NE segment N** and hex
offset. The retained task map, rather than a disassembler's default arena,
gives these run-specific bases:

| Original segment | Selector/index resolution for this task | Retained guest linear address |
| --- | --- | --- |
| 64 | observed selector `0x0207`, index `0x40` | base `0x4f0000`; entry `0x4f70a4` |
| 11 | relocation arithmetic gives selector `0x005f`, index `0x0b` | base `0x1a0000`; callback `0x1a17ef` |
| 88 | relocation arithmetic gives selector `0x02c7`, index `0x58` | base `0x670000`; field `88:0069` at `0x670069` |

Only `0x0207` was actually sampled as the focus window's procedure selector.
The other selectors above are derived for the task's zero segment-index bias,
not extra runtime samples. The loader resolves internal relocation targets via
`index_to_sel(seg_index_base + original_segment)`; selector-to-index is `sel>>3`,
index-to-selector `(index<<3)|7`. The base table supplies the guest address;
it is not computed from the selector by treating it as an original segment.
For this observed selector, `0x0207>>3 =64`, and `base(64)+0x70a4=0x4f70a4`.
Using original number64 as a selector would incorrectly select index8.

File position `0x1456a4` for original `64:70a4`, packed far pointer
`0x020770a4`, and guest EIP `0x4f70a4` are three different domains. None is a
WASM memory offset. Reads through JS require that instance's `g2w`; no WASM
backing offset or current compiled module is inferred here.

## Original registration and object indirection

`bounded-relocation-xrefs.json` follows only relocation chains targeting the
wndproc, registration helper and command callback. The unique selected
wndproc offset fixup is at `64:6e8c`; its adjacent segment fixup is `64:6e89`.
Relocation-chain words such as `ffff` in the on-disk instructions are fixup
placeholders, not loaded callback addresses.

At `64:6e63–6e96` the original helper takes two far pointers. The first
(`[bp+6]`) names callback record P; the second (`[bp+0a]`) names a
window-bearing record W, whose `W+2` supplies HWND. It calls
USER.136 SetWindowLong(HWND,4,P), then
SetWindowLong(HWND,-4,`64:70a4`). Exact `6a 04` at6e74 selects extra bytes4;
`6a fc` at6e86 selects GWL_WNDPROC. This is a subclass installation, not
proof of which class registration originally created the HWND.

The caller `61:16d5–16eb` passes P's `+6/+8` far value W as the second
pointer and P itself as the first. `61:103b` calls that constructor at169c.
The outer initializer `61:1acf` adds `0x26` to its supplied object O's offset
(`05 26 00` at1b01), preserves its selector, and passes this embedded P to
`61:103b`. `51:1209–1214` calls that initializer with O unchanged.
The retained bounded call sites pass an arbitrary object to51:1090 from
`11:2829`, and global object `88:000a` from `17:29d4`.
Thus this initializer's embedded record is P=O+0x26. The constructor's
registration above stores P in extra bytes4. These relationships identify
static layouts, not the live object behind HWND011f.

At `64:70b3–70c9`, DI takes HWND from `[bp+0e]`; USER.135
GetWindowLong(HWND,4) returns DX:AX, saved as a far pointer P at `[bp-6]`.
A null P takes the fallback call to `65:1323`, forwarding all four wndproc
arguments. A nonnull P reaches the message switch. The maintained Win16
window-long adapter preserves positive-index LONG payloads as raw dwords,
returns DX:AX, widens HWND through its handle table, and sign-extends -4.
Shared handlers use the proc table for -4 and extra-byte storage for4.
This supports the intended round trip; it does not certify its retained execution.

## Key-message branches and callback fields

With nonnull P, `[bp+0c]` is the message, `[bp+0a]` wParam, and `[bp+6]`
the LONG lParam. Original comparisons at711e/7129, respectively
`81 fb 00 01` and `81 fb 02 01`, separate keydown and character messages.

| Message | Original branch | Callback indirection and argument |
| --- | --- | --- |
| WM_KEYDOWN `0x100` | `64:74d8` | Calls64:6eb7(wParam); if nonnull calls `far [P+2d]` at7505. Repeats translation and, if nonnull, calls `far [P+35]` at752c. Each takes one word. |
| WM_KEYUP `0x101` | `64:756e` | Translates wParam and, if nonnull, calls `far [P+31]` at759b. |
| WM_CHAR `0x102` | `64:7538` | `8a 46 0a 24 ff b4 00` at7547 extracts/zero-extends low byte of wParam. If `dword [P+39] !=0`, calls `far [P+39]` at7562 (`26 ff 5f 39`), passing that word. |

These arms end at7c1f with DX:AX=0 and RETF10. Callback return values do not
select another callback in these arms. Keydown's two translations can observe
different modifier states if intervening callback code changes state.

The application installation at `11:290d/2913` writes selector/offset of
`11:17ef` into O+61/O+5f. Since P=O+26, **O+5f=P+39**, exactly the
WM_CHAR field. The neighboring `11:2928/292e` installs `11:1b80` into
O+5d/O+5b, hence P+35, keydown's second callback. `17:2aec/2af3` installs
`11:17ef` at88:0069: `000a+0026+0039=0069`. Its neighboring install at
2acb/2ad2 puts11:1b80 at88:0065, the corresponding keydown field.
Other callback installations also exist (15:ed44,16:030a,16:15f2); none is
assumed to be the observed window's binding. A different live O/P or a later
replacement can change the target. Keydown P+2d and keyup P+31 are also
unobserved; they must not be silently treated as11:17ef.

`64:6eb7` masks wParam to8 bits, doubles it and reads a word from
original154:0054. A nonzero table result gains bit0x200 if
GetKeyState(VK_CONTROL) has bit15 set, then bit0x100 for VK_SHIFT.
A zero table result bypasses both modifier reads. Original154:006e
(file offset recorded in `bounded-data.json`) is `d0 00`: Return maps to
**0x00d0**, before modifiers. This differs from WM_CHAR's byte13.

The separately installed key callback11:1b80 accepts a word, not the byte
callback's contract. It has its own95:0074 gate: nonzero plus argumentd0/d2
can call15:b547 depending on85:0b54, then returns. With gate zero it rejects
0/100, calls11:0896 and11:0cd2, and uses three finite key tables followed
by a direction range a1..c7. All three original tables exclude plaind0;
d0 is outside the final direction range, leaving SI=-1 on that direct path.
The loaded key table and modifiers were not observed.
Those helper calls and first keydown callback may have other effects; this
is not an exhaustive interprocedural proof of no command execution.
No new semantic name is assigned to the gates.

Reuse the [prior Return mapping](civ2-win16-end-turn-static-20261202.md):
11:17ef can reach11:143e subject to its95:0074 /92:0004 gates, then byte13
and78:8b6c&1 allow the78:90dc release store. That chain was not rederived.
The new static fact is how WM_CHAR can supply that argument and how keydown
can instead enter another callback with another representation.

## What the retained transaction proves

The [latest observation](civ2-win16-end-turn-observation-20261202.md) saw
USER113/114 MSG HWND011f keydown/up13, host route/focus1000b and sampled
proc0207:70a4. `wnd_get_proc_export(focus)` directly reads `wnd_table_get`;
DispatchMessage instead widens **MSG.hwnd** via `win16_h32`, reads that
window's proc, handles dialog/timer/native cases, and can park a foreign-task
send. HWND011f is a mapped handle, not the low16 bits of1000b. The retained
logs do not include the actual `h32(011f)` lookup result or chosen proc at
that invocation. Matching host/guest tuples support delivery but are not a
proc-entry trace or immutable message correlation ID.

If the selected original procedure is entered locally, the maintained thunk
pushes HWND/message/wParam/lParam and far return; it sets CS from the packed
selector. It skips3 bytes only for the specific original prologue1e5890.
Here original64:70a4 starts8cd090, so that rule does not skip this entry.
That is a source predicate, not proof this invocation reached it.

The maintained USER113 adapter returns0; it does not synthesize WM_CHAR.
The CLI keydown path invokes the separate renderer character path only if
its event has charCode. The retained ordinary action had none. This is a
source-level explanation for why WM_KEYDOWN13 alone need not invoke the byte
callback. No character record exists in the two traced batches; the other98
batches were not covered by that API trace, so complete WM_CHAR absence and
the actual cause remain UNKNOWN. No input variant or speculative fix follows.

The retained main-instance positive code16 probe6667 hits establishes only
that exercised observer path. Count/value probes run on block entries and
value outputs are histograms. Zero main callable-entry counts for11:17ef
and11:143e are limited observations; interior zero is not skipped-instruction
proof. Sampled open gates and unchanged4000BC prompt do not fill the missing
actual procedure/P/callback values or prove a completed turn.

## Validation and one next observation

Run `node scratch/runs/20261202-civ2-win16-dispatch-callback-static/inspect.cjs`
and `node scratch/runs/20261202-civ2-win16-dispatch-callback-static/audit.cjs`;
`audit.cjs --verify` checks input pins unchanged. Thirty-one checks pass:
12 exact original byte anchors plus extracted selector/layout/message/translation
positive and negative controls. Controls do not execute guest code or establish
runtime behavior. Evidence remains below10MB and free/home above6GB.
The global evidence checker exits1 with 97 foreign containment errors,
62 missing references and 285 invalid records before this result;
this is not a global pass. Only this note is committed with the run ID and immediately strict pulled/pushed
on main. `result.json` is written last. No automatic-review rejection occurred.
Box ID/state/expiry/create/delete/stop receipt are all null.

**Earliest unresolved boundary: USER114 with MSG HWND011f → actual entry of
its selected original procedure.** In a separately authorized ordinary route,
the one minimal supported read-only observation is a bounded existing value
probe at the run-resolved original64:70a4 callable entry, sampling
`w[esp+12]|w[esp+10]|w[esp+8]|[esp+4]` (HWND, message, wParam, lParam at
far entry). For the retained map its specification would be
`0x4f70a4@w[esp+12]|w[esp+10]|w[esp+8]|[esp+4]`; resolve anew before use.
A matching positive hit proves that entry with that tuple and moves the next
question to GetWindowLong's P. A zero leaves actual proc selection/execution
unresolved; it must not be called proof of a routing failure. No runtime was
performed here, no new input or repeated Enter is requested, and no turn-success
claim is made.
