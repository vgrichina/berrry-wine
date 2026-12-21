# Nested public Win16 LineDDA callback continuation

Task10520, 2026-12-20. Functional emulated guest GDI callbacks only; no real
input/security, Wine, raster, original-game or invented Windows parity claim.
Read CLAUDE, concepts/build/lifecycle, agent workflow, callback ownership and
existing LineDDA/Win16 continuation implementations and tests.

## Ownership and reproduced failure

Initially owned only the new regression and this note. MDIDDE10516 explicitly
released ALL23 at09:14:44; adopted the entire group at09:15:27, then reread
source and reproduced RED again BEFORE production edits. Added one actual
callback review: ALL26 owned paths. Help12 and every other WIP untouched.
Base main: aec78a900e4a098c8d1aff74d17742e124d7c2e9.
Adopted09e SHA25657eddd8057e833136b4b224d9ddf13b930678bb69633fc56ceef89de48ac0632.

Authored public NE imports KERNEL51/52 and GDI100, exports two real FAR
PASCAL callbacks and uses the returned MakeProcInstance pointers. Sequential
short calls passed both modes. Actual nested records: outer[-3,7], then
inner[10,-5],[10,-4]. Inner caller resumed with correct full registers/six
selectors/ESP and event count, but outer caller never resumed. Original
fixture then trapped unreachable with ESP22bytes above entry. Nested zero
also trapped after only first outer point. Refined fixture counts return-site
entries and parks before a second consumption: actual nested resumption2,
expected1, in both modes. Opposite diagonal control fails at the same check.
These are observed guest return faults, not inference from shared globals.

Before modules normal/compat:
fc4b167a735cbdc599f99f67d74b5c31ea4081b2941a92e4354794637815dc99 /
106b2c1ebf44b328276a91ea7bc39ea12fe729d057122236358f3ce98bafe43a.

## Minimal fix and checks

Save precisely eleven DDA fields in44 invocation-owned task-stack bytes
before each callback; restore and release that record immediately after its
RETF8, before unchanged stepping/return logic. Fields: proc/data/ret/x/y/
dx/dy/sx/sy/err/left. No retained global pointer, heap owner, generic rollback,
exception catch, cancellation or retirement admission added. Zero-length
nested calls remain immediate; their caller's saved record survives.
Only two DDA state blocks change production. Removing exactly both restores
adopted09e byte-for-byte. Final09e SHA256:
c86220dc67ad11109525e06b7482e2a1cf68034d19ab8c72956e66616b748003.
Review anchors only win16_dda_enter; EIP target/write count unchanged and
general callback ownership remains pending. Census497 and mutation suite pass.

New discovered unit regression: test-win16-linedda-nested-callback.js.
Five literal short scenarios: sequential, nested, nested-zero, opposite
diagonals, vertical outer/horizontal inner. Both caller resumptions, exact
ordered points/count/excluded ends, distinct opaque DWORDs, full registers,
six selectors, exact callback BP/Pascal ESP and guards. At most8 records,
1024 one-block polls and90-second internal parent timeout; external bounds.
A duplicate-return guard parks before corrupting the stack again. Existing
void EAX0 is emulator policy, not historical unspecified-result parity.
Signed test retains all21 lines/54 callbacks and every semantic assertion;
exact BP shifts44bytes and same74-byte lower guard shifts from[-96,-22)
to[-140,-66), with initialization expanded. Signed note records that layout.

Final RAM modules normal/compat:
f6238726f3feb0cf06107147d6ea9cc37d65565a5ba53523bd2eabce8aca37cf /
2bd2c692cf8e8d2b5f91ba47431a4c251ddd3a0b3113193eb1c7cd0c4c954265.
All10 adopted NE suites, mixed Win32/Win16 message time and public MDI/DDE
pass BOTH. Callback process/thread retirement/reuse, NE current-position-ex,
deferred real far/nested/busy calls and GDI70/330 contexts at actual TIDs1/16
pass BOTH with original assertions (only RAM module/mode/async capture).
Pure JS actual loader retirement/cancellation18/18 pass (NO_NATIVE_RESULT).
Manifest/fragments/logicalAND/ESP/stubs/unique45thunks/noPython/scratchdeps/
syntax/scoped whitespace/tier discovery pass. Full tier collector3845files.
Final five-case run passes BOTH:10 short LineDDA calls,23 callbacks and30
public API calls per mode. Eleven fresh single-field restore omissions in
EACH mode (22 total) fail intended outer return/order/point/data/count checks.
Return omission re-enters nested caller twice; proc omission invokes wrong
exported callback; data omission changes opaque DWORD; every position/delta/
direction/error omission changes an outer literal point; count omission ends
after3 instead of5 records. No setup faults counted as semantic evidence.
One fifth-case run waiting for emulator slot2 was intentionally cancelled
before Node/guest startup (TERM143); fresh bounded slot3 run passed BOTH.
No failed runtime or stale endpoint was resumed.

## Publication and evidence limits

Known below1.5GB floor: RAM-focused/tiny text only; no capacity polling,
full build, game/media, run allocation, cleanup or reservation6531/6848 changes.
Required Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh is UNRUN;
focused tests use installed Node20.20.2 experimental return_call. ALL26 remain
UNCOMMITTED WIP. No commit/pull/push: required build and safe headroom precede
explicit-own-path commit and strictSSH pull --no-rebase --no-edit then push.
Conditional scratch/runs/win16-linedda-nested-callback-10520-20261220/result.json
not allocated; no fabricated result. No module written, thus no binary diff.
Exact Git binary diff and owned new-file patches retained in session with
inherited unchanged-file hashes and predecessor recovery chain10516/10504.
No source-tree snapshot, persistent module copy, worker, box, Python, Wine,
CPU lever, deployment or DESKTOP_APPS. Box ID/state/expiry/stop receipt: null.
Ordinary incorrect tool filenames were corrected; no automatic review rejection.
Every failed guest process exited before fresh investigation; no stale endpoint.
Telegram progress API accepted6891/6893; read status unknown. Inbox initially
empty; pending owner oracles not repeated. Final receipts appended below.

Final Telegram completion API accepted message6894; read status unknown.
All focused processes exited and emulator leases released. Own streaming
board watcher3407698/3407699 terminated and absence verified, as were the
cancelled admission processes. Conditional result.json absence verified.
No temporary files, persistent module copies, boxes or owned endpoints.
Release ALL26 and stop is recorded in the final board entry.
