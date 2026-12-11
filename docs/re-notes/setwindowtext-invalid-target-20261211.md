# SetWindowText target admission (2026-12-11)

Win98 emulator guest title/control API compatibility only. No real input
capture, invalid text pointers, fuzzing, exploitation or Wine reference runs.

Microsoft's [SetWindowTextA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowtexta)
and [SetWindowTextW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowtextw)
contracts identify HWND as the window/control target, return zero on failure,
and describe WM_SETTEXT delivery for same-process windows. These current
references are contract guidance, not a measured Windows 98 VM trace. This
repair adds no LastError, cross-process or thread policy.

Both handlers previously rejected only NULL. Unknown and removed handles
returned success and reached the host caption recorder. A retired row could
also acquire a new title buffer while teardown still owned its slot. ANSI
now admits the target before reading text; Wide does so before scanning,
allocating or converting UTF-16. Admission follows the existing DestroyWindow
and DrawMenuBar pattern: exclude NULL/retired rows, accept live rows even with
zero WNDPROC, then accept existing renderer-only publications. Retired rows
cannot use their lingering renderer publication to bypass rejection. The
existing zero return and 12-byte stdcall cleanup are retained.

Only the two handler entry guards changed. Control dispatch, native child
synchronous callbacks, RichEdit reset, caption ownership, code-page conversion,
host publication and painting remain as before. In particular, the existing
top-level caption path updates USER/host storage directly rather than sending
a custom top-level WM_SETTEXT; this task neither redesigns that route nor
claims full callback parity for it. Custom/native children retain their
existing WM_SETTEXT routes and Wide-to-ANSI payload conversion.

`test/test-setwindowtext-invalid-target.js` uses the complete canonical module,
a generated PE, public loader-resolved exports and actual x86 CALL/RET,
registered WNDPROCs, a nested public call and guest continuations. All
non-NULL text inputs are valid allocated terminated ANSI/UTF-16 strings.
It checks NULL/unknown/real-destroyed targets, cached lookup, actual row reuse,
numeric HWND reuse, zero WNDPROC and renderer-only admission. A deletion
observer on the real host destroy tests retirement both before and after the
renderer publication disappears; it does not replace teardown or mark the
row retired itself. Rejections preserve title slots and bytes, window records,
paint flags, sibling captions, host caption maps and callback logs, without
host text/paint calls. Every public call checks BOOL where relevant, exact
ESP, nonvolatile registers, callback depth and the guest continuation.

Positive controls cover custom top-level/child, builtin top-level/child,
Button/Edit/Static, builtin RichEdit and a registered authored native
RichEdit20A guest-procedure fixture. Both APIs set/read/clear captions through
both GetWindowText encodings, including an independently specified Latin-1
character; changing caller storage afterwards proves retained ownership.
The small render host retains captions of issued/destroyed windows, so the
fixture checks that rejection adds no unissued cache rows and explicitly
releases its issued cache. Production cache eviction is outside this guard.

The optional `WINE_TEST_RICHED20=test/binaries/dlls/riched20.dll` path also
loads the authentic existing corpus DLL through the production loader and
executes its DllMain. It proves ctrl_class=0 and a WNDPROC inside that image,
tests both SetWindowText APIs, reads its actual document through WM_GETTEXT,
checks NULL clearing, destroys its windows and completes native DLL detach.
The DLL is ignored, SHA-256
`1c2508fb55ddc459d0327f2017471545c87420443391567094e768fb34032da1`,
recoverable from `https://berrry.wine/binaries/dlls/riched20.dll` (431133 bytes).
No corpus binary is committed or copied into the evidence archive.

Evidence: `scratch/runs/setwindowtext-invalid-target-20261211T3120/`.
All 157 baseline compiler inputs match main `3a865e8f00c3c5ab418341446d278143002bc09e`;
the paired module changes only these two handler source files. The unchanged
focused public test reports **34 PASS / 34 FAIL before, 68 PASS / 0 FAIL after**
with authentic RichEdit (254/256 public x86 calls respectively). Without the
optional DLL it reports 32/34 before and 66/0 after. Additional shared-build
coverage uses the separately pinned shipped module; concurrent popup/order
work is disclosed in its input hashes and diff, not attributed to this fix.

Node 24 locked full build passes. Thirteen focused suites pass: title lifetime,
Edit/Button/Static captions, shared text output, invalid/foreign DestroyWindow,
window timer retirement (including actual Win16 modal bridge), Win16 text
pointer conversion, Win16 class-info Edit, actual Win16 window positioning and
callbacks, RichEdit streaming, and dialog callback ownership. Three older
extraction tests remain unchanged failures: control-text duplication (8/40),
Edit ANSI source pages (0/5430), and Edit Unicode source pages (missing
`$g2w_slow` at compile). Fresh before/after builds of the first two extraction
modules are byte-identical; the third has the same compile failure. These
are disclosed failures, not waived or weakened assertions.

Initial native checks used the small authored-procedure stack and hit its
lower sentinel because authentic RichEdit uses a >8 KiB local frame. The
optional native phase now supplies a larger ordinary guest stack with the
same sentinel checks. Initial detach also lacked a nested FreeLibrary yield
service; the production unload service now handles that yield. Those closed
process logs are retained separately; the fresh native run passes. No Win16
bridge source, generic WM_SETTEXT routing, allocator or lifetime helper changes.
