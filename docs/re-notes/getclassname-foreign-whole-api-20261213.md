# GetClassNameA/W foreign guest windows and output authority

Win98 emulator compatibility, using authored guest windows and caller buffers.
No host window query, input capture, original game, browser, Wine reference,
snapshot, capture or performance run was used. Evidence is in
`scratch/runs/getclassname-foreign-whole-api-20261213T4756/`.

Two independently loaded 512 MiB processes share the actual renderer registry.
The new canonical `test/test-getclassname-foreign-whole-api.js` uses checked PE
loading and public RegisterClassA/W, GetClassInfoA, CreateWindowExA/W and
DestroyWindow imports. It does not publish HWND, creator or class records by
hand. Both processes exercise actual initialized TIDs 1–16 and authority rejoin;
a window is also created and destroyed by TID16. These are serialized guest
instances, not a simultaneous destruction/query race test.

The ordinary baseline passes. Foreign live metadata already preserves authored
class spelling, application atoms and superclass precedence. Two independent
failures required narrowly scoped repairs:

- GetClassNameW's initial terminator and conversion use two-byte scalar stores.
  A WCHAR spanning two adjacent live HEAP_SHARED allocations throws
  `ESHAREDHEAP_ACCESS`, even though both bytes are writable. API-private stores
  validate both bytes before storing either, then scatter them through shared
  authority. Ordinary and sparse output keep the existing scalar store; ACP
  decoding, scalar return counts and allocation-failure behavior remain intact.
- The host class getter returns a foreign renderer publication after USER has
  retired its actual owner lifetime. The exact getter boundary now checks that
  publication's existing process/lifetime/generation authority. Retired foreign
  queries follow the existing missing-foreign-window empty/NUL policy. They do
  not gain the local known-retired guard's untouched-buffer policy.

No global registry, layout, mapping, allocator, class registration, memory
primitive, text message or Win16 policy changed. The new shared-unit store
preflights both bytes so failed WCHAR writes retain the earlier unit-atomic
partial-error behavior. Six fresh process scopes check A/W first, middle and
terminator failures, LastError, output prefixes and the existing ABI state.

The compact matrix checks authored A/W registrations, ANSI extended characters,
stock USER/common controls, superclass, top-level/child/popup windows, class
atoms, same/other guest thread and process, desktop, NULL and invalid handles.
It covers direct, actual DIB, affine and nonaffine sparse output, physically
aliased pages with independent positive read/write controls, adjacent and
rounded shared allocations, caller buffers at equal VAs in different memories,
and cross-process shared output. Only fixture-owned PTEs are aliased, using the
generated region base; no foreign process PTE is changed. Complete allocation
and physical decoy guards, NUL, truncation/counts, stdcall frames, nonvolatile
registers, span release, metadata immutability and absence of text/WNDPROC calls
are checked. Actual teardown notification and renderer deletion boundaries are
observed for four class families, followed by public numeric HWND reuse.

Existing emulator limits are explicit, not repaired or presented as Windows
reference behavior: local registered-W metadata still reads its first narrow
byte (`WideClass…` returns `W`); foreign metadata uses the existing narrowed
publication. Local builtin spelling (`Button`) can differ from the authored
renderer spelling (`BUTTON`). NULL HWND retains the empty-slot first-class
fallback documented by the retired-target/Win16 notes. No missing foreign
window domain is added.

Validation:

- Complete canonical pass: 8,024 cases / 334,357 checks, plus six successful
  fresh terminal-error roles. Both processes use TIDs 1–16, with rejoin.
- Exact published baseline: 956 ordinary cases pass; mapped foreign W fails
  at the adjacent shared WCHAR. Exact old host getter with either module
  restores 32 retirement failures. Five targeted mutants fail independently:
  initial WCHAR store, conversion store, partial-unit preflight, return count,
  and suppression of live host metadata.
- Fourteen focused tests pass: controls, superclass, retained Win32/Win16 target,
  shared class names, class-info A/W/EX/atoms, unregister, native superclass,
  window/timer lifetime, Win16 class-info and shared authority.
- The retained sparse-output extraction test fails before execution on both
  candidate and published baseline: its fixture omits `$WND_LOOKUP_RETIRED`.
  It is unchanged. Earlier fixture attempts also had incorrect stock spelling,
  a different shared authority, terminal ESP and NULL-HWND expectations; their
  logs remain distinct from the qualified RED/GREEN evidence.
- Node 24 locked full build and the LoadPE caller gate pass. Final publication,
  CI authentication outcome, source pins and native PID closure are recorded
  in the run result. No external test box was created.
