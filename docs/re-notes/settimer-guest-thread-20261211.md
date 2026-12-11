# SetTimer admission for guest window creators

The public Win32 handler admitted another guest thread's HWND directly to
`timer_set_id`. That helper intentionally selects the window creator as the
timer owner, so the call both reported success and could insert or overwrite
that creator's timer. The missing public admission check was the fault;
changing the helper's ownership policy would affect internal callers.

Before editing, checked Microsoft's [SetTimer reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-settimer):
the HWND must belong to the calling thread, failure returns zero, and successful
window timer cancellation uses the supplied ID. It does not specify a numeric
foreign-thread error. This repair makes no numeric GetLastError claim and does
not copy DestroyWindow's error. It changes no interval or clock policy.

`handle_SetTimer` now checks a non-NULL HWND for current local publication and
compares its nonzero creator metadata with `current_thread_id` before calling
the helper. Refusal returns zero through the ordinary stdcall result path,
before timer count, ID allocation, owner, callback, queue or clock side effects.
It uses the same authoritative local creator metadata as the public query
fixed in d4c76b998. It never writes window owners. NULL HWND bypasses this
check. A live local record with zero creator metadata retains the helper's
existing caller fallback; zero metadata is not evidence of a foreign creator.
A host-visible HWND absent from the local table is not admitted from the public
query's historical fallback 1. No cross-process timer protocol is introduced.

`test-settimer-foreign-thread.js` runs the whole canonical module without added
exports or replaced handlers. Two independently initialized guest threads share
memory and a real renderer registry, create their windows using public x86
CreateWindowExA calls, and query their creators through GetWindowThreadProcessId.
Same-thread ID-zero/explicit replacement and cancellation, NULL automatic/equal
explicit thread IDs, and a separate process's own window/thread timers establish
independent controls. Foreign insertion/replacement in both directions, invalid
and publicly retired handles, capacity, retained generated WM_TIMER/callback,
and synchronous clock reentry check admission and unchanged target state. A
separate process with a real host-visible window and no local creator proves
the unknown-metadata case without forcing owners.

The final public suite has 17 checks plus independent creation/thread controls.
On the original shipped module (SHA-256 `4ac39a63724478d6e898cefe9d82e8593771023aaecbe84963714b13b17597ad`),
3 checks pass and 14 fail. The fixed module passes all 17. The inherited
`.cjs` fixture's original 28 assertions are unchanged; it adds hint/retirement,
zero-owner and internal-helper seam coverage after independent runtime proof.
Its prior 9 PASS / 19 FAIL baseline was independently reproduced by Timer3060
on 0611bb602 with all nine dependency hashes unchanged; those logs were read
without modification. The final fixture passes all 28 assertions.

Three adjacent fixtures required maintenance. The capacity extraction imports a
lookup seam for its two existing caller-owned HWNDs and explicitly checks
compilation; all sixteen original behavioral assertions remain unchanged.
The pump fixture formerly expected a foreign replacement to delay the owner's
timer. After the independent public controls passed, its ignored SetTimer
result became an explicit zero assertion and its 2100-ms poll now expects the
original 100-ms timer. Its interval/clock constants, 2200-ms periodic delivery,
foreign KillTimer identity, and pending/callback assertions are unchanged.
The previously untracked invalid-HWND fixture also expected successful foreign
admission as an explicitly out-of-scope case. Its one stale assertion now
requires zero and unchanged timer/clock state; its invalid-HWND, NULL, capacity,
unknown-owner and internal-helper assertions remain intact.

`win16_SetTimer` is unchanged and still calls the public Win32 handler, then
narrows the result and restores the Pascal frame. Full-module public Win16
USER.10/12 capacity and modal TIMERPROC regressions verify actual bridge calls,
same-thread/NULL creation, replacement, failure results, callback routing and
stack/register cleanup. This is bridge regression evidence, not a claim about
an undocumented historical Win16 cross-task rule. The internal helper, pending
WM_TIMER behavior and capacity repair 424a6bb remain intact.

Evidence: `scratch/runs/settimer-guest-thread-20261211T3072/`. Initial new-harness
cleanup and renderer serialization errors are retained separately; the final
before/after uses the same corrected assertions. No games, captures, benchmark
boxes, Wine or Windows reference measurements were used.
