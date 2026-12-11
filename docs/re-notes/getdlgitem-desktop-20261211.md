# GetDlgItem on a live foreign parent

This is internal Win98 guest USER/desktop compatibility, using generated PE
imports, allocated guest windows and ordinary public API calls. It involves
no real input collection, external target, Wine reference or Windows VM parity
claim.

The original GetDlgItem searched only the caller's CONTROL_TABLE. Two real
Worker/socket desktop clients reproduced the fault: the owner created the
parent and custom/native children with literal IDs; owner GetDlgItem and
GetDlgCtrlID agreed with the independently published parent/controlId metadata,
while observer GetDlgItem returned zero. Shared-renderer modules reproduced it
too. The final public fixture records 630 PASS / 318 FAIL before the repair,
and 948 PASS / 0 FAIL for both the candidate and locked build.

The handler retains its NULL/known-retired parent rejection, local
ctrl_find_by_id selection and retired returned-child guard. Only an absent
local parent with no local match consults the new read-only
get_dialog_item(parent, full32bitID) host query. Local misses never consult it.
Unknown and renderer-only parents still produce zero; probing an absent
parent now makes one read-only host call. The old retired-target fixture
changes only that trace expectation, retaining its original value, mutation,
LastError and local duplicate-order assertions. No Win98 LastError parity is
inferred from those inherited observations.

Existing GW_CHILD/GW_HWNDNEXT relations and selector 11 were traced before the
repair. They identify children and full control IDs, but child z-order is not
the existing GetDlgItem duplicate-selection order. The exact query therefore
uses the parent owner's USER slot order. The shared-renderer host walks live
owner metadata; ProcessDesktop reads its already authoritative publication,
which preserves USER slot order. Native dialog controls without any renderer
surface participate. No publication, lifecycle, reparenting, enumeration,
class-registration or conversion code changes; ctrl_find_by_id is untouched.
One two-argument host import and its generated signature are added.

The public test covers A/W custom, builtin, hidden, visible, Unicode and
zero-procedure windows; zero, signed and full DWORD IDs; genuine ID changes;
duplicate IDs under different parents; slot selection despite child z-order
changes; owner versus parent and grandchild exclusion; both query directions;
child/parent destruction and numeric HWND reuse with new generations; retired
processes and retained renderer records; and native resource controls with no
surface. Genuine WM_DESTROY/WM_NCDESTROY callbacks query the foreign parent
while the child remains live. Parent callbacks separately preserve the existing
recursive-destruction behavior: the child has already been removed. Query
checks retain complete guest frames, nonvolatile registers, owner/caller
metadata and callback logs.

Restoring only the original handler, or disabling only the new child-ID
transport, restores all 318 foreign failures. The stable comparison compiles
one captured source closure twice with the new import retained in both:
ABI sections match and only GetDlgItem body 2462 differs. The locked artifact
has identical ordinary sections/code bodies; its extra wine-region-layout
custom section accounts for the byte difference. The initial original is
reconstructed byte-exactly from Git, verifying all 157 compiler inputs.

All fifteen focused regressions pass, including actual USER.91 NE calls (13 cases), ID and
GetDlgCtrlID/USER.277, WindowLong/USER.277, setters, desktop child order,
parent/owner selection, three-client process desktop, class mapping and
registration, Unicode validity, timer retirement and HWND lifetime. The Node
24.18.1 locked build passes. Evidence and exact results are retained in
scratch/runs/getdlgitem-desktop-fix-20261211T3420/; result.json is written last.

Early fixture scopes are retained honestly: the first assumed CreateWindowEx
native controls lacked surfaces, later replaced with actual dialog-template
controls; a reuse sequence needed its future HWND allocation range restored;
shared-renderer cleanup needed per-owner checks; a teardown hook preceded
retirement and moved to the real set_window_class(-2) boundary; a parent
callback expectation was corrected to existing child-first destruction; and
an unnecessary owner-side nested query met the harness's top-level depth
assertion and was removed. A command-runner argument error occurred before
guest startup. One queued three-lock scope was stopped before guest startup,
then the normal two-client matrix used any two available slots. An initial
staged-JS wrapper proof passed with
one slot because the runner did not recognize its filename; that result is
diagnostic only and was replaced by a passing, correctly reserved two-slot run.
All fifteen focused checks include the full 3,808-case class-info PE suite
and four actual USER.404 NE cases. Failed scopes
were closed before fresh runs, with no stale endpoint contact. No automatic
review rejection, frozen cleanup action or bench box occurred.
