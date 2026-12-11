# GetClassNameA/W known-retired HWND admission

This is Win98 emulator guest API compatibility work, using ordinary public
calls and allocated guest metadata. It is not a Windows/Wine reference run.
Evidence: `scratch/runs/getclassname-retired-target-fix-20261211T3372/`.

Both handlers could return a destroyed lifetime's class name after USER marked
its real window row retired, while registered/control metadata or the renderer
publication remained. Public RegisterClass/CreateWindowEx/DestroyWindow calls
reproduce this for custom, builtin, Unicode, zero-window-procedure and
superclassed controls. Nested public queries observe the actual class teardown
import and renderer deletion boundary; the fixture never edits window rows or
retirement flags. Authored x86 procedures query both APIs during WM_DESTROY and
WM_NCDESTROY, proving those earlier live notifications still return their names.

The fix adds only a local `wnd_lookup_retired` guard in each public handler,
after destination/capacity validation and before metadata lookup or host
fallback. It returns zero without writing the destination or LastError on this
new failure path. Failure-buffer retention and inherited LastError are emulator
choices; no Win98 LastError or failure-buffer parity is claimed. Shared class
helpers, registration, conversion, teardown, and Win16 sources are unchanged.
Desktop, renderer-only, absent-handle and NULL policies remain inherited.

`test/test-getclassname-retired-target.js` uses the full production module,
loader-resolved public exports and real x86 stdcall frames. Its literal byte
oracles cover class precedence, ANSI/UTF-16 output, negative/zero/one/exact/full
capacities, truncation/NUL, complete allocation guards, live hidden windows,
zero WNDPROC, slot reuse and numeric HWND reuse with a new generation. Output
destinations include actual HEAP_SHARED allocations and separately allocated
adjacent VirtualAlloc pages with nonadjacent backing, splitting a WCHAR across
the boundary. Query checks preserve class/window metadata, nonvolatile
registers, stack frames, guest continuations and span cleanup. Retired queries
also assert absence of host calls. All windows, heaps, mappings and fixture
allocations are cleaned up.

Final identical-input results:

- Original public module: 737 Win32 PASS / 252 FAIL; 11 Win16 PASS.
- Fixed module: 989 Win32 PASS / 0 FAIL; 11 Win16 PASS.
- Both guards disabled: the same 252 failures; ABI unchanged and exactly
  handler bodies 2455 (A) and 4504 (W) differ from the candidate.
- Wrong live-HWND guard: 681 failures, including live callbacks and Win16
  queries, demonstrating that successful live queries are independently checked.
- Twelve focused tests PASS: class-name controls, superclass, shared output,
  class-info shared and extended shared output, unregister-class,
  IsWindowUnicode invalid target, superclassed native control, invalid
  DestroyWindow, window timer retirement, Win16 class-info/edit and custom dialog
  classes. Node 24 locked `bash tools/build.sh` PASS; its code bodies and ABI
  exactly match the tested candidate (build layout custom metadata differs).

The generated NE executable exercises actual USER.57/41/58/53 relocations,
far callbacks, Pascal argument cleanup and register/buffer guards. Live,
truncated and subsequent-lifetime GetClassName calls pass. After DestroyWindow,
the narrow handle maps to NULL; existing empty-slot class metadata still returns
the old name. This is recorded as an inherited boundary, not a proof of correct
post-destruction Windows behavior or a repair to Win16 mapping. Likewise,
registered-W class metadata is currently interpreted as narrow by the shared
class-name helper (the fixture's `Café3372` reports `C`). That existing limitation
is retained explicitly; a separate ANSI `CaféAnsi3372` class checks extended
character widening without changing the helper or code-page behavior.

Initial fixture attempts and their failed logs are retained: the first used
overlapping message-log strides, assumed a desktop class name/CP1252 euro
mapping, and expected zero after the NE NULL mapping. A zero-class-procedure
CreateWindow attempt exposed an existing stack-cleanup limitation; the final
zero-window-procedure control uses public SetWindowLongA on a successfully
created real window. None of those issues was repaired or hidden by a runtime
change in this task. The qualified failure proof preceded both handler edits.
