# Rome AD 92 / Rome: Pathway to Power — original DOS promotional demo

Current publication status, 2026-12-22: the local `dos_rome_demo` registration,
all 33 original member names and DOS-spec regression are already present in
published main `b864b3c37` (also current `8327172ed`). The dated WIP accounts
below describe earlier attempts; they do not mean the registration is still
unpublished. The P0 deployment-exclusion follow-up at the end records its own
separate publication state. This package remains a promotional slideshow,
not playable retail Rome.

Owner Telegram request 1045 links to
[exQUIZitely's post](https://x.com/exQUIZitely/status/2134502804454830494).
The official, unauthenticated
[X oEmbed response](https://publish.twitter.com/oembed?url=https%3A%2F%2Fx.com%2FexQUIZitely%2Fstatus%2F2134502804454830494)
identifies Rome AD 92, called Pathway to Power in the US. Direct web-tool
opens failed, but an ordinary HTTPS GET of that public embed succeeded.
No authentication or access-control workaround was used.

The original [Millennium manual](https://archive.org/details/romead92),
its title/credits and PC installation section independently establish the
identity: game design Steve Grand and Ian Saunter, original PC programming
Steve Grand, copyright Millennium 1992. This is a DOS program; Wine
Assembly's desktop runs it through the existing toy VM, not the Win32 host
or a replacement game engine. Guest execution/input here serves emulator
compatibility testing only; no Wine reference was used.

## Original media and recovery

The [historical ROMEDEMO.ZIP listing](https://apajalista.net/id?id=33313)
describes Maxis's demo. [ScummVM's demo catalogue](https://www.scummvm.org/demos/)
independently lists the DOS demo as `lilliput:rome`.
This package is a **noninteractive promotional slideshow**, not a playable
retail game or a recreated game. Its original title, presentation, input
menu and AdLib music run as original DOS executable code in the toy VM.

- Original archived ZIP:
  `https://apajalista.net/tiedostot/Pelit/DOS-pelit/Demoversiot_-_Seikkailu/ROMEDEMO.ZIP`
- Archive length: 306222 bytes.
- SHA-256: `17d69a8f4820dc676af1a05574f4a14228b3ae2df08db242fe8be129523259b7`.
- Keep the original ZIP at `test/binaries/dos-games/rome-demo/ROMEDEMO.ZIP`;
  extract **all 33 unchanged members**, totaling 641479 bytes, into `game/`
  beside it. Validate the archive CRCs before use. `DEMO.EXE` is the entry
  point; it launches `ISOVGA.EXE`. There is no installer in this demo.
- ScummVM's alternate archive:
  `https://downloads.scummvm.org/frs/demos/lilliput/rome-dos-demo-en.zip`,
  290127 bytes, SHA-256
  `0a96d5c378bfd25797cb66ce6081cfbb3e14567d05e6623653f6d685e2f73afb`.
  Prefer the pinned original ZIP above when reproducing these runs.

The demo has no bundled README, license document or installer terms. No
public redistribution grant has been established. The original retail
manual reserves rights and restricts copying and lending; that manual is
not a freeware grant. Keep these original demo fixtures local and ignored;
do not deploy them. Retail gameplay requires an owner's authorized original
DOS release and its manual, or a separately verified playable demo. No
retail download, game patch, configuration seed or altered binary was used.

## Local integration and observed behavior, 2026-12-20

The local `lib/apps.js` WIP adds `dos_rome_demo`, with every original member
in its normal DOS file manifest and an explicit "DOS promotional slideshow"
selector label naming both Rome AD 92 and Pathway to Power. It uses the normal
10 MIPS / 386 default and adds no emulator special case. The launch entry is
**uncommitted**, pending the required full
Node 24 locked build. Do not infer publication from the commands below.

The independent original-media route works without that registry edit:

```sh
node tools/toyvm/dos-app-run.js \
  --root=test/binaries/dos-games/rome-demo/game --exe=DEMO.EXE \
  --seconds=40 --guest-seconds=60 --log \
  --input=0.1:key:1,45:key:Escape
```

With the local launch entry present, replace `--root=... --exe=DEMO.EXE`
with `--app=dos_rome_demo`. Browser route after build/publication:
`/?app=dos_rome_demo`; browser execution has not been tested here.

Original input consequences, all through ordinary guest keyboard input:

- No selection leaves the original sound-selection prompt waiting for a
  key. Its choices are no sound (`1`), AdLib/Sound Blaster (`2`), quit (`3`).
- `2` launches the original child with command tail ` ES0`, reaches the
  Maxis/Firstlight splash and Rome title in mode 13h, and produces AdLib
  output (514 OPL key-ons, nonzero synthesized audio in the nine-second
  route). This establishes synthesized audio activity, not audible listening.
- `1` launches with tail ` EN0`; a 45-second guest route reaches original
  promotional description/pictures, with zero OPL key-ons and silent audio.
- Escape at guest second 9 or 45 returns the child to text mode; the child
  reports status 251 and the original launcher resumes and exits. Both
  drivers report `stop=exited`; neither run uses a host Quit. The child's
  status is recorded as observed, not described as guest exit code zero.
- Both presentation runs have no missing file opens or unhandled APIs.
  Space was sent in the sound route; its effect was not isolated from timed
  slideshow progression and is not claimed as a gameplay action.

No playable retail level, player movement, completion, browser, or performance
claim follows from this slideshow. There is no demonstrated emulator blocker.

## Checks and evidence

Run: `scratch/runs/owner1045-game-corpus-10348-20261220/`. It retains the
public embed response, original-manual research, archive/member inventories,
commands, selected screenshots, native supervisor receipts and focused-test
output. All three native scopes closed with no tracked process leak, under
one weighted emulator slot each. Runtime disk monitoring retained the owner
1500000000-byte floor at sampled points; it is not continuous proof.

`unzip -t` validates every original archive member. Node 24
`test/test-dos-app-spec.js` passes with the local entry (32 DOS entries),
covering normal manifest/spec, input and routing contracts. The full build
cannot safely be admitted from the remaining headroom: facts publication
alone stages approximately 3.74 MB, before gates/logs and concurrent writes.
No code commit is authorized by the focused pass alone. The fixture and
small launch WIP remain available in the shared tree; the documentation
records this incomplete publication explicitly.

## Integration follow-up, task 10356

Run: `scratch/runs/rome-original-integration-10356-20261220/`.
The released registration was adopted, its menu label now names both titles
and the promotional slideshow, and the maintained DOS title table records
the original sound-menu choices and limited scope. The source-only regression
in `test/test-dos-app-spec.js` now checks the original launcher, empty command
tail, absence of configuration seeds, all 33 archive member names, and a
single accurately labelled local DOS menu entry. It is discovered in the unit
tier. Node 24 passes the full DOS spec (32 entries); a run-local closure check
also matches the registry against the prior original-member inventory and
verifies all 33 installed SHA-256 values unchanged. No gameplay run was repeated.

Incidental, expressly bounded lossless archival verified and retired three
of four authorized idle task logs. The fourth remains raw: its compressed
staging would cross the restored disk floor. All old recovery materials remain
intact. The inherited floor breach is recorded, not represented as continuous
compliance. At the single build-admission check, 1500336128 bytes were free;
the floor plus normal facts staging and log allowance required 1504258549.
No full build ran, so these integration and regression changes remain
**uncommitted WIP**, with no code publication claim. The earlier silent,
AdLib and Escape evidence above remains the runtime evidence. Playable retail
media is still outstanding; the owner's existing request was not repeated.

## Callback integration repair, task 10396, 2026-12-20

Adopted the four released Rome files as their implementation owner. The exact
10388 session records `changed producer lib/apps.js:host-file (sha256); review
its lifetime`, followed by the census regression's real-manifest assertion
failure. This is a gate failure caused by the uncommitted registration WIP;
it does not establish a failure of committed base
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`, which passed historically.

Reviewed the actual registration diff and its maintained consumers, then added
`tools/callback-ownership-reviews/20261220T061400Z-rome-dos-registry-10396.json`.
Its predecessor is `20261220T000728Z-mcm-first-run-prompt.json`, whose output
`200c10eca8206e312234f012822cedea0fd3b2b1e1efc70a62e7dfa24f64a808` also matches
`HEAD:lib/apps.js`. The reviewed current output is
`400a98506c64557d0dfe156440f120bc5208a463057661ddd84062297432dbf0`.
No peer review, census entry, exclusion, budget or gate was edited. General
invocation ownership remains pending.

The existing DOS path fetches and mounts the full manifest before starting
`DEMO.EXE`; the original menu chooses the child's sound arguments. DOS EXEC
retains the parent context, and child termination restores it and releases
child-owned allocations. `LiveRun` reports top-level termination, while the
DOS window's existing close handle detaches input, stops the run, closes its
AudioContext, removes window listeners and unmounts files. Input binding
retains owner-change, blur, visibility and disposal release behavior. These
are inspected maintained semantics, not newly executed Rome runtime proof.
The registry adds no callbacks or lifetime implementation. Its nearby old
shareware/freeware-only comment now truthfully includes demonstration releases
and Rome's local-only distribution scope. DOS spec assertions also require
both original titles and required companion files.

Node 24.18.1 passes the full DOS spec (32 entries), unit discovery, current
callback census (497 boundaries), census mutation regression, anchored-review
chain and protected-closure contract. RAM-only maintained DOS Machine tests
pass all 8 EXEC boundary and 11 environment/ownership groups. Held-key,
mouse-input and mouse-lock regressions pass, including source/bundle disposal
and release (31 mouse-lock checks). These tests do not launch the original
game. RAM-only `lib/zip-mount.js` verification checks the pinned 306222-byte
original archive, CRCs for all 33 members, 641479 total member bytes, exact
registry-name closure and byte/SHA-256 equality of every installed member.
Six post-await epoch cases, complete test-tier membership, syntax,
scratch-dependency and no-Python gates also pass. The actual Rome review is
checked in RAM with omission and stale-predecessor negative controls; omitting
it reproduces the exact `lib/apps.js:host-file` diagnostic, and a stale anchor
is refused. No tracked tests read this task's scratch evidence.
The earlier sound-selection and Escape evidence remains the runtime evidence;
no unchanged runtime was repeated and no retail gameplay is claimed.

The single capacity observation was 1468772352 available bytes, below the
1500000000-byte hard floor. No full build, game, extraction to disk, capacity
poll, cleanup, commit, pull or push was attempted. The five owned files remain
**uncommitted WIP**. A census PASS is not a full-build PASS or publication.
The requested `scratch/runs/rome-callback-integration-10396-20261220/` and its
`result.json` were not allocated below the floor; session tool output retains
checks, original member pins and the exact owned patches. All foreign WIP,
originals, holds, donors and recovery proofs remain untouched.

Before publication, material headroom must allow the normal Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`,
focused checks on the then-current shared tree, explicit own-path commit, and
immediate strict-SSH `git pull --no-rebase --no-edit origin main` and push.
No workers, boxes, Wine or deployment were used; box ID, state, expiry and
stop receipt are null. The existing original retail-media/manual request
remains outstanding and was not repeated. Telegram's send API accepted the
task update as message 6853; owner read/delivery beyond API acceptance is
unknown. Ownership was released at task stop.

## P0 owner1045 corpus review, 2026-12-22

Run: `scratch/runs/P0-owner-corpus-20261222/`. The already-published local
registration was verified rather than duplicated. Node 24.18.1 passes the
maintained DOS spec (32 entries). A read-only archive check verifies the pinned
306222-byte original ZIP, all 33 member CRCs, 641479 expanded bytes, exact
registry-name closure and unchanged installed bytes/SHA-256 values. It writes
no extracted media. No game runtime, browser or sound run was repeated; the
earlier slideshow, sound-menu and Escape evidence remains the runtime evidence.

The reviewed deployment asset collector included local candidates and therefore
selected all 33 Rome files despite the local-only picker. An in-memory evaluation
of `HEAD:tools/deploy-berrry.js` reproduces this omission. The owned fix adds both
`binaries/dos-games/rome-demo/` and `test/binaries/dos-games/rome-demo/` to the
unconditional exclusions. The authored corpus regression verifies all original
member paths and archive spellings are refused, and no Rome or Dune media
appears in the collected deployment set. No redistribution grant or deployment
authorization has been inferred.

The current callback census (497 boundaries), census regression, anchored-review
chain, unit discovery, no-scratch test-dependency and no-Python checks pass.
Source-only checks do not replace the required full locked Node 24 build.
The unchanged inherited 8 GiB admission guard currently prevents that build;
the new deployment fix and these documentation corrections remain uncommitted
WIP. No commit/push of this follow-up, cleanup, manual disk recovery, media
download or public deployment has occurred. No box was created: box ID, state,
expiry and stop receipt are null.

## P0 deployment exclusion validation, 2026-12-22

The reviewed exclusion for both Rome asset path spellings passes current
Dune/Rome corpus tests and the normal full locked Node 24 build. It prevents
the 33 registered original slideshow assets from entering public desktop
deployment. Evidence: `scratch/runs/P0-corpus-publish-20261222/`. This source
change introduces no new runtime, gameplay or redistribution-permission claim.
