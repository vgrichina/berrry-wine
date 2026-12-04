# Win16 BeginPaint destruction lifetime

Guest Windows 98 USER/GDI compatibility for original games. BeginPaint owns its
full HWND and canonical PAINTSTRUCT on its invocation stack across a real far
WM_ERASEBKGND callback. If that callback destroys the HWND, its narrow HWND/DC
numbers can already name a replacement window when the callback returns.

The released sixteen-line repair in `win16_beginpaint_finish` retires the
invocation's full DC, forgets that DC's temporary Win16 mapping, and returns
zero in both AX and PAINTSTRUCT16.hdc when the original full HWND is dead.
`win16_EndPaint` returns TRUE immediately for a zero or unmapped paint DC,
without flushing native children through a recycled HWND16. Live CS_OWNDC
mappings persist. The private-DC retirement dependency in `wnd_table_remove`
is already published in `3d89859a4`; this repair adds no second copy.
The continuation helpers and the modeless/focus/timer work are unchanged.

`test/test-win16-beginpaint-destroy-lifetime.cjs` promotes the authored NE paint
fixture from `20261204-win16-erase-destroy-lifetime/probe.cjs`. It uses relocated
USER/GDI far imports, real Pascal callbacks, DestroyWindow/CreateWindow, and
GDI.SetTextColor after a successful BeginPaint. The original eighteen paint
inspection cases and four uninterrupted destruction/replacement cases retain
their assertions: ordinary/private DCs, DX:AX results 0/7/0x10000, exact clips,
damage and replacement DC state, caller registers and stack, and DC occupancy.
Added observations count temporary mappings and capture EndPaint's DX:AX
return. One further authored case passes a retired, unmapped HDC16 to EndPaint
and checks TRUE with balanced stack. Inspection resumes only authored two-byte
loop checkpoints; the uninterrupted cases execute naturally through RETF.

The old probe's separate GetUpdateRect limitation case predates the published
far erase implementation and is deliberately absent. Its maintained
`test-win16-getupdaterect-erase-callback.cjs` suite covers the current behavior.
No paint expectation has been weakened.

Validation evidence: `scratch/runs/20261204-next-win16-beginpaint-lifetime-1759/`.
The original probe recorded 27 baseline failures and 567 candidate checks;
those historical counts include the obsolete query case. The promoted 23-case paint suite passes 622 checks on both canonical and
compatibility modules, and 622 checks using committed WAT plus only the two
lifetime hunks. The required locked build passes. Adjacent suite receipts and
compiler/module hashes are retained in this task's result. Scope is single-threaded,
ordinary windows and rectangular damage; no native Windows, framebuffer,
original-game or performance equivalence is claimed. No Wine or remote box.

Existing BeginPaint erase and Win16 WINDOWPOS/focus/modal paint checks pass,
alongside the published Win16 query suite (2676 checks) and original Win32
query suite (759 checks). Supplemental Win16 region compiles were interrupted
by the hard 6 GB disk guard before assertions and remain UNKNOWN. Earlier
build/test queue interruptions are retained; they are not passing results.
All finished scopes report no leaked tracked processes.
