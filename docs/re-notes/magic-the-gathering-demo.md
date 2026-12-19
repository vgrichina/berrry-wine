# Magic The Gathering — MicroProse Windows duel demo

The [demo](https://www.dosgamesarchive.com/file/magic-the-gathering/mtgdemo)
contains DEMO.EXE and DUEL.EXE. Keep the extracted game directory intact.

```sh
node tools/fetch-candidate-corpus.js --id=magic-the-gathering-demo
node test/test-cli-candidate-corpus.js --id=magic-the-gathering-demo
```

Run `20261217-disc-corpus` stopped at unimplemented SetClipboardViewer
during DEMO.EXE startup. Retest after clipboard viewer support lands.
Neither duels nor the retail Shandalar campaign have been verified.

## 2026-12-19 — GAME-9672 source repair, original unrun

Retained blocker: the startup record above names the missing public
`SetClipboardViewer` call. Authored PE32 regression
`test/test-clipboard-viewer-chain.js` reproduces the exact unimplemented API
trap on published main `12d01729a6`. The source repair implements
`SetClipboardViewer`, `GetClipboardViewer`, and `ChangeClipboardChain`,
with a shared viewer head and application-owned forwarding links. Changed
clipboard transactions notify the head on close, after releasing the open
transaction so a guest viewer can read the contents. This implements the
emulated Win98 guest API; it never accesses the host clipboard.

The authored test passes 33 public x86 calls in normal and compatibility
compilation, covering initial notification, predecessor return, guest
forwarding, interior/head removal, invalid HWND, read-only close, changed
close, callback reentry, and stdcall/register/stack guards. The API table,
generated dispatch/hash freshness, handler ESP, callback census, fragment,
scratch-dependency and unit-discovery checks pass against Git plus owned
source. Open-state, text-copy, format-replacement and sequence-number
neighbor tests pass. Both notification-suppression and incorrect-predecessor
mutations fail the new public regression as intended. Existing EnumClipboardFormats instrumentation fails identically
on baseline and repaired source: its 9,296-byte string pool exceeds the
9,280-byte declaration. No unrelated region edit was made.

**Uncommitted source WIP, not a published compatibility result.** The
required locked full build was not attempted: 1,503,551,488 free bytes left
only 3,551,488 bytes above the owner's 1.5 GB floor, less than the existing
3,724,401-byte facts temporary alone. No code commit or push was made.
A strict normal pull passed before handing Git object maintenance to
HEADROOM-9680. The original candidate directory is absent; no download,
installation, runtime, duel, menu or Shandalar advancement is claimed.

Evidence and recovery: `scratch/runs/source-first-game-blocker-9672-20261219/`
contains pinned-source RED/GREEN logs, focused checks, owned patches and
final result metadata. Resume by adopting the uncommitted owned paths,
running the required full build and focused tests with sufficient capacity,
and publishing before an original-game retest. API contracts:
[SetClipboardViewer](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setclipboardviewer),
[ChangeClipboardChain](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-changeclipboardchain),
and [WM_DRAWCLIPBOARD](https://learn.microsoft.com/en-us/windows/win32/dataxchg/wm-drawclipboard).

## 2026-12-19 — GAME-9696 retained viewer repair completed

Adopted GAME-9672's six owned paths against `12d01729a6`, preserving its
clipboard implementation and all foreign WIP. The three APIs remain appended
at IDs 5051–5053; both generators were run. The viewer head uses the existing
shared clipboard state; forwarding links belong to guest window procedures.
Interior removal delivers WM_CHANGECBCHAIN and returns the guest result;
head removal replaces the head. SetClipboardViewer captures its predecessor
before the initial synchronous WM_DRAWCLIPBOARD, so reentrant removal cannot
change its return value. CloseClipboard releases its transaction before
notifying and leaves a new transaction opened by a viewer intact. Read-only
and failed closes send no notification. These APIs implement only emulated
Windows 98 guest clipboard/messages, with no host clipboard or input access.

The expanded regression passes **51 top-level public x86 API calls each in
the actual canonical normal and compatibility modules**. Additional assertions
check published text reads from the viewer, preserved clipboard ownership,
full-width chain callback results, a callback retaining an open transaction,
WM_DESTROY unlinking while the HWND is live, and rejected dead-window
registration. Applications must remove themselves during destruction;
USER does not invent or repair their private forwarding links. Existing ABI,
forwarding, removal and reentry assertions remain enforced.

The full `flock /tmp/wine-build.lock bash tools/build.sh` passed with Git plus
owned inputs, excluding foreign WIP. `WINE_SKIP_COMBINED_WAT=1` suppressed only
the optional text artifact; all build gates and both actual module compiles
ran. Observed free-space minimum was 1,524,867,072 bytes. Open-state, text-copy,
format-replacement and sequence-number neighbor suites passed in normal and
compatibility compilation. The exact baseline still traps on
SetClipboardViewer, and suppressing changed-close notification or returning
the wrong predecessor fails the regression. EnumClipboardFormats remains
visibly failing on both baseline and candidate: its instrumented string pool
is 9,296 bytes against 9,280 declared; no region, ratchet or gate was weakened.

Original Magic remains **UNRUN: media absent**. No download, installation,
menu, duel, Shandalar or gameplay advancement is claimed. Publication of this
API repair does not depend on obtaining the game. Evidence, exact owned
patches, build/module identities and recovery commands:
`scratch/runs/guest-clipboard-viewer-finish-9696-20261219/`.
