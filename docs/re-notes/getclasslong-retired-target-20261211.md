# GetClassLongA/W known-retired HWND admission

This is Windows 98 emulator guest API compatibility, using normal public calls
and valid allocated guest metadata. No Windows VM reference, Wine, real input
collection, game investigation, external box or performance claim is involved.

`handle_GetClassLongA` forwarded HWND directly to `class_long_get`. During
`DestroyWindow`, an explicitly retired window can retain its class-slot row
and renderer publication until teardown finishes. Queries through public
GetClassLongA/W thunks then returned the retired window's class metadata.

The fix checks `wnd_lookup_retired` locally in `handle_GetClassLongA` and
returns zero for that state. All other HWNDs still follow the original helper.
GetClassLongW continues delegating unchanged. Shared helpers, registration,
class tables, procedure identities, encoding, extra-byte storage, destruction
timing and desktop/host-only/unknown-handle policies are unchanged. This does
not establish Windows 98 LastError parity; the test preserves the existing
emulator's inherited error value.

`test/test-getclasslong-retired-target.js` loads an authored PE into the whole
production module, resolves public USER32 exports and executes actual x86
calls with continuation, stdcall stack and nonvolatile-register checks. Public
RegisterClassA/W, CreateWindowExA/W, SetClassLongA/W and DestroyWindow establish
the metadata and lifetime. Queries at renderer deletion and class-retirement
publication observe real teardown, without direct window-table edits. Actual
x86 WM_DESTROY and WM_NCDESTROY callbacks still read live class metadata.

Coverage includes all nine currently implemented negative scalar fields,
class-extra LONG at offset zero, existing unsupported offset-four and HICONSM
answers, initial zero values, A/W class-procedure changes, live siblings sharing
class metadata, hidden/custom/Unicode windows, builtin STATIC/BUTTON with their
existing no-class-record answers, zero class and window procedures, reused rows
and a new generation of the same numeric HWND. Test-only allocation controls
force reuse; all windows are created and destroyed through public APIs.
Queries preserve class/window/lifetime/timer/message regions, heap state,
renderer/input state, callback logs, code canaries and complete query frames,
and make no host calls.

The generated NE additionally exercises actual relocated USER.131/132 far
Pascal calls, LONG DX:AX results, stack/register guards, shared class storage,
far procedure identity and live destruction callbacks. Win16 implements class
LONG access independently, rather than delegating to the changed A handler.
Its existing post-destruction mapped extra-byte answer remains unchanged and
is explicitly tested as an emulator policy, not historical Windows parity.
The first zero expectation exposed that independent boundary; its failed log
is retained and the Win16 implementation is outside this repair.

Evidence: `scratch/runs/getclasslong-retired-target-fix-20261211T3368/`.
The final identical public inputs produce 3,492 PASS / 156 FAIL on the original
module and 3,648 PASS / zero FAIL after the repair (2,752 public calls).
Disabling only the local admission condition restores the same 156 failures.
Both comparisons preserve the module ABI and differ in only code body 3551.
The repaired module also passes six actual NE cases. Initial fixture assumptions
about NULL empty-row metadata and builtin class registration were corrected to
existing behavior before the final comparison; their logs remain evidence.

Focused class-info A/W and EX shared-output, class-name shared-output,
registration/unregistration, class atom, common-control, Unicode and timer
lifetime tests pass. The Win16 class-info focused run initially refused changed
compiler inputs from concurrent work; the fresh run passes.
The older `test-class-info-mapping.cjs` fails its existing assertion that an
A registered-atom lookup should return FALSE; the same assertion fails with
the original GetClassLong handler restored in an in-memory full-module fixture.
That unrelated test and class lookup implementation are unchanged. Node 24
locked builds both pass; logs, negative controls and cleanup receipts are retained.
