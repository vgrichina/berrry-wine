# Win16 USER77 OffsetRect signed offsets

Task10552, 2026-12-20. Guest emulator API correctness only; no real input,
security work, game assets, raster, Wine or Windows-reference run.
Explicit ADOPT ALL28 from SCROLL10532 FINAL09:35:56 preceded production edit:
09e, every predecessor test/note, nested LineDDA's 44-byte invocation frame
and actual review, and distinct MDI/DDE slot. All27 inherited nonproduction
files remain unchanged. LegacyScrollFIX10544's two files are read-only and
unadopted; Alien10548's apps group and all other foreign WIP are unadopted.

## Primary contract and actual RED

Microsoft [Windows 3.0 SDK vol1, OffsetRect and rectangle coordinates](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#offsetrect)
defines a void operation adding signed int X/Y to both corners. Inputs must
avoid coordinates outside -32768..32767. [Vol2, data types and RECT](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16 and RECT as four ints. There is no CW_USEDEFAULT offset.
All primary input/output shapes have ordered edges, dimensions<=32767, and
mathematically representable results. No invalid-pointer behavior is inferred.

Before own production edit, actual full-source RAM modules were:
normal ab3f0b8562f4a236fbf4468c3a2fbc07a06c6c572311eb5684042c130eb5548b;
compat 1b900dd9364f85b64d05b4f53408739ff90102412fe1394582b8ae8172377e71.
Ordinary public NE USER77 [-9,-7,11,13]+(3,-5) passed first in BOTH modes.
Then [32760,10,32767,20]+(-32768,0) remained unchanged: actual eight bytes
f87f0a00ff7f1400, expected literal f8ff0a00ffff1400 = [-8,10,-1,20].
Y analogue [10,32760,20,32767]+(0,-32768) gave 0a00f87f1400ff7f,
expected 0a00f8ff1400ffff = [10,-8,20,-1]. Both actual far Pascal calls
returned correctly; this is a public RECT-byte defect, not an internal-only
argument observation. Collected baseline stops after those probes, before
composition can consume an incorrect result.

## Scope and regression

ONLY TWO production call targets change: x/y in win16_OffsetRect use
win16_short rather than win16_coord. Reversing precisely these two restores
adopted09e SHA256 3a6d2d35b583fdfcb094d079ea1049262c6b67f691a3fa80ac7a43e561334cd9.
Candidate09e SHA256 d38fafa9ceffacd8a2abdcf3e48581642514afcbb78525ada803d37bbeaa7d70.
The global creation helper, shared RECT getter/setter, edge/wrap policy,
all other APIs and adopted DDA/MDI changes remain byte-identical.
An initial exploratory minimum-valued input edge also exposed the existing
RECT getter sentinel policy; that is preserved, outside this two-conversion
fix. Primary cases can produce minimum edges but do not feed such an edge
back into that existing getter. No broader signed-edge correctness is claimed.
Unsigned WORD offsets alias signed values after RECT narrowing; neither those
aliases nor composition here prove an unsigned-delegation difference, and
none is claimed. The meaningful negatives revert the sentinel conversion.

New discovered unit test test/test-win16-offsetrect-signed.js executes real
relocated NE USER77 imports, literal independent bytes, negative/positive,
minimum/maximum axes, zero, both axes, public-output composition, shape and
independent rectangle preservation. Far RECTs use offset0, odd1, last complete
span65528 in a real64KiB descriptor, and a separately allocated selector with
caller-DS/code decoys. Exact eight-byte writes, available perimeter guards,
unchanged Pascal argument words, caller continuation, full nonresult register
canaries, all six selectors and exact ESP/stack guards are checked. The void
SDK return is not assigned an invented contract. Public CW_USEDEFAULT window
creation/query still gives [20,20,500,341]. No pointer fuzzing or raster work.
Final test:18 offsets/23 public calls per mode.

Final RAM modules:
normal 07df7eb562a36b498f44eeee1d7653da7c0f7cdff8632e89fd3902d2ccdddff3;
compat cec7c9b2af19bd433703be8e8f6df604133bbb84e9bf218f5517e233e66878b1.
New test and ALL13 adopted public NE suites plus mixed Win32/Win16 message
time pass BOTH exact modules. Inherited assertions are unchanged, including
21 LineDDA lines/54 callbacks, all five nested cases and public MDI/DDE.
Each x/y reversion in EACH mode (four fresh RAM mutants) fails its intended
literal public RECT assertion after the ordinary control passes.
Some inherited JSON flags reflect orchestration argv, not module mode; the
explicit mode header and module hash identify the actual mode.

## Publication and evidence limits

Known below1.5GB floor: RAM-focused/tiny text only; no capacity polling,
full build, game/media, run allocation, cleanup or reservation6531-6848 changes.
Required Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh is UNRUN.
Focused tests use installed Node20.20.2 with experimental return_call.
ALL30 owned/adopted files remain UNCOMMITTED WIP; commit/pull/push UNRUN.
Safe headroom, required build and canonical focused checks must precede an
explicit-own-path commit and immediate strictSSH pull --no-rebase --no-edit
origin main then push. No canonical build/publication success is claimed.
Conditional scratch/runs/win16-offsetrect-signed-10552-20261220/result.json
is not allocated or fabricated. Exact tracked Git diff/new-file patches and
inherited unchanged hashes are retained in the session, with recovery chain
10532/10520/10516/10504. No persistent module write or binary diff exists.
No workers/boxes/Python/Wine/CPU levers/deployment/DESKTOP_APPS. Box ID/state/
expiry/stop receipt: null. All failed runtimes exited; no stale scope resumed.
An adoption-path regex initially truncated .json to .js (ordinary ENOENT);
corrected explicit ownership preceded edits. No automatic review rejection.
Pending Windows/CHIPEDIT requests were not repeated; initial inbox was empty.

Neighbor limits: normal public shared OffsetRect/InflateRect/SetRect/PtInRect/
IntersectRect/UnionRect pass unchanged. The additional SubtractRect neighbor
printed only the candidate module hash, then hit its external45s timeout
(ETIMEDOUT). Its child and parent exited; no assertion/runtime success or
regression diagnosis is claimed, and that failed process scope is closed.
No retry of SubtractRect. Fresh ordinary scopes run the remaining authorized
RECT/callback neighbors; no stale endpoint is used.

Validation: manifest162/fragments/logicalAND/handlerESP/silent-stub pins,
noPython/scratchdeps, syntax/scoped whitespace, test manifest/discovery3850
(new test in unit), callback census497 with mutation/review-chain and14
anchored producer controls, and45 unique Win16 thunk offsets pass. Exact
reversal of the two targets recovers the adopted source hash; all27 inherited
nonproduction hashes and both read-only legacy fixture10544 hashes match.
Real current-position-ex, callback PE/NE/process/thread retirement/reuse and
deferred actual far/nested/busy transactions pass BOTH modes unchanged.
A first require-only GDI70 neighbor invocation did not execute its main-guarded
run, so it receives NO runtime credit; explicit exported-run validation follows.
Full register canaries beyond the historical ABI test retained emulator
preservation policy, not measured historical Windows upper-register parity.

Final ordinary neighbors: BOTH modes pass six shared public RECT suites
(OffsetRect504, InflateRect504, SetRect/Empty128, PtInRect203,
IntersectRect168, UnionRect1152 queries), and read-only legacy scroll48/48.
Explicit exported-run GDI70 validation passes all four cases at each actual
TID1/16 in BOTH modes. Its orchestrator printed GDI70/330, but this fixture
imports GDI70 only; no GDI330 coverage is claimed. This corrects the label
without rerunning or altering the fixture or its assertions.

Supplementary RAM exports exercise unchanged coord/short conversion and RECT
field getter/setter bytes/perimeter guards in BOTH modes. Final helper check
uses valid7x20 RECT [-32768,-7,-32761,13] and pins the retained minimum-edge
getter sentinel, independently of the public primary proof. No production
helper export or helper policy changes.
Telegram completion sendMessage API accepted message6902; owner read status
UNKNOWN. All focused processes exited and emulator leases released; no own
watcher, endpoint, temporary file, persistent module or box remains. Conditional
run/result remain absent; recovery is retained in the session. Release ALL30
and STOP is recorded on the append-only board within25minutes.
Final tier collector3851 includes a peer-added test; this regression remains
in unit. Earlier3850 manifest and collector results are retained above.
