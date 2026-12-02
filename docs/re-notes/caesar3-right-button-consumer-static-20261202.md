# Caesar III original right-button consumer, 2026-12-02

**The original city path cancels on a sampled right-button release edge.**
Queued `WM_RBUTTONDOWN/UP` maintain a held-state byte; the frame sampler derives
edges from that byte. The cancellation routine clears the selected construction
action before deciding whether an information panel should open. Dispatching
both messages between samples can lose the gesture. That is a static mechanism,
not proof that it explains the latest retained red preview.

This is Windows 98 emulator compatibility engineering: disassembly only learns
what the emulator must implement so original games run. No game, browser, replay,
build, download, box, timing, input variant, memory patch or forced call ran.
The known rejected diagnostic was not attempted or rerouted. Host-routing and
readme investigations were not repeated. Only this note is published; evidence
is `scratch/runs/20261202-caesar3-right-button-consumer-static/`.

## Identity and limits

Original installed `test/binaries/candidates/caesar-3-demo/installed/c3.exe`:
**1,343,488 bytes**, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
This matches [sources.md](../../sources.md), the installed-payload paragraph.
Image base is `0x400000`; every address below is an **original PE VA**, not a
WASM region base or a claim about a loaded module. No executable was modified.

The requested `caesar3.md` does not exist in this checkout. I read the established
[caesar3-demo.md](caesar3-demo.md), which both supplied notes link, along with
all other required documents and the actual `~/.codex/AGENTS.md`. Its unrelated
shared uncommitted additions were preserved and recorded in the relevant diff.
The latest [sidebar attempt](caesar3-sidebar-cancel-house-panel-20261202.md)
retained its red preview and established no house panel; that outcome remains
unchanged. This task did not inspect or contact the closed process.

Existing `pe-imports.js`, `disasm_fn.js`/`disasm.js`, and `xrefs.js` supplied the
static evidence. Xref byte scans are heuristic; the instruction boundaries and
switch table used here were checked explicitly. Exploratory listings with
mid-instruction prefixes were not used as proof. `excerpts.txt`, `ranges.json`,
`message-table.json`, `xrefs.json.txt`, `source-pins.json`, and `static-checks.json`
retain concise aligned excerpts, byte-range hashes, import identities and checks.
The bounded chain ends at the reset and information-entry decisions; other UI
consumers found by xref enumeration were not followed into their callees.

## Message → sampled state → release

1. Window procedure **`0x416266`** reads its message argument `[ebp+0xc]`.
   `0x416325–0x416359` bounds `msg-0x201` to 0..5 and dispatches through the six
   dwords at **`0x416ac1–0x416ad8`**. Thunk `0x402315 → 0x416266` has
   a literal-pointer xref at `0x4a82b4`; that heuristic hit is not treated as
   an aligned instruction or a direct call. The table maps:

   | Message | Body | Effect |
   |---|---|---|
   | `0x204` WM_RBUTTONDOWN | `0x416519–0x41652c` | OR byte `[0x580a06]` with **2** |
   | `0x205` WM_RBUTTONUP | `0x416508–0x416518` | AND byte `[0x580a06]` with **0xfd** |
   | `0x206` WM_RBUTTONDBLCLK | `0x41652d–0x416540` | OR byte `[0x580b84]` with **2** |

   Left-button bodies use bit 1. The game state mask is distinct from Win32's
   `MK_RBUTTON` value. These button bodies do not themselves cancel construction.

2. Frame sampler **`0x4a77be–0x4a7a9e`**, via thunk **`0x4022a7`**, calls
   imported `GetCursorPos` at `0x4a77c8` (`USER32` IAT slot `0x86a7b0`).
   `0x4a78ab–0x4a78b6` saves the previous sampled right-held byte in
   `[0x580a07]`. `0x4a793c–0x4a7998` clears current held/edge fields, reads
   `[0x580a06] & 2` at `0x4a796e–0x4a797d`, and sets **`[0x57eda1]=1`**
   if held. `0x4a7a45–0x4a7a93` compares previous and current right state:
   **`[0x580b21]` is the down edge; `[0x57ebb0]` is the up edge**.
   They are reset on each sampler call. `0x4a7a94` clears the double-click
   byte; this sampler does not read it to preserve an atomic ordinary click.

3. The city call sequence **`0x4a9d1c–0x4a9d45`** calls the sampler, then
   drawing/dispatch helpers, then **`0x401613 → 0x4aa9b7`** at `0x4a9d30`.
   Thus this is a frame consumer of message-maintained state. The original EXE's
   complete import list contains **no `GetAsyncKeyState`**. `GetCursorPos` supplies
   position here, not the right-button bit. This is not a universal exclusion of
   dynamically resolved APIs or other modes; none is needed in this chain.

## Construction cancellation decision

In **`0x4aa9b7–0x4acb3a`**, mode byte `[0x580b7c]==1` selects the city branch
at `0x4aaa6c–0x4aaa7c`. Earlier UI helpers can return before the common action
block at `0x4aada1`. Within that block, left press, left held and left release
have priority (`0x4aadb0–0x4aadf0`). The decisive right path is:

```text
004aadf3  mov al, [0x57eda1]       ; sampled right held
004aadfa  jz 0x4aae11
004aadfc  cmp dword [0x5287d4], 0
004aae05  mov dword [0x5287d8], 1  ; only when preceding field != 0
          ... exit this action block
004aae13  mov cl, [0x57ebb0]       ; sampled right release
004aae1b  jz 0x4aae36              ; no release: no cancellation here
004aae1d  cmp dword [0x5287d4], 0
004aae24  jz 0x4aae28              ; nonzero skips reset/information path
004aae28  call 0x401753            ; thunk → 0x408230
004aae2d  test eax, eax
004aae2f  jnz 0x4aae36             ; cancellation consumed it
004aae31  call 0x401898            ; thunk → 0x4b6e60, information path
```

The reset **`0x408230–0x4082b2`** returns
`([0x580b7c] != 1 || [0x8689f8] != 0)` using the entry values. It always sets
mode to 1, clears dword **`[0x8689f8]`** and **`[0x868a68]`**, clears four
coordinate/drag dwords (`0x868a2c`, `0x8689e0`, `0x868a28`, `0x8689dc`), and
sets redraw byte `[0x580edc]=1`. In this mode-1 caller, a nonzero selected action
therefore consumes the release as cancellation. If it was already zero,
`0x4b6e60` is reached; its `0x4b6e66–0x4b6e85` entry guards reject a zero
map-target field `[0x7516ac]` or `[0x8689f4]==1`. The accepted entry sets mode
9 at `0x4b6ec4` and then reads the target's map/building data. The full panel
classification was deliberately not followed. No current dwelling or occupants
are established by those static instructions.

The selected-action/drag interpretation is inferred from this reset, its
adjacent original routines' use of map coordinates and action-dependent
construction calls (`0x4082b3–0x40851c`), and its position before the map information path. The exact
house action enum and meanings of `[0x5287d4]` / `[0x8689f4]` are not needed for
the branch proof and are **not assigned names here**. A red marker does not tell
us their live values. The reset itself has no cursor-region requirement; the
caller has earlier mode/UI gates. This does not prove that every sidebar point
reaches it.

## Remaining uncertainty and one supported next diagnostic

If down and up are dispatched before one sampler call, `[0x580a06]` can be back
to zero while previous and current sampled right states both remain zero.
No right release edge is then generated. Conversely, observing a sampled held
state followed by a sampled released state generates the release needed here.
The retained ordinary sidebar command ACKs do not establish either sequence.
No live flags, guest message order, sampled edge, reset invocation, or emulator
defect were measured by this static task. No polling/hold fix follows from it.

A separately authorized fresh **read-only consumer diagnostic** now has concrete
support: at the already-earned city boundary, use the existing single-address
`--trace-at=exe+0x4aada1`, delayed by `--trace-at-start-batch=N`, with
`--trace-at-limit=8`. Dump only `0x580a06:2`, `0x580a07:1`, `0x57eda1:1`,
`0x580b21:1`, `0x57ebb0:1`, `0x580e14:1`, `0x57eadc:1`, `0x57eae8:1`,
`0x580b7c:1`, `0x5287d4:4`, and `0x8689f8:4` using `--trace-at-dump`.
Existing `--count` can observe the original down/up bodies (`exe+0x416519`,
`exe+0x416508`) and reset entry (`exe+0x408230`) without adding more trace
breakpoints. [Tracing documentation](../tracing.md) and current `test/run.js`
support these options. Resolve addresses against the actual loaded original
image before use. Bound the ordinary gesture/closure separately; do not send
variants or force calls. This proposal is **not executed**, does not revive a
closed route, and introduces no gameplay acceptance gate.

A counted down/up with no sampled edge would localize the missing observation;
a release edge plus nonzero action and zero gate reaching reset would support
actual cancellation. If the eight samples miss the event or the action block is
never reached, the diagnostic remains inconclusive; do not infer a fix or retry
blindly. The exact earlier gate and live message/sampler ordering would still
be unknown. No hittest work is part of this proposal.

Static SHA/size, switch targets and decisive instruction-byte checks passed.
No runtime test or build was appropriate to this documentation-only task. No
Boat box was created: ID/state/expiry/create/delete/stop receipt are all null.
