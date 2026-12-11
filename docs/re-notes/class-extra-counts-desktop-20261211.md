# GetClassLong named-field desktop batch

This is internal Windows 98 guest API compatibility. Public synthetic PE calls
use allocated guest metadata; there is no real input collection, external target,
Wine reference, guest memory patch, or Windows VM parity claim.

The dormant extra-count change from interrupted worker 3476 was adopted and
completed here. Its original 844 PASS / 272 FAIL result was not candidate
validation or publication. This pass audits every implemented named getter.

| Index | Field | Local and foreign behavior covered |
| --- | --- | --- |
| -26 | STYLE | Existing class-style transport 22 preserved |
| -24 | WNDPROC | Existing local class procedure; foreign zero policy preserved |
| -20 | CBCLSEXTRA | Registered byte count, new selector 30 |
| -18 | CBWNDEXTRA | Registered byte count, new selector 29 |
| -16 | HMODULE | Registration module bits, new selector 32 |
| -14 | HICON | Existing opaque icon transport 27 preserved |
| -12 | HCURSOR | Existing opaque cursor transport 26 preserved |
| -10 | HBRBACKGROUND | Existing opaque brush transport 25 preserved |
| -8 | MENUNAME | Existing local resource value; foreign zero policy preserved |
| -32 | ATOM | Unsupported getter remains zero, despite nonzero registration atom |
| -34 | HICONSM | Unsupported getter remains zero |

Microsoft's [GetClassLong reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclasslonga)
identifies reservation sizes and the module that registered the class. The
existing owner helper implements those fields, but a foreign HWND has no local
class slot. The original handler therefore returned zero. The inherited count
fix repaired -18/-20; the batch independently demonstrated the same fault for
-16 using RegisterClassA/W constants and owner GetClassInfoA/W controls.

Only those three scalar fields gain transport. Same-renderer lookup requires
an active lifetime and live USER owner. ProcessDesktop publishes the class's
counts and module from its unchanged class helper, independent of surfaces and
the window's hInstance. Local, NULL, known-retired, missing and host-only paths
keep their existing policies. No setters, arbitrary extra storage, registration,
class architecture, Win16 bridge or foreign procedure/menu contract is extended.

`test/test-class-extra-counts-desktop.js` now exercises the whole named-field
batch through literal public x86 A/W queries in two independent Worker/socket
clients and two shared-renderer clients. Registration and GetClassInfo supply
independent controls. Hidden/visible ANSI/Unicode classes, builtin STATIC,
zero fields, siblings, zero window procedures, differing creation-instance and
class-module values, surface absence, reverse queries, live WM_DESTROY and
WM_NCDESTROY callbacks, retirement gaps, process retirement and numeric reuse
are covered. Query state hashes, inherited LastError, code/stack canaries,
nonvolatile registers, continuations and exact host selectors are retained.
The lifetime and three existing desktop fixtures change only their exact
host-query expectations for selectors 29/30/32. Their value, state, lifetime
and unsupported-field checks remain in place.

Evidence: `scratch/runs/getclasslong-foreign-api-batch-fix-20261211T3512/`.
The final original public baseline reports 5,640 PASS / 577 FAIL: 136 foreign
value failures for each new field and 169 missing-selector assertions. The
inherited count candidate has 136 module-value failures; all its other named
field values pass. The completed candidate passes all 6,217 checks. Disabling
only transport 29, 30 or 32 independently produces 136 failures for that field,
with every other field passing. Original and candidate ABIs match and only the
named GetClassLong handler body differs. The Node 24 locked build passes and
matches every candidate ABI section and function body.

Earlier fixture mistakes are retained: NULL helper policy and process-retirement
oracles, plus an unsupported SetWindowLong instance-mutation assumption. The
final instance control uses CreateWindowEx's supported hInstance argument.
Initial source-hash recording encoded compiler text incorrectly; raw Git input
recovery manifests supersede those hashes. Module SHA-256 values were correct.

The first legacy style run failed its obsolete exact-selector list and closed
without leaks. That failed scope is retained; fresh style, background and visual
runs use corrected selector lists. No value oracle was weakened.

Nine focused suites pass: GetClassLong lifetime (3,648 PE checks and six actual
Win16 USER.131 cases), SetClassLong lifetime (3,727 PE checks and 14 actual
USER.132 cases), class-info registration (3,808 PE checks and four actual
USER.404 cases), class style, background, visual handles, Unicode invalid
targets, UnregisterClass and window-timer retirement. A second Node 24 locked
full build passes on integrated main after the unrelated upstream toyvm merge.
The load-PE caller gate also passes.
