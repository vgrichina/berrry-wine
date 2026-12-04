# DirectDraw NULL detach and reattach copy, 2026-12-04

Production remains read-only. This adds one public x86 COM sequence missing
from c744c0c41's A/B/A replacement coverage: A/NULL/the same A, with no
changes to source pixels, source rectangle, destination rectangle or clip list.
Existing surface-clipper/getclipper tests cover detach ownership through
internal harness calls; system-memory-blits detaches before color fill;
key-clip-sprites reseeds sources and changes clippers across a matrix.
None supplies this temporal unchanged-source copy with literal whole images.

Independent contracts:

- [SetClipper](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-setclipper):
  NULL removes the attachment and releases its reference; an attached clipper
  constrains Blt operations. Application references survive detachment.
- [Blt](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-blt):
  source and destination RECTs select the copy; right/bottom are exclusive.
  Equal dimensions avoid stretching. DDBLT_WAIT requests synchronous setup.
- [GetClipper](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-getclipper):
  a successful getter supplies a caller-owned reference; a detached surface
  reports DDERR_NOCLIPPERATTACHED. Clearing its failed output is the emulator's
  existing safety contract, separately checked from the documented HRESULT.
- Public COM stdcall calls preserve EBX/ESI/EDI/EBP and pop this plus arguments;
  published vtable slots and dispatch API identities are checked before calls.

The test reuses the bounded public invocation pattern of its predecessor,
without production exports or private clipper state injection. DirectDraw7
creates RGB32 system-memory surfaces using caller storage. calc.exe only
initializes the PE environment; its application is never run.

Sixteen distinct 4x4 source colors map to destination RECT [1,1,5,5] in a
7x6 surface. A's region is [0,0,3,3] union [4,3,7,6], so its intersections
are [1,1,3,3] union [4,3,5,5]. The literal A image contains six copied
pixels, with the original sampling anchor. The literal detached image
contains all sixteen source colors inside that RECT. Restored A repeats
the first literal image. All other destination cells retain the sentinel.
Resetting only destination pixels through public Lock between copies makes
both stale-clipped detach and stale-unclipped reattach observable.

Source storage, including every padding byte, is frozen before attachment.
Whole source images are checked before and after the sequence. Every
allocation has 16-byte guards; all row padding, RECT/RGNDATA inputs, code,
and unused stack remain intact. Lock compares every byte of its 124-byte
output and Unlock must preserve it. Each call checks bounded return, exact
ESP, nonvolatile registers and span-cursor cleanup. GetClipper checks the
original object identity on both attachments and the whole null output
after detach. Balanced public AddRef/Release probes distinguish attachment
ownership from the application's surviving reference in all three phases.
SetClipper itself must preserve destination storage.

Cleanup unlocks if needed, releases any getter reference, detaches the
current attachment, releases clipper, surfaces and DirectDraw to zero,
checks guards/span overflow and frees guest allocations.

Validation and publication are recorded in
`scratch/runs/20261204-refill-1450-directdraw-clipper-detach-copy/`.
Initial focused test: PASS, 44 public calls, three complete destination
images, two complete source images, ABI/guards/ownership/cleanup.
Module SHA-256:
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
No defect reproduced in this initial run. The required locked build scope
was terminated by its disk guard on its first sample: 5,998,305,280 bytes
free, below 6,000,000,000. Its log is empty, exit signal SIGTERM,
`leaked:false`; this establishes neither a build pass nor a compiler
failure. No retry, postbuild test, adjacent runtime or commit/publication
was attempted. Both owned files remain uncommitted persistent WIP.
The focused run completed before this event with `leaked:false` and sampled
minimum 6,128,844,800 bytes. Later disk recovery does not erase the floor
violation; the whole-task disk floor was not maintained.
The repository-wide evidence checker exceeded its bounded output buffer
(`ENOBUFS`); no global evidence-check pass is claimed. Task-local artifact
hashes and containment are recorded separately. Relevant diffs do not prove
complete provenance or exact reconstruction of the pre-existing module.

Scope: software system-memory RGB32, equal-size offscreen Blt only. No
Windows reference, browser presentation, other formats, scaling or game
acceptance. Foreign shared-tree WIP remains untouched. Module identity is
its observed hash, not an assertion of an atomic build of shared HEAD.
Relevant binary Git diffs and own file patches are retained; modules,
source trees and media are not copied. Disk enforcement is sampled with
the decimal 6,000,000,000-byte floor during native scopes; no continuous
free-space claim is made. Additional task storage stays below 8 MiB,
within the 80 MiB fleet reservation. No Boat box: ID, state, expiry,
creation and stop receipt are null.

Fresh completion attempt, 17:08 worker:
`scratch/runs/20261204-refill-1708-directdraw-clipper-detach-copy/`.
The released fixture and its independent literal whole-image oracle were
adopted byte-for-byte, with no duplicate test or expanded matrix. The fresh
mandatory `flock /tmp/wine-build.lock bash tools/build.sh` scope was stopped
by its sampled disk guard at 5,998,358,528 bytes free, below the required
6,000,000,000-byte floor. Only the waiting flock process was tracked; its
log is empty, exit signal SIGTERM, `leaked:false`. No build pass or compiler
failure is established. No fresh focused or adjacent test was reached, and
the prior 44-call pass remains historical evidence only. No retry, commit,
pull or push was attempted. Production remains read-only, foreign WIP is
preserved, and both files remain uncommitted WIP with ownership released.
The current task's disk floor was not maintained; later recovery would not
erase that event. No emulator slot was acquired and no Boat box was created
(ID, state, expiry and stop receipt null). Evidence contains Git identities,
relevant binary diffs, and the owned file patches, without source, module
or media copies. This attempt makes no performance or Windows-reference
claim.

Fresh completion, 17:20 worker:
`scratch/runs/20261204-refill-1720-directdraw-clipper-detach-copy/`.
The released fixture and independent literal whole-image oracle are
byte-identical (fixture SHA-256
`abfb38f44ac12920cb07755dc863ea4dc7074fdb4e6780c6422f3dadea71d182`).
No duplicate or matrix expansion was added. The mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` passed. Fresh focused runs
on the canonical and compatibility modules each passed 44 public calls,
three complete destination images, two source images, ownership, guards,
ABI and cleanup. The replacement-copy predecessor passed 36 public calls;
the existing surface-clipper and GetClipper-output tests also passed.
All six native scopes exited zero with `leaked:false`. Canonical module
SHA-256 was
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8`;
compiler input hashes matched before and after the runtime checks. This
identifies the observed shared-tree build, not an atomic clean-HEAD build.

The first validation controller stopped after the successful build because
it requested a nonexistent compatibility-module filename; no runtime had
started. A corrected run-local controller used the existing
`build/wine-assembly.compat.wasm` and completed the fresh runtime checks.
An initial broad Git-diff capture exceeded the default Node buffer; the
retained relevant diff uses explicit DirectDraw and harness paths instead.
The repository-wide evidence checker reports 176 foreign containment
errors; no global evidence-check pass is claimed. Historical disk stops
above remain historical. Production and foreign WIP remain untouched.
No performance, Windows-reference, browser or game acceptance is claimed.
No Boat box was created: ID, state, expiry and stop receipt are null.
