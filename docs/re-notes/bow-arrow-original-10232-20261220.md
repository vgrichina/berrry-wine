# Bow and Arrow shareware 1.1 — 2026-12-20

Original John Di Troia Windows 3.x game, copyright 1992–1996. Task
`BOWARROW-10232`; evidence `scratch/runs/bow-arrow-original-10232-20261220/`.
Guest input, API and binary-format inspection here serve Windows 98 emulator
compatibility. No Wine reference, guest patch, registration, configuration seed,
disassembly, custom module or source-tree copy was used.

## Original source and terms

No Bow and Arrow title/package was found in the targeted existing local media,
app registry or game notes. The [Classic DOS Games title record](https://classicdosgames.com/game/Bow_and_Arrow_-_In_Search_of_the_Greatest_Archer.html)
attributes the original to John Di Troia and identifies abridged shareware 1.0
and 1.1. The selected original is the single `BA110.ZIP` in the period
[Shareware Extravaganza 8, Disc 3, WINGAME1 directory](https://www.infania.net/misc1/shareware/Shareware%20Extravaganza%208%20%28Most%20Significant%20Bits%29%20%28Disc%203%29/WINGAME1/),
whose listing dates the package to October 1996. The
[direct ZIP](https://www.infania.net/misc1/shareware/Shareware%20Extravaganza%208%20%28Most%20Significant%20Bits%29%20%28Disc%203%29/WINGAME1/BA110.ZIP)
is 58,104 bytes; only that package was acquired, not a collection/disc image.

SHA-256: `7f4cb297d837232f29312f0e9be0ccc914a91743e32870486f1a7f8732044ce2`.
It has exactly two regular members, both retained unchanged:

| Member | Bytes | CRC32 | SHA-256 |
| --- | ---: | --- | --- |
| `B&ARROW.EXE` | 315216 | 93836f80 | `d7772eab8df8d305560a4dbd0b14188e5160f3271323f5add8f7c2650ff4814f` |
| `FILE_ID.DIZ` | 228 | b5e92a93 | `13f913376736ed9c085ee569364fd492ebc4f49eebed6bb412f06bf038dfa62b` |

All member names/types, lengths, CRCs and SHA-256s were checked; standard
`unzip -t` also passes. The complete extracted allocation is 323,584 bytes.
There is **no README/license document member**. The actual `FILE_ID.DIZ` was
read, as were the executable's embedded readable licence/help resources.
The original Exit dialog presents the same terms: this is the Shareware
Edition, freely copyable/distributable in its original unaltered form, with
additional features/levels reserved for the registered edition. Its separate
trial notice requests registration after a reasonable evaluation period.
No registered/full-unlocked edition was obtained, no registration was attempted,
and the Register button was not selected.

The acquisition helper initially estimated an expanded ceiling of 220,000
bytes and stopped at catalog inspection, before extraction. It was corrected
to a bounded 1 MiB catalog allowance; the second retrieval was retained as the
single archive. The actual expansion is 315,444 bytes. This was an own-helper
estimate error, not an emulator failure, disk-floor refusal or automatic review
rejection. The failure and complete inventory are retained in the run.

## First demonstrated blocker and implementation

Canonical ownership transferred explicitly from BERMUDA-10228 after its
`a8b8ae878` publication. Scope `ordinary-1` used the then-current passing module
`53bedb6ae8eb536270c62cd19060808d8c282b1eb476ad840efd00c741dc9611`.
All 163 compiler-input hashes matched the canonical facts. The first splash
click at batch 2200 reached **GDI.25 FLOODFILL**, return `0010:48f7`, and failed
fast at batch 2210. Native receipt: exit 1, no signal/termination/leaks. That
scope was closed; no stale endpoint was contacted afterward.

Win16 GDI ordinal 25 now adapts `FloodFill(HDC, signed X, signed Y, COLORREF)`
to the existing `ExtFloodFill` implementation with `FLOODFILLBORDER`. It uses
the selected brush, DC mapping and clipping, returns the Win16 BOOL, and
removes the 10-byte Pascal argument frame. No raster-core change or stub was
needed. This follows the [original Microsoft Windows 3 SDK FloodFill contract](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#floodfill)
and [Microsoft's FloodFill documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-floodfill).

`test/test-win16-floodfill.js` emits a small authored NE executable calling
public GDI ordinals. RED on the original module: unimplemented-call trap.
GREEN on the official build: exact GetPixel results for an enclosed multicolor
region, selected brush, translated negative logical seed, boundary/outside/
clipped/invalid-DC failure, unchanged pixels on failures, Pascal stack balance
and preservation of BX/BP/SI/DI/DS/ES. It is discovered in the unit tier.

Full Node v24.18.1 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
passes. Canonical tested module SHA-256:
`bba08eafd1d4035c3b49a5317e4443b4a3e146eac969af0083873b8167bb8272`.
Existing public Win32 border-fill and 1/2/4/8-bit surface-fill regressions pass
on that same module. All GREEN emulator tests used `native-supervise.cjs` and
weighted locks; receipts report exit 0 and no leaks.

## Player action and ordinary Exit

Fresh scope `ordinary-2`, new port 20333, used the current canonical module/JS,
the complete original two-member directory and ordinary defaults. The original
splash click now proceeds. Help → Quick Help documents right-click to load,
hold left to draw, release left to shoot. F2 starts a game; the introductory
scroll explicitly requests a double-click to continue to Level 1 Target Practice.

The retained `controls.jsonl` is the exact interactive route, including an
ordinary F2 restart after the first missed shot. The successful action is:

- Batch 5900: right-click `(300,150)` to load; step 50.
- Batch 5950: left down `(300,150)` to draw; step 300.
- Batch 6250: mouse move `(300,250)` while held; step 100, then 70, then 29.
- Batch 6449: left up `(300,150)`; step 3 shows arrow flight.
- Batch 6464: after another 12 steps, the first balloon bursts and Score is 40.
- By batch 6475, the same arrow bursts a second balloon and Score is 80.

Selected proof: `ordinary-2/aim-before-release.png`, `shot-flight.png`,
`target-consequence.png`, `file-menu.png` (the latter shows the second hit),
plus scheduled/dequeued input records in `stdout.log`. These show an ordinary
player action and attributable target/score consequences, not just animation.
No level completion, later-level coverage or archer walking is claimed.

The game captures the mouse during play, so clicking File during the range
still routes to its playfield. An ordinary F4 stops the game and updates High
Score to 80. One ctl invocation included `--alt`, but ctl does not interpret
that flag: the actual action was F4/Stop Game, as the guest visibly confirms.
Then File → Exit `(37,192)` opens the original shareware reminder. Clicking its
OK `(280,420)`, without Register, yields guest `[Exit] code=0` at batch 6646.
The outstanding step request sees a closed socket as the process exits; the
native terminal receipt proves exit 0, signal null, termination null, no leaks,
and no guard trigger. No host quit/termination was used. Scope is closed.

One remaining rendering defect is visible: Quick Help/new intro scroll text
can overlap the prior scroll's text. The range, balloon consequences and Exit
dialog render sufficiently for the demonstrated route. This task does not
claim full visual fidelity or browser validation. No LOCAL_CANDIDATE or
DESKTOP_APPS registration was added.

## Recovery

The sole original ZIP remains in the run; complete media remain at
`test/binaries/candidates/bow-arrow-original/`. For a fresh machine, download
the exact direct ZIP above, verify its byte length and SHA-256, validate safe
complete members and `unzip -t`, then extract both original members unchanged
into that directory. `recovery.json` records every file's metadata. Launch the
EXE directly: this package has no installer or setup instructions/program.

Use the official build and Node 24, then a fresh supervised/weighted-lock scope:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node test/run.js \
  --exe='test/binaries/candidates/bow-arrow-original/B&ARROW.EXE' \
  --vfs-include='**/*' --no-build --wasm=build/wine-assembly.wasm \
  --quiet-api --quiet-blocks --frozen --control=FRESH_PORT \
  --max-seconds=300 --max-batches=20000 --trace-input-dispatch
```

Keep the default service clock/CPU rate. In this game 100 batches can advance
about 20 guest seconds; use short steps to time shots. Initial route: step
2400, splash click `(310,240)`, step 200, Help/Quick Help if desired, F2 and the
requested double-click. The exact original successful route and all finite
supervision arguments are retained in scope metadata. The task-local launcher
has historical deadlines: do not reuse it without a fresh finite scope/port.

Git plus the retained runtime binary diffs and owned-file patches recover the
tested source; compiler input/JS hashes and module hash bind it. There are no
module copies or source-tree snapshots. Disk floor remained 1,504,194,304 bytes;
GREEN game receipt sampled minimum 1,508,589,568 bytes. No workers, boxes,
deployment or foreign cleanup; box ID/state/expiry/stop receipt are null.
Final `result.json` is written last after publication, reporting and release.
