# Rome AD 92 / Rome: Pathway to Power — original DOS promotional demo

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
in its normal DOS file manifest and an explicit "DOS slideshow demo"
selector label. It uses the normal 10 MIPS / 386 default and adds no emulator
special case. The launch entry is **uncommitted**, pending the required full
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
