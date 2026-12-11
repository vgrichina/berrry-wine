# SetMenu target lifetime admission

SetMenu entered alias lookup, dynamic/resource attachment, host publication,
nonclient layout and visibility/paint paths without validating its target.
Consequently NULL, unknown and destroyed HWNDs returned TRUE, and an explicitly
retired local row could receive a new menu while its renderer publication still
existed. The underlying table lookup intentionally treats HWND zero as a search
for an empty slot; finding such a slot does not establish a window lifetime.

Microsoft's [SetMenu contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setmenu)
requires a window handle, specifies zero on failure, and removes the current
menu for NULL HMENU. It replaces rather than destroys the previous menu and
redraws the window. The [window destruction description](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features#window-destruction)
states that destruction invalidates the handle;
[IsWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindow)
warns that numeric handles can later be recycled. These are documented contracts,
not measurements from Windows or Wine. No SetMenu-specific numeric error is
established here, so this fix leaves last-error behavior unchanged.

`handle_SetMenu` now rejects NULL or explicitly retired targets before any menu
work, otherwise admitting either a live local row (including zero WNDPROC) or
an authoritative live renderer publication. Absent local metadata alone is not
failure. The rejection writes BOOL zero and consumes the original twelve-byte
stdcall frame. Foreign guest-thread windows retain their existing attachment
behavior. No HMENU classification or allocation policy changes are included.

`test/test-setmenu-invalid-window.js` loads an authored resource-bearing PE into
the entire canonical source module and resolves public Win32 thunks through the
loader. Two ordinary initialized instances share guest memory and independently
create windows with real x86 WNDPROCs and distinct creator identities. Public
CreateMenu/AppendMenu and LoadMenu calls establish dynamic trees, untouched
resources and materialized detached aliases. Valid controls check original
command IDs, WAT bars, real host set_menu calls, renderer menu publication,
client-height changes and detach restoration. They include foreign-thread,
local-without-renderer/zero-WNDPROC and registered renderer-only lifetimes.

The invalid cases cover NULL, never-valid odd/even/negative HWNDs, a destroyed
handle whose actual slot has been reused, and an explicitly retired row with a
lingering publication. Live unrelated windows retain attached menus during
these checks. Snapshots compare window/menu tables, attached blob contents,
paint flags, guest notification counters, renderer state, host menu state and
canvas bytes; host wrappers separately observe menu/layout calls. Every public
call checks x86 return, exact stdcall cleanup, caller guard, nonvolatile
registers, guest thread identity and callback depth. A controlled host-destroy
reentry additionally exercises the real retirement boundary. This is a
sequential lifetime test, not a proof against concurrent destruction races.

The original compiled handler reproduced 5 PASS / 25 FAIL: all twenty-four
invalid menu/target combinations and retirement reentry wrongly succeeded.
The initial reentry fixture incorrectly expected the renderer publication to
survive *after* the real host destroy returned. That assertion was corrected
to the observed retired local row; a separate retired-with-publication case
still covers that stronger condition. A subsequent harness-only syntax error
occurred before module execution and was corrected. Neither change waived a
production assertion. The final suite additionally recreates the same numeric HWND as a new live
lifetime and verifies attachment/detachment. With that independent control it
passes all 31 cases / 173 public calls. Restoring only the original handler in
the full canonical compile reproduces the original module hash and yields
6 PASS / 25 FAIL with the final assertions.

The legacy `.cjs` fixture is supplementary: it compiles only extracted SetMenu
and registry/lifetime functions with explicit menu/host/layout seams. All 102
original assertions remain, with dependency wiring for the two real lifetime
queries and host publication query; three additional retirement/host controls
bring it to 105. Its routing keys are emulator compatibility observations, not
Windows acceptance of arbitrary menu handles. The public suite runs it only
after independent runtime controls pass.

Evidence: `scratch/runs/setmenu-invalid-window-20261211T3080/`. Baseline and
candidate logs identify module hashes; source recovery uses Git plus recorded
patches and compiler-input hashes. No game continuation, capture or performance
work was performed; Arcanum2928 and rejected actions remain untouched.
