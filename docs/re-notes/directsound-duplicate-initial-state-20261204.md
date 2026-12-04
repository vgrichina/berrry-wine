# DirectSound duplicate initial playback state, 2026-12-04

Run: `20261204-refill-directsound-duplicate-initial-state`.
This investigates the emulated Windows audio API for original game compatibility.
No production repair: an initial-state defect has not been demonstrated.

The existing `test/test-directsound-duplicate-sharing.js` covers public x86 COM
sample sharing, stopped duplicate status, independent cursors after explicit
seeks, live sample edits and original Release survival through the real
router/processor and recording mixer. `test/test-directsound-play-transitions.js`
also seeks duplicates before checking their cursor. Neither checks the initial
cursor before the first duplicate seek. The creation handler currently resets
the copied playback origin and flags; this investigation does not change it.

Microsoft's official [IDirectSound DuplicateSoundBuffer reference](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708944(v=vs.85))
documents shared sample memory, copied parameters and independently controlled
buffers. The official [IDirectSound8 reference](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee418041(v=vs.85))
gives the same general parameter-copy contract. Neither explicitly identifies
the initial play cursor or playing status. Interpreting that general wording
as either a copied playback cursor/status or an obligatory reset would add an
unestablished assumption. The [SetCurrentPosition reference](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708935(v=vs.85))
does explicitly define the next playback position after a seek.

The new public x86 fixture therefore records initial cursor/status without
asserting their native values. It asserts the documented sharing and independence
contract using explicit seeks. One 16-byte mono8 1 kHz source holds bytes
128..143. At a fixed clock it is duplicated while stopped at byte 4 and again
while playing non-looping at byte 4. Both emulator observations are duplicate
cursor 0, status 0; source remains cursor 4, status 0 or 1 respectively.
These observations are not proof of Windows behavior.

Editing byte 8 through the duplicate's public Lock/Unlock makes byte 201 visible
through the source's Lock. After explicitly seeking the duplicate to byte 8,
two deterministic milliseconds through the existing recording tap yield
duplicate bytes [201,137] and, in the playing-source case, source bytes [132,133].
Public cursors are then duplicate 10 and source 4/6, with independent status.
There is no new audio pump or timing benchmark.

Validation: new fixture PASS (65 public calls and stack/output guards); existing
duplicate suite PASS (2,775 checks), including its 42-call live-samples and
Release-survival case. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`
PASS. The evidence retains the tested module, relevant diff, compiler facts,
logs, owned new-file patches and finite supervisor receipt. The runtime module
SHA-256 is `f3c04931e3d132d511499b29de4867d03b288a898894b511c52bd7a361244827`.

To settle initial cursor/status, the owner needs to supply a real Windows VM
reference for a source explicitly positioned at byte 4, both stopped and
playing, querying the new duplicate before any seek or Play. No Wine reference
was used. Deferred 3D, position-output, MCI, host audio and worklet changes by
other workers remain untouched.
