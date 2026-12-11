# Desktop child relation and FindWindowEx ordering

Win98 emulator guest USER compatibility; no real user input, security research,
Wine reference execution, browser capture or Windows reference run.
Evidence: `scratch/runs/desktop-child-order-contract-fix-20261211T3340/`.

The repeated failures exposed actual resolver/metadata bugs plus one obsolete
fixture oracle. They were not resolved by sorting expectations from observations.

Microsoft's [GetWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
defines CHILD as the top direct child, FIRST/LAST as sibling extrema and
NEXT/PREV as adjacent siblings. Ownership is a separate relation. Its cmd6
contract selects an enabled owned popup or returns the target itself; visibility
is not a selection condition.
[GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
selects the top child of a supplied parent, or the global top window for NULL.
[FindWindowExA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-findwindowexa)
starts after a direct child in Z order, applies case-insensitive class/title
filters and excludes other descendants. These contracts justify literal child
chains after public TOP/BOTTOM/after-sibling insertions; they do not justify
using publication recency as child order.

`ProcessDesktop.rows()` mixed renderer `zOrder` for published children with
`wnd_z_get` for native controls. These are different scales. Both desktop
resolvers then prioritized authority publication `order`, so changed rank could
move a BOTTOM child to the front simply because its row was published later.
The ordinary host FindWindowEx resolver separately sorted published children by
renderer ranks, even though its unpublished native children already used WND
ranks. This failed at creation and handle reuse even without ProcessDesktop.

The correction is confined to child ranks and comparators:

- Publish each child's USER rank, retaining compositor ranks for top-level rows.
- Sort nonzero-parent desktop groups by rank; retain the exact existing
  publication-first global comparator for top-level groups.
- Sort local published children using their reconciled WND ranks, matching the
  native-child insertion anchors already used by the host find resolver.

The authority publication protocol, global order, owner fields, `rows.enabled`,
cmd6 branches, published `6eddb8dff` enabled-popup fix, GetWindow retirement
guard, GetTopWindow handler and parent/ancestor helpers are unchanged.

`test/test-desktop-child-order-contract.js` is the mandatory unit entry. It
loads the canonical module and obtains real public USER thunks from a PE.
Separate memories and two real ProcessDesktop clients use the actual socket /
Worker authority transport. Both clients query the first process's actual
children; private rank reads are diagnostics, never expected answers.
CreateWindowEx children, hidden/disabled siblings, dialog-resource native
controls without renderer surfaces and a rendered child share literal expected
chains. TOP/BOTTOM/explicit insertion, first/last/next/prev, find-after and
class/title/atom filters are checked. Owned popup, nested descendant, separate
parent and invalid-after controls exclude false matches. Destruction, slot and
numeric HWND reuse, title changes and remote-session retirement are exercised.

Global literals are established by public remote insertions above and below a
local root, then checked separately from child order. Hidden enabled popup cmd6
is checked from both clients. Queries preserve USER/renderer hierarchy, ranks,
focus, capture, input, foreground, heap statistics and existing LastError. Every
call checks bounded x86 return, exact ESP, EBX/EBP/ESI/EDI, stack guards and an
executed continuation exactly once. Queries also preserve their complete frame.

The two preexisting untracked `.cjs` fixtures were read and independently
checked against those public controls before promotion. Their 15 related and
14 find cases remain intact. Only the related fixture's NULL/phantom-desktop
cmd6 expected answer changes to zero: `6eddb8dff` requires an actual target row,
and neither alias has one. This is existing emulator compatibility policy, not
a Windows promise for a NULL input. No creation oracle or rank assertion in
either original fixture was weakened. The mandatory entry invokes both matrices.
Their extracted registry functions, controlled class/title/lifetime seams and
recording transport remain supplementary to the full-module public test.
Wide filters remain covered by the host seam; this build has no public
FindWindowExW thunk, so no public Unicode-thunk claim is made.
The existing enabled-popup model fixture also needs its missing `wnd_z_get`
getter now that child publication reads the production getter. Only that setup
line changes; all 68 enabled-popup model expectations remain untouched.

Initial reproduction was related **3 PASS / 12 FAIL**, find **3 PASS / 11 FAIL**.
After the desktop correction the unchanged related matrix became 14/1, find
14/0; the sole remaining related failure was the obsolete cmd6 alias oracle.
The initial public test independently exposed 202 failures. After the desktop
correction, 14 local FindWindowEx failures remained; correcting its child sort
removed them. The final expanded public test has **1,034 PASS / 0 FAIL**, plus
the retained **15 + 14** supplementary cases.

The final public assertions against the original Git JS runtime produce
**752 PASS / 282 FAIL** on the exact same module. Independent negative controls
restore one old behavior at a time: metadata 104 failures, desktop find
publication comparator 94, desktop relation publication comparator 144, local
host child comparator 14. A rank-only global comparator fails 24 assertions;
conflating owner and parent fails 99. These controls execute through temporary
module loading in the ignored evidence folder; they never edit the shared
production files or add test-only runtime switches.

Two new-fixture corrections are retained in the evidence: the first draft
requested an unavailable FindWindowExW thunk; the expanded draft confused
`ctrl_create_child` with the dialog loader and predicted the second template
item on top. Reading `dlg_load_impl` showed its explicit HWND_BOTTOM insertion,
which preserves first-item order. That new expectation was corrected and then
independently exercised with public native TOP/BOTTOM insertions. Neither was
an emulator regression.

Validation: two Node 24 `flock /tmp/wine-build.lock bash tools/build.sh` passes;
15 focused test entries pass after the enabled-popup model getter correction.
They cover actual two-process desktop transport, public child Z order, find,
owner/parent, retirement, enabled popup, activation, creation and Win16 positioning.
The retirement entries also run actual NE USER GetWindow (34 cases), GetParent
(14) and GetTopWindow (10). The final public candidate and original-JS control
were both rerun on the final module containing the separately owned Win16
SetMenu change, with the same 1,034/0 and 752/282 results respectively.

Reproduce the mandatory matrix with Node 24:
`node test/test-desktop-child-order-contract.js`. No tracked test reads run
evidence. The `.js` entry is automatically in the default unit tier.

No claim is made for native Windows parity beyond the documented navigation
contracts, public Unicode FindWindowEx, topmost-band changes, concurrent
cross-process creation under one shared foreign parent, game startup, pixels
or performance. Existing nearby tests cover guest Win16 navigation separately.
