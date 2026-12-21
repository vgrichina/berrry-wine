# Bermuda Syndrome original demo — 2026-12-20

Task: `BERMUDA-10228`, bounded 01:46–02:26 UTC. Inspection of the original
guest's installer, API use and input is solely for Windows 98 emulator
compatibility. No Wine reference run or guest disassembly is involved.

## Original-media lead

The [Joystick April 1996 cover-disc catalog](https://discmaster.textfiles.com/browse/22622)
attributes the disc to Hachette Presse and links its
[Internet Archive source](https://archive.org/details/Joystick_Magazine_-_Hors-Serie_Numero_08_CD_-_Avril_1996).
Its [Bermuda demo directory](https://discmaster.textfiles.com/browse/22622/cd2.iso/demos/bermuda)
contains the original `bermuda.zip` and the disc's `installe.bat`.
The [ZIP catalog](https://discmaster.textfiles.com/view/22622/cd2.iso/demos/bermuda/bermuda.zip)
reports 13,706,765 bytes and a 1996-03-24 date. The normally advertised
[single ZIP download](https://discmaster.textfiles.com/file/22622/cd2.iso/demos/bermuda/bermuda.zip)
returned HTTP 200 / Content-Length 13,706,765 to a HEAD request at 01:55 UTC.
No complete cover-disc image is required.

The [original disc installation instructions](https://discmaster.textfiles.com/view/22622/cd2.iso/demos/bermuda/installe.bat)
extract the ZIP with directory preservation into `C:\JOYDEMOS\BERMUDA`, then
run `INSTALL.EXE` under Windows. They mention 8 MB free on C: and Windows 95
or Windows 3.x. The catalog lists `INSTALL.EXE`, `BERMUDA.EXE`, two other root
data files and 21 asset directories. Summing display-rounded member listings
gives approximately 17,544,238 bytes across 260 files; this is **not** a CRC,
whole-archive hash or completeness proof. Those require acquisition.

No standalone README/license was visible in the catalog. All members must be
retained and any installer-presented terms read before proceeding. No inference
of redistribution permission is made. Do not substitute the modern engine
reimplementation, a full retail ISO, or a scene/unlocked package.

## Narrow source search

No local Bermuda-named media, `lib/apps.js` title or existing title note was
found. The P3 entry is in
`docs/win9x-compatibility-corpus-gaps-20261118.md`.

- [Apajalista's BERMUDM.ARJ record](https://www.apajalista.net/id?id=61342)
  describes a February 1996 seven-part demo, but its source/download fields are
  unavailable. [Its light-demo record](https://www.apajalista.net/id?id=61335)
  likewise lacks actual downloads.
- [Abandonware France's edition index](https://www.abandonware-france.org/ltf_abandon/ltf_jeu.php?fic=editions&id=401)
  corroborates contemporary demo distribution, including Joystick HS 8.
- DiscMaster's PC Player December 1995 directory also contains an original
  installer/assets. One HEAD of its generated-folder download returned HTTP
  418. That endpoint was not retried or bypassed. The selected Joystick ZIP is
  a separately advertised original file, found through the ordinary catalog.
- `cyxdown.free.fr/bs/` provides a later engine reimplementation requiring
  original game data. Retail/full-game and remake downloads were excluded.

## Recovery and run recipe

Preparation only until POPULOUS-10224 explicitly releases canonical
SOURCE/BUILD/MODULE/Git/RUNTIME and media timing on the board. Then reread the
board, claim only this demo's destination, and verify current canonical source
hashes against `build/watx-facts.json` and its module hash. No custom build,
source view, copied module, registry/config seed or direct game-payload bypass.

The original archive is retained at
`scratch/runs/bermuda-original-demo-10228-20261220/bermuda.zip`:

- SHA-256: `13ea47f92e2cea02c8d90ffe62ae1906bac30b4332c12c3b63edb8056bd9130d`
- Exact archive size: 13,706,765 bytes.
- 285 entries: 264 regular files, 21 directories; regular-file bytes: 18,793,707.
- Complete extracted allocation: 19,468,288 bytes.
- Complete original tree: `test/binaries/candidates/bermuda-original-demo/`.
- No README, license or other text-document member is present. Installer-presented
  terms remain uninspected because no guest was launched.

For recovery on a box with adequate disk space, obtain the single ZIP from the
advertised URL above, retain it unchanged, and verify the exact size/SHA-256.
Run `unzip -t ARCHIVE` before extraction. Validate every central-directory name
with `lib/zip-mount.js`'s `guestRelative`, reject path/type/encryption/casefold
collisions, then extract the entire archive with directory preservation. Compare
all 264 regular-file lengths, CRC32s and SHA-256s against the retained
`recovery.json`. The task-local `recover.cjs` performs these checks and ordinary
`unzip` extraction from the retained ZIP (requires a missing destination).

The first acquisition helper made an overly strict assumption that directory
entries must declare zero bytes. This ZIP declares 2048/4096 bytes for directory
entries whose compressed streams are empty; standard `unzip -t` passes all
285 entries. A second retrieval following that local harness error matched the
first whole-archive SHA exactly. Only one ZIP is retained. The corrected recovery
uses standard directory semantics and independently verifies every regular file;
no archive or game byte was changed. Both initial helper failures and the exact
catalog are retained. This is a recovery-helper issue, not a demonstrated emulator
or guest API failure.

After adequate capacity is available, the prepared ordinary installer launch is:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node scratch/runs/bermuda-original-demo-10228-20261220/launch.cjs installer
```

Its task-specific 02:24:30 UTC deadline must be set to a fresh finite scope before
later reuse. It runs original `INSTALL.EXE` at
`C:\JOYDEMOS\BERMUDA\INSTALL.EXE`, includes every asset and uses a writable overlay
only for real guest writes. It plans the build lock plus all three weighted
emulator slots, maintained `tools/native-supervise.cjs`, a finite cleanup deadline,
a 1,504,194,304-byte disk guard, current canonical JS/module and fresh port 20228.
No executable was launched directly around setup. No browser, snapshot, source
view, copied module, custom compile or settings/config/registry seed was used.

## Outcome

POPULOUS-10224 explicitly released all canonical/media ownership at 02:18:50 UTC.
The post-release source check at 02:20:02 matched all 163 canonical WAT inputs,
module SHA-256 `53bedb6ae8eb536270c62cd19060808d8c282b1eb476ad840efd00c741dc9611`,
and the unchanged foreign production diff. Git before this documentation change:
`3004ee62478ec0e1fbe904d587fa5dd0a8a90adb`; Node v24.18.1.

Acquisition and complete recovery passed. The one actual installer preflight at
02:21:56 refused startup: **1,516,322,816 bytes available; 1,537,133,228 required;
shortfall 20,810,412 bytes**. RAM passed (5,367,560 KiB versus 2,621,440 required).
The requirement includes the unchanged 1,504,194,304-byte floor, 19,468,288 bytes
for a complete installed original tree, 8 MiB bounded logs, 2 MiB captures/metadata,
and 2,984,876 bytes for atomic-file transient storage (twice the largest member).

Exact missing prerequisite: at least 20,810,412 additional bytes of free disk at
that measured source state, while retaining this complete media and all protected
foreign files, before a fresh ordinary installer scope. No threshold reduction,
foreign cleanup, reservation change, retry, guest, server or endpoint followed the
refusal. No supervisor/runtime scope was started, so no native runtime receipt
exists. This is an infrastructure admission refusal, not an emulator regression.

Installer UI/terms, first screen, playable owned action and normal guest Quit are
**unexecuted**. No guest API blocker was demonstrated, so no speculative emulator
code was changed. No LOCAL_CANDIDATE or DESKTOP_APPS entry was added: the ordinary
installation/terms path remains unverified. No build or functional game test was
run; Node syntax checks, standard archive test and all-member recovery verification
passed. No workers, boxes or deployment; box ID/state/expiry/stop receipt are null.

Evidence and the exact per-member recovery inventory are in ignored
`scratch/runs/bermuda-original-demo-10228-20261220/`. Final `result.json` is written
last, after publication/report/release.
