# Wide window property names (2026-12-11)

`GetPropW`, `SetPropW` and `RemovePropW` passed their UTF-16 name pointers
directly to the ANSI handlers. A public registered `CreateWindowExA` followed
by `SetPropW(hwnd, L"Alpha.Key", 0x1234abcd)` and
`SetPropW(hwnd, L"Amber.Key", 0xfedc0123)` made both wide lookups return
`0xfedc0123`. ANSI `"A"` found that entry; the full ANSI names missed.
This is guest Win98 API compatibility work, without real input or OS hooks.

Microsoft documents [SetPropW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setpropw)
as adding or replacing the property identified by the string, or by a global
atom from `GlobalAddAtom`. [GetPropW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getpropw)
retrieves that value and [RemovePropW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-removepropw)
returns the removed value. These contracts supply the oracle, not a Wine or
Windows VM run. No historical LastError parity is asserted.

Only the three named W wrappers change. They use the existing
`atom_narrow_w`/`atom_narrow_free` pair around their ANSI delegates. Integer
atoms retain their original value and are never freed. A failed string-copy
allocation returns failure with the normal stdcall cleanup, without using
atom zero accidentally. `prop_key`, `prop_key_store`, ANSI handlers, global
atom helpers, registration, conversion and lifecycle code are unchanged,
including the previously published SetClassLong guard.

The existing atom conversion policy copies code units through U+00FF into
one byte and substitutes `?` above U+00FF, with its existing 512-unit bound.
The test checks Latin-1 `Café`, the supported substitution `Ω.Key`/`?.Key`,
empty names and a 255-character name. These boundary checks preserve current
emulator policy; they do not claim complete Unicode or empty-name Windows
parity. Existing atom case matching, private name copies, table capacity,
per-window scope and zero-valued data behavior remain intact.

`test/test-window-properties-wide.js` loads the full production source module,
loads an independent PE fixture, resolves actual public exports through
`GetProcAddress`, and executes x86 stdcall frames. Literal keys and data values
are independent of implementation hashes and atom numbers. It covers:

- Same-first-character keys, independent allocations, A/W crosscalls,
  case matching, real A/W `GlobalAddAtom` identifiers and removal isolation.
- Caller buffer mutation/freeing, normal memory, actual `HEAP_SHARED`, and
  every byte split of a UTF-16 key across nonadjacent physical pages. Key,
  shared allocation and complete sparse backing guards remain unchanged.
- Independent hidden custom, Unicode-class, builtin and zero-procedure
  windows; full-width values; zero data; 256 occupied property slots;
  replacement while full and reuse after removal.
- Real x86 `WM_DESTROY`/`WM_NCDESTROY` public Get/Set/Remove calls. The
  application removes its entry during NCDESTROY. Real destruction followed
  by normal slot reuse and an allocator-controlled numeric HWND reuse
  exercises new public windows, without manufacturing window records or
  broadening retired/unknown/desktop admission or automatic cleanup.
- A separate generated NE executable with loader-relocated USER.24/.25/.26,
  real USER.268 global atoms, registered classes, two created windows and
  live far destruction callbacks. Pascal SP, nonvolatile registers, AX
  values and output guards are checked. Win16 production code is unchanged.

Evidence: `scratch/runs/window-properties-wide-fix-20261211T3388/`.
The original canonical module is `e63609e579532b49ab9d4881c666681966158a844ab46a2507c0e4c864314d9f`;
the isolated candidate is `0867f11e2df295032b03bb468e13e145f169135629e6484aa57150d6eae401d4`.
Only three function bodies differ (4423, 4438, 4439); the module ABI matches.
The disabled variant restores exactly the original binary. The original
failure was recorded before editing production source. Final candidate:
752 public PE assertions and 17 actual NE cases pass, including both live
destruction messages on both architectures. Both final original and disabled
variants yield 680 PASS / 72 FAIL. The locked Node 24 build passes; its full
module also passes the public suite. Focused/build/publication receipts are
retained in the run.

All 13 focused tests pass: window-prop-atom, atom-table, win16-atoms-toolhelp,
class-info-atom, iswindowunicode-invalid-target, sendmessage-ansi-unicode-settext,
sendmessage-ansi-unicode-gettext, dialog-subclass-erase, edit-subclass-key-queue,
win16-destroy-notify, win16-modal-destroy-notify, setclasslong-retired-target and
setwindowlong-retired-target. The full public proof uses explicit retained
modules; focused tests use their existing canonical compilation paths against
the shared checkout, whose concurrent changes are recorded separately.

An initial baseline fixture left an ANSI replacement behind after testing
the broken W removal; two capacity assertions then failed for that residual
entry. Explicit public cleanup corrected the fixture before production
editing. The qualified original still failed 71 of 749 assertions, including
the independent alias proof. Subsequent 255-character coverage raises the
final suite to 752 assertions. The first locked build encountered another
worker's raw-region-literal gate failure; that owner corrected its files.
No foreign source or fixtures were edited by this task.

Recovery uses the recorded Git commit, exact owned patch/new-file patches,
compiler input hashes, module hashes and retained synthetic fixture builders.
No game files, captures, external boxes or public deployment are involved.
