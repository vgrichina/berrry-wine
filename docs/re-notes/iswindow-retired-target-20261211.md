# IsWindow retired target validity

Win98 emulator guest USER compatibility for original guest programs. This
task involves no real input, security research, game route or Windows oracle.

The primary [Microsoft IsWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindow)
returns nonzero for an existing window and zero otherwise. Its handle-reuse
warning also explains why a fresh lifetime using the same numeric HWND must
remain valid. This is a contract-based compatibility fix, not measured Win98
timing or undocumented LastError parity.

The public regression loads an authored PE into the whole production module,
resolves USER exports through GetProcAddress, and runs guest x86 thunks and real
WNDPROCs. A Proxy observes the real renderer registry deletion during public
DestroyWindow, before forwarding that deletion. At that point production
already reports the WND row retired, but host existence still reports true.
IsWindow incorrectly returned TRUE for both the destroying caller and a foreign
guest thread sharing the WND state. No retirement flag or window row is
fabricated. The original reports 115 passing and two failing assertions.

Only `handle_IsWindow` changes: its existing validity result is ANDed with the
negation of `wnd_lookup_retired`. The shared `window_handle_valid`, lifecycle
retirement point and bridge remain unchanged. Live WM_DESTROY and WM_NCDESTROY
callbacks continue to observe TRUE; the guard rejects only known retirement.
The candidate passes all 117 public assertions. Removing only this guard in the
canonical compiler closure yields a byte-identical original module and the
same two failures.

Controls include desktop 0x10000, independently public-valid renderer-only
windows, custom/builtin/zero-procedure windows, children/owned popups,
hidden/minimized/maximized windows, NULL/unknown/dead handles, WND slot reuse,
and new numeric-HWND generations. Actual guest SendMessage callbacks destroy
their target, query the old target, and optionally create and query a same-HWND
replacement before returning. Two production instances initialized as guest
threads share memory; separate guest memories also use the real ProcessDesktop
authority/client transport for foreign renderer-only existence. These are
deterministic reentry and two guest contexts in one OS process, not proof of an
arbitrary concurrent Windows race.

Every queried lifetime checks stdcall ESP, nonvolatiles, one guest continuation,
caller-frame canaries, callback depth, guest window/geometry/paint regions,
allocation counters, callback logs, renderer state and the complete imported
host-effect trace. The existing read-only host existence lookup remains eager,
including NULL and local windows. LastError retains a sentinel as existing
emulator behavior; the reference specifies no LastError policy for this API.

Actual generated NE guests exercise loader-relocated USER.47 far calls for six
mapped-live/hidden/NULL/small-unknown/FFFF/destroyed cases and call USER.47 from
real far WM_DESTROY/WM_NCDESTROY callbacks. Pascal SP cleanup, BX/SI/DI/BP and
result guards pass before and after the fix. Existing conversion masks the
argument to WORD, maps allocated narrow handles to DWORD handles, passes small
values through, sign-extends FFFF, and returns FALSE for a forgotten zero
mapping. Nonzero shared results are normalized to BOOL. These controls do not
claim parity for unmapped out-of-range conversion traps, a Win16 retirement
overlap race, or a new Win16 error policy.

Run `node test/test-iswindow-retired-target.js MODULE.wasm`, adding `--desktop`
or `--win16` for those controls. Node 24 locked builds and thirteen focused tests
cover lifetime/foreign-thread ownership, thread IDs, visibility, rectangles and
client admission, shared RECT/placement output, desktop ordering, timer
retirement, owned activation, and actual Win16/default positioning.

Evidence: `scratch/runs/iswindow-retired-target-fix-20261211T3292/`. It retains
module/compiler hashes, exact Git bases and binary patches, native-scope
receipts, baseline/candidate/disabled logs and focused results. One initial
fixture assertion compared unsigned FFFFFFFF to the import's signed -1; the
trace oracle was corrected without any production change. That failed scope
and the corrected baseline are both retained. Foreign MoveWindow/minmax work
is identified separately and excluded from this change.
