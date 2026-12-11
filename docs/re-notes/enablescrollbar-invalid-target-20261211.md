# EnableScrollBar target admission (2026-12-11)

Guest Win98 window, scrollbar, paint and input compatibility only. No real
input capture, game binary changes, Windows VM reference or performance claim.

Microsoft's [EnableScrollBar contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enablescrollbar)
requires a window handle for SB_HORZ/VERT/BOTH and a scrollbar control handle
for SB_CTL. Arrow masks select the first and second arrows independently;
the result is FALSE for an error or an already satisfied request. That source
does not establish numeric Win98 LastError values or validation precedence.
The emulator's existing target-first 1400 and parameter/class 87 policy is
retained, without a new host-only fallback.

`wnd_table_find(0)` can return an unused row. A nonzero retired HWND can also
retain its row while the host publication is being removed. The shared core
now calls the existing `wnd_lookup_live` predicate before finding the slot,
checking arguments, changing arrow storage or scheduling repaint. This is a
six-line admission change; scrollbar state, rendering and lifetime machinery
are otherwise untouched. In particular FlashWindow/caption and SetSysColors
work stays with its respective owners.

`test/test-enablescrollbar-invalid-target.js` loads an authored PE into the
whole canonical module. GetProcAddress resolves the public APIs, real x86
stdcall calls execute guest continuations, and registered RET 16 procedures
record callbacks. Every EnableScrollBar invocation checks exact ESP, caller
frame, stack perimeters, nonvolatile registers and continuation count.

The suite covers NULL with empty, partial, full and emptied tables; unknown,
destroyed and reused HWNDs; visible, hidden, minimized, zero-sized,
zero-procedure, custom and builtin windows; both scrollbar control
orientations; independent arrow bits, repeated-state BOOL and invalid
bar/arrows/class ordering. Invalid calls retain all WND, retirement,
generation, scroll, arrow, paint and NC flag regions, callback logs, host
effects, sibling controls, input queue and published backing pixels.

A real guest callback destroys a target, creates a replacement in its actual
slot, rejects the old HWND and enables the replacement. A separate observer
reenters during production DestroyWindow's publication deletion, proving the
retired row still exists and is rejected before mutation. Numeric HWND reuse
gets a fresh generation and clean masks. These deterministic observations do
not claim a new concurrent lifetime guarantee. Public control mouse messages
prove disabled first arrows remain suppressed and enabled second arrows send
the parent line request followed by SB_ENDSCROLL; the parent owns position.

USER.482 ENABLESCROLLBAR exists only in ordinal-name metadata: there is no
implemented Win16 adapter calling this core. No bridge is added. Existing
Win16 scrollbar, window-position and actual NE paint/lifetime tests cover
adjacent shared behavior.

Evidence: `scratch/runs/enablescrollbar-invalid-target-20261211T3208/`.
Original and guard-disabled modules are byte-identical: 59 PASS / 28 FAIL.
Candidate and shipped modules: 87 PASS / 0 FAIL. All 157 compiler inputs agree;
adding only the layout custom section to the candidate exactly reproduces
the shipped module. Node 24 locked build and 15 focused entrypoints pass.
The additional `test-scrollbar-create-style-pages.cjs` extraction fixture
fails on unchanged original Git inputs: both probe modes produce exactly
the same module bytes before and after this change (1428 and 5056 failures,
respectively, in their existing 5120-case matrices). It excludes this core;
its failures are retained and not waived or repaired here. Focused receipts
are in `focused-results.json` and individual logs in that run. Early interaction
oracles incorrectly expected automatic position changes and omitted the
release notification; their failure logs are retained. One premature module
invocation failed ENOENT before guest execution and is also retained.
