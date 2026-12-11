# IsWindowUnicode across the emulated desktop

This repairs Win98 guest API compatibility and internal desktop transport.
The fixture uses ordinary public calls with allocated guest metadata; it does
not collect real input or target systems outside the emulator.

`handle_IsWindowUnicode` previously returned FALSE whenever the caller lacked
a local live WND row. A live Unicode window belonging to another process was
therefore indistinguishable from an unknown HWND. The owner itself returned
TRUE through the same public API.

The new test loads the full canonical module and generated PE imports into two
independent guest instances. Each attaches a real ProcessDesktop Worker/socket
client to the shared broker. The reader has no local WND row for the owner's
windows. RegisterClassA/W and CreateWindowExA/W establish the windows, and each
owner's public IsWindowUnicode result is checked against an explicit expected
encoding before the foreign result is checked. These are emulator contract
tests, not Windows VM observations.

The transport is deliberately narrow:

- `src/09a-handlers3-sync.wat` exports `wnd_lookup_unicode` as an alias of the
  unchanged retained `wnd_unicode_get` helper. Both host readers require a live
  owner row before reading it. The public handler uses existing local encoding
  for live rows, rejects NULL and known-retired local rows, and otherwise asks
  `get_window_info(hwnd, 9)`.
- `ProcessDesktop.rows()` publishes the Boolean `unicode` from that owner
  export after its existing live-row check. The attached foreign query returns
  TRUE only for a live published row with `unicode === true`.
- The same-renderer host query for selector 9 walks existing live owner
  contexts and live USER rows, including native windows without surfaces.

No class-name width or procedure address supplies window encoding. Selectors
6 (enabled), 7/8 (minmax), class registration, retained callback/subclass
encoding, conversion helpers, imports, publication timing, ordering, lifecycle,
snapshot policy, and desktop/unknown/renderer-only admission are preserved.
The existing invalid-target test now permits exactly the read-only selector 9
query for non-NULL handles with no live or retired local row. Its local,
retained-retired, mutation, ABI and inherited LastError controls remain; no
Windows 98 LastError parity is inferred.

Evidence is in the ignored run
`scratch/runs/iswindowunicode-desktop-fix-20261211T3404/`:

| Check | Result |
| --- | --- |
| Unchanged full module, final two-client matrix | 69 PASS / 12 FAIL, exclusively foreign Unicode |
| Repaired full module | 81 PASS / 0 FAIL |
| Original public handler restored, same-layout full module | 69 PASS / 12 FAIL |
| Selector 9 transport disabled | 69 PASS / 12 FAIL |
| Same-layout handler-disabled vs repaired module | ABI MATCH; only body 2738 differs |
| Focused suites | 12 PASS |
| Node 24.18.1 locked build | PASS |

The matrix covers hidden/visible registered windows, A/W native controls and
children, zero window procedures, Unicode class names, an ANSI registered atom
created through W and a W registered atom created through A, reverse-direction
queries, live WM_DESTROY/WM_NCDESTROY owner and foreign queries, the retained
retirement gap before surface deletion, opposite-encoding numeric HWND reuse,
process retirement, unknown/desktop/NULL/renderer-only policy and live native
USER rows without renderer surfaces. Query frames, continuation counts,
nonvolatile registers, stack guards and absence of window-state mutations are
checked too.

Focused suites cover the existing invalid-target matrix, A/W SendMessage text
conversion, Unicode stock controls, UnregisterClass, class-info atom/mapping,
desktop constructor retirement, public SetWindowLong/subclass lifetime and
IsWindowEnabled desktop behavior. Actual NE execution covers USER.404 class
queries (4 cases) and USER.135/136 Get/SetWindowLong behavior (15 cases). There is
no IsWindowUnicode Win16 bridge in this tree; none is invented by this test.

Two fixture issues are retained honestly in the run: the first zero-class
prototype failed during cleanup and was replaced by a genuine builtin window
with SetWindowLongA(GWL_WNDPROC, 0); an extra assertion incorrectly expected a
known-retired row to survive final removal and was removed. Neither is used as
a production failure verdict. An initial trace expectation also needed signed
i32 normalization for HWND -1. The original valid public failure was recorded
before any production edit.

Recovery uses Git plus the run's patches and compiler-input hashes. Native
supervision receipts record finite scopes and cleanup. No Boat box was created.
