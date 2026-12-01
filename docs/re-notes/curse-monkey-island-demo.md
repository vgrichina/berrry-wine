# The Curse of Monkey Island demo

The local original demo comes from the Windows 98 A-D distribution linked
in `sources.md`. The package and playable files remain local-only.

- `COMI.EXE` SHA-256:
  `b55524231edacc7d184c22c762d25193d616adc55d0141785fb21b8890d352b9`
- `CURSE.EXE` SHA-256:
  `b635bef2e58c91faa9592ea19200ffa031a44e8d55a4cd62245e392aef3683f3`

The bundled README identifies demo 1.0 and requires Windows 95, a Pentium,
16 MB RAM, CD-ROM, and a mouse. `CURSE.EXE` is the original launcher: a real
emulated launch displayed Play, Install DirectX, Readme, Troubleshooting,
and Exit. It reached the child-launch yield without a game-copy wizard.
The top artwork panel was initially blank; the etched-static fix below
restores it.
The registered app runs `COMI.EXE` with the original 11 companion files.

## Functional acceptance

`test/test-comi-gameplay.js` uses the frozen headless CLI, skips the opening
dialogue with Escape, and clicks the hold floor at `(250,390)`. Before and
after screenshots show Guybrush standing at the right wall and then walking
toward the center. The test measures his distinctive cream-shirt palette
pixels, requiring a leftward displacement greater than 60 pixels, rather
than counting cannon animation or mouse-cursor changes as player movement.
The verified run measured x=438 to x=335 and exited cleanly.

Screenshots are written to `COMI_SCREENSHOT_DIR` or the temporary directory
`wine-assembly-comi-gameplay`. The test pins the original executable hash;
its palette assertion is specific to that demo and scene.

The regression also right-clicks to open the inventory chest, closes it,
then holds the left button over the small pirate to open the verb coin.
Both captures were visually inspected. Region-specific brown chest and
gold coin pixel thresholds assert those controls appeared. The separate
2026-12-01 run below verifies ordinary mouth-verb selection and a durable
conversation branch. The later run below additionally verifies a dialogue
consequence and ordinary plastic-hook pickup; completing the demo remains
unverified.

### Ordinary verb selection and conversation (2026-12-01)

Evidence: `scratch/runs/20261201-comi-verb-puzzle-consequence/`. One fresh
registered original ran with the accepted prebuilt module SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`
(published provenance `6a22dc4d449`, current source **diverges**), `--no-build`,
`--no-threads`, fixed 512 MiB, 100000-block batches and 200 ms ticks. No
current-module execution or build was performed. The legacy gameplay test
was read for its route, not executed.

After Escape and the floor click, holding left at `(275,300)` displayed
the actual label **Small Pirate** and hand, eye and mouth icons. Capture
`06-actual-coin.png` was inspected before selecting an icon. A second
ordinary held-left gesture from `(275,300)` to the observed mouth icon at
`(310,268)`, followed by independent physical release, opened conversation.
At batch 433, `10-mouth-idle.png` shows six dialogue choices, including
“I'm Guybrush Threepwood, who are you?” This is new interaction evidence
beyond walking, inventory opening or the coin itself.

Selecting that visible first line at `(200,356)` removed the choice list
and began the exchange. After idle, batch 657's `13-dialogue-return.png`
shows a changed branch offering “You sound pretty tough.” and questions
about a fake beard, hook, eyepatch and borrowing the gun. At batch 689,
`14-dialogue-durable.png` is byte-identical after another 32 idle batches;
physical buttons are up and keys released. This proves an ordinary verb
selection and a durable dialogue-state change. Spoken response wording,
item pickup, inventory changes, puzzle completion and scene transition
were not established.

The scratch caller reuses the corrected expiry-safe caller and unchanged
dependencies, with a separately tested game-specific mid-hold capture
option. The COMI startup and input plans passed production parser,
renderer-canvas PNG and schema checks before the original; the observed
mouth and dialogue coordinates were additionally validated before their
publication. Every live request stayed at or below 32 aggregate batches,
including independent UP. The single native scope quit normally after
batch 689: runtime, release helper, supervisor and watcher exited zero,
both runtime and supervisor output streams reached EOF, all recorded PIDs
were absent, and the owned temporary directory was removed. No unexpected
failure, retry, guest write, cheat, seeded save or media acquisition occurred.

### Dialogue consequence and plastic-hook pickup (2026-12-01)

Evidence: `scratch/runs/20261201-comi-gun-dialogue-consequence/`. One fresh
registered original reused the exact tested caller, mid-hold coin capture,
startup and dependencies from the preceding run. It used the same accepted
`855f046c…14f5` prebuilt module, published provenance `6a22dc4d449`, divergent
current source, `--no-build`, absolute Node 24.18.1, fixed 512 MiB and the
same COMI batch/tick settings. No tracked code or current module was changed,
built or executed.

All targets came from current full 640x480 captures. After the ordinary
mouth/introduction route, capture `11-gun-offered.png`, batch 645, shows
**“Can I borrow your cannon for a second?”** at `(200,444)`. Selecting it
removed that line by batch 805, but did not visibly transfer the weapon.
“You sound pretty tough.” became “How tough are you again?”; selecting the
latter returned the same branch and is not counted as new progress.
The fake-beard question at `(170,379)` enabled “Ya scurvy sea dog!” at the
same displayed row; selecting that insult removed it. The then-visible
“Is that hook for real?” at `(170,379)` eventually opened a sales branch
with seminar, lecture, audio-book and literature choices (batch 2373,
`29-hook-later.png`). These are observed dialogue transitions, not a
prescribed hidden solution.

Selecting “Do you have any literature I could look at?” at `(240,423)`
removed that offer. Selecting the remaining “I'm not in the mood for sales
hype.” at the same row opened a new branch addressing **Wally**, including
“You're a failure as a pirate.” at `(170,445)`. That line opened a challenge
branch with “Just go ahead and shoot.” at `(170,445)`. Selecting this actual
offered line produced the tangible consequence: by batch 3301,
`38-shoot-consequence.png`, Wally is kneeling with his face in his hands,
no longer holding the weapon, and a small object lies to his right. The
state persists through another 64 idle batches with physical buttons up.
Spoken response wording was not captured.

The object at `(397,360)` was inspected with the tested mid-hold gesture.
`41-dropped-object-coin.png` explicitly labels it **plastic hook**; its
observed hand icon is at `(354,327)`. An ordinary held-left gesture from
the object to that hand icon, followed by independent physical UP, removed
the hook from the floor. After 64 idle batches, `44-hook-pickup-settled.png`
shows the floor clear. Ordinary right-click opened the inventory at batch
3523: `45-inventory-after-pickup.png` shows balloons, brochures and one
hook. The hook and brochures remain visible at batch 3560 after release
and another 32 idle batches (`47-inventory-durable.png`). There was no
same-run inventory capture before the literature request, so the brochures'
presence is established, while their exact grant moment is unproved. The
hook pickup has the stronger observed floor-to-inventory evidence. No cost
or numeric resource debit was displayed. Gun acquisition, using the hook,
scene transition and demo completion remain unverified.

Closing inventory and idling another 64 batches reached batch 3656:
`48-world-after-pickup-idle.png` still shows Wally kneeling and the floor
hook absent. Before a planned inventory reopen, the supervisor received
an unexpected SIGTERM at 05:08:54.923Z; its sender and cause are unknown.
The scope ended after 397.433 seconds. Runtime exited zero with both EOFs;
release received SIGTERM, driver/supervisor exited one, watcher exited zero,
all recorded PIDs are absent and the owned disk TMP was removed. Actual
outer wait exited one. This was failure closure, not an ordinary quit.

A prepared shell command subsequently invoked the caller twice: first it
refused `TERMINAL actual-wait.json`, then the next newline-separated command
refused `TERMINAL caller-first-failure.json`. Both stopped before request
publication or endpoint contact; neither planned reopen capture exists.
The second invocation was an orchestration deviation from stopping at the
first failure and overwrote the first caller-failure file. No runtime was
restarted, adopted, extended or contacted after closure. The retained
inventory durability evidence predates this boundary; reopen durability
is not claimed.

All 162 completed requests matched their exact ordered wire, each at most
32 aggregate batches including 19 independent physical UP acknowledgments.
Immutable expiries matched and every ACK preceded expiry. The last capture
reports physical mask zero and keys released; guest post-queue state is
unknown. The changed consequence-plan template passed production parser,
renderer-canvas PNG and schema checks before the original; coordinates
learned from actual images were separately validated before publication.
Unchanged preparation and fixtures were reused by hash, not rerun. All
6095 pinned inputs, 13 media pins and 85 retained loaded-file entries matched
postflight; the loaded-file list is not a complete media-read census.
Focused evidence checks and evidence-tool tests passed. No second original,
guest write, cheat, seeded save, media acquisition or media copy occurred.

### Ordinary plastic-hook use on the ramrod (2026-12-01)

Evidence: `scratch/runs/20261201-comi-hook-use-consequence/`. ONE fresh
registered original establishes a new puzzle consequence beyond hook pickup.
It reused the byte-identical tested COMI helpers, mid-hold capture and corrected
Stronghold expiry-safe caller, with the accepted `855f046c…14f5` prebuilt only,
`--no-build`, absolute Node 24.18.1, fixed 512 MiB and the same batch/tick settings.
Published module provenance remains `6a22dc4d449`; current source diverges.
The preceding process scope was closed and never adopted or contacted.

The ordinary current-capture dialogue route returned to kneeling Wally and
the dropped **plastic hook**, whose label was inspected again. Hook pickup
was setup. Inventory at batch 3402 (`21-inventory-before-use.png`) shows
balloons, brochures and one separate hook. Left selection gives a hook-shaped
cursor; right-click cancels that selection, while clicking outside the chest
at the observed `(15,220)` closes inventory and retains the selected hook.
The wall rod visible in the current full capture was inspected with the
mid-hold coin: `31-wall-rod-coin.png` explicitly labels it **ramrod**, with
hand, eye and mouth icons. No hidden target coordinates or solution were used.

After reselecting the inventory hook at `(325,235)` and closing the chest,
one ordinary left click on the observed ramrod at `(365,204)` was released
independently. `36-hook-used-on-ramrod.png`, batch 3754, shows the approach
with the hook cursor highlighting the target. After 128 idle batches,
`37-hook-ramrod-after-idle.png`, batch 3882, shows the wall ramrod absent
and the ordinary cursor restored. Inventory at 3914
(`38-inventory-after-hook-use.png`) now contains a long hooked tool where
the separate plastic hook had been. Its in-game name was not observed.
This is an ordinary hook-use/object-combination consequence, not another
floor-to-inventory hook pickup.

The new tool persists at batch 3978 after 64 idle batches with physical
buttons up and keys released; the inventory PNG is byte-identical. Closing
inventory at 4010 confirms the wall rod remains absent. Another 64 idle
batches followed by inventory reopen reaches 4106; the inventory PNG is
again byte-identical. Balloons and brochures remain. No numeric cost or
resource debit was displayed. Later use of the combined tool, scene transition,
gun acquisition and demo completion remain unproved.

The author's tool transcript records one dependent caller at a time and
successful completion before the next submission. All 167 requests comprise 166 exact
ordered replies/ACKs and the ordinary quit; every request is at most 32
aggregate batches including independent physical UP. Matching immutable
75-second expiries were checked before reply read and before ACK. Changed
inventory/coin/scene-use plans passed the production parser/evaluator,
renderer-canvas PNG/schema and aggregate-33 negatives before original;
actual coordinates were learned from current full captures and validated
before publication. Unchanged preparation was reused by exact hash.

Normal quit 167 closed the single native scope in 465.175 seconds, including
closure (05:15:30.245Z–05:23:15.420Z). Actual outer wait **5861** exited zero
(final chunk `062f64`); runtime, release helper, driver, supervisor and
watcher exited zero; output streams reached both EOFs, all recorded PIDs
were absent and the owned disk TMP was removed. No unexpected game failure,
post-terminal caller, restart, extension or stale contact occurred. No
tracked code change/build, guest write, cheat, seeded save, media copy,
Wine, worker spawn, SHM, box or deployment occurred.

The worker launcher was subsequently cancelled by SIGTERM and left an empty
`final.txt`, after the game closure, substantive draft and passing evidence
checks had been recorded. This interruption is not a game failure. A fresh
worker finished the same task offline: personally inspected all 18 retained
full captures, checked existing ordered inputs/replies and closure identities
without signaling remembered PIDs, and reused the exact original test receipts
without replay. The author's 41-image review remains historical; only the
18 retained images were available for the finishing review. The inventory
identity after idle and reopen was verified by SHA-256. All 6096 input pins,
13 media pins and 85 retained loaded-file entries matched the author's
postflight; the latter is not a complete media-read census. Guest post-queue
state remains unknown. Evidence, helper patches and recovery hashes are in
the same run; no new original or endpoint contact was needed to finish it.

## Launcher artwork investigation

The blank panel is not evidence of an absent bitmap resource. `CURSE.EXE`
contains bitmap resource 184, and its launch trace calls `LoadImageA` for
that resource with dimensions 240x197 and `LR_CREATEDIBSECTION`, followed
by a successful `BitBlt` into the dialog at `(0,3)`. A static child occupies
the same rectangle. Trace control paints and DC targeting before deciding
whether loading, rasterization, or a later repaint loses the artwork.

The resource header is a 40-byte BITMAPINFOHEADER: 320x240, 8bpp,
BI_RGB, 76800 pixel bytes (raw PE offset `0x2cefc`). The overlapping
dialog-102 static is control 1003, style `0x50000012`, not SS_BITMAP.
`--trace-ctrl` confirms it paints at screen `(199,77)` with extent 240x197.
The LoadImage result selected into the source DC is nonzero (`0x410005`).
These observations narrow the next probe to actual bitmap pixels and
destination/repaint behavior; a successful BitBlt return alone does not
prove visible rendering. The bounded 80-step probe exits cleanly.

### Etched frame fix

The cause was static-control painting: a four-bit type mask changed
SS_ETCHEDFRAME (`0x12`) into SS_RIGHT (`0x02`), then its text-label fill
erased the parent's artwork. Preserve five type bits and handle etched
horizontal, vertical, and full frames with EDGE_ETCHED and the appropriate
border flags, without BF_MIDDLE. This follows the
[static-control style contract](https://learn.microsoft.com/en-us/windows/win32/controls/static-control-styles).

`test/test-static-bitmap-control.js` seeds colored interior pixels and
checks all three etched styles across repeated paints, including which
edges change. It failed gray before the fix and passes afterward, alongside
the existing resource/dynamic bitmap coverage. The original launcher now
shows the moon, sea, and Guybrush in his boat; its capture was inspected.
The art region changed from zero to 38238 chromatic pixels. Canonical and
compat builds pass, as does the full COMI movement/inventory/verb-coin test
against the new build. This verifies artwork presence, not exact LoadImage
scaling fidelity or every launcher button.

## Hot loop: the destination-blended LUT at `exe+0x40340e`

The #1 hot block across three profiling windows, at **11.62 / 11.72 / 11.68%**
of block entries (spread 0.11pp — flat, unlike most hot-loop measurements), and
**35.12 / 35.24 / 35.14%** for the region within ±0x60.

```asm
0040340e  mov dl,[eax]          ; src index
00403410  inc eax
00403411  cmp dl,0xff
00403414  jz short 0x40343a     ; transparent
00403416  cmp dl,0x8
00403419  jnb short 0x403438    ; opaque passthrough
0040341e  mov bl,dl
00403422  shl ebx,0x8
00403425  mov dl,[ecx-0x1]      ; dst index
00403429  mov dl,[ebx+edx+0x4d30d0]   ; 64KB blend table
00403430  mov [ecx-0x1],dl
00403433  jnz short 0x40340e
```

A destination-blended 2D lookup, `dst = tbl[(src<<8)|dst]`, table at
`0x4d30d0`. Both branches target addresses *past* the back edge, so they are
loop exits with no internal edge — which makes this a `SELFEXIT`, not a
self-loop, and therefore invisible to `$loop_match_block`: the decoder splits
the block at the first `jz`. See §22 of
[loop-idiom-superops-design.md](../loop-idiom-superops-design.md).

`tools/find-ck-lut-nests.js` classifies it `LUT8_NOKEY`. `tools/match-loops.js`
on COMI: 956 loops, 58 matched (6.1%), 203 `multi-branch` declines.

## Frame counter qualified (2026-10-10)

Route as in `test/test-comi-gameplay.js` (100,000-block batches, 200 ms tick,
`--no-threads`): Escape at batch 150, floor click (250,390) at 232 walks
Guybrush from the right wall to the click point. Over batches 232-632
`--present-distinct` counted 1,961 presents on slot 1, and they split exactly:

- **1,809 frames** — the primary surface's `Lock`/`Unlock`, all from one site
  (`Lock` returns to `0x444ef4`, `Unlock` to `0x444f74`). No Blt or Flip.
- **152 palette updates** — `IDirectDrawPalette::SetEntries` from one site
  (return `0x44484b`), about 15 per 40 batches: palette cycling, not frames.

So the frame counter is the `Unlock` site: `set_count(0x00444f74)` or
`--count=0x00444f74`; read `dx_present` as frames + palette updates. That is
~22.7 frames per guest-second at this tick, steady across ten 40-batch samples
(157-188 each); 1,258 presents repeated the previous picture, since SCUMM
redraws every tick. Evidence: `scratch/runs/20261010T0440Z-cmi-control-frames`.

## Additional dated branch findings

These historical observations supplement the current facts above; they do not establish a new current-main runtime result.

## Main-thread audio-refill observations (2026-10-03)

Passive sampling recorded43 writes of4096bytes in2.796s, CALLBACK_NULL
(type0,target0), producer thread0 and no auxiliary threads. Host write
processing was short (median0.155ms,max0.32ms), but scheduled playback gaps
totaled859ms. First observed DONE followed audio end by0–23.22ms; DONE
to next write had median41.3ms,max92.31ms. These are sampled cross-event
observations, not exact same-header reuse delays. They support late
main-thread refill without distinguishing pacing, execution budget or
mixing cost.

Original code initializes eight4096-byte headers and polls WHDR_DONE at
`0x42311e`; waveOutWrite initialization is `0x422fdc`, refill `0x4231c9`.
Mixing routine `0x425030` refills both before and after mixing at
`0x425079`/`0x4251bb`. An alternating gate alone is not evidence of
half-rate audio. Public Worker liveAudioRing was enabled in the observed
route, so its absent cooperative default did not explain this waveOut path.

The mixer service has no direct call xrefs because it is registered
indirectly (recovered from branch archive cbfe9895, Oct 2026): `0x424c6b`
stores callback `0x424ce0` into the caller descriptor at `+0x18`; `0x424c64`
reads descriptor `+0x1c`, saved to `0x48e7fc` at `0x424c7c`. Call cadence and
any timer association are unobserved. Note `set_trace_eip_range` disables the
optimized paths, so traced wall time cannot measure normal mixer cost.

## Interpreter loop: SCUMM v8 opcode dispatch (2026-11-24)

`runScript` at `0x41a720`; its opcode loop is a central loop with an indirect
call through a 256-entry function-pointer table:

```asm
0041a743  mov eax,[0x4d2c20]      ; current slot
0041a748  test eax,eax ; jz 0x41a76d
0041a74c  call 0x41a7e0           ; fetchScriptByte (slot base via 5-way jmp table 0x41a8dc)
0041a751  mov [0x48ccf8],al       ; _opcode
0041a758  movzx eax, byte [0x48ccf8]
0041a75d  call [0x45c030+eax*4]   ; opcode handler table (.data)
0041a764  call 0x41a3a0           ; script still running?
0041a769  test eax,eax ; jz 0x41a743
```

Every opcode costs three calls (fetch, indirect handler, continue check) plus the
SCUMM stack helpers `push 0x41c040` / `pop 0x41c060` inside handlers, so it is a
call/return-heavy shape — the target for `--uop-icall` and a return-address stack.

Hold scene, frozen-route settings without the control session:

```
node test/run.js --app=curse_monkey_island_demo --no-threads --quiet-api --quiet-blocks \
  --no-close --batch-size=100000 --tick-ms-per-batch=200 --max-batches=420 \
  --input=150:keydown:27,152:keyup:27 \
  --handler-hist --handler-hist-thread=0 --handler-hist-start=240 --handler-hist-stop=420 \
  --hist-json=hist-240-420.json --edge-hist
```

The hold is up after Escape (~batch 232, 4.5 s wall for 420 batches). Over
240..420: the loop blocks `0x41a751`/`0x41a764` each ran 37,849 times (one per
opcode); the loop alone is 6.5% of block entries and the VM core
`0x41a3a0..0x41c100` (loop, fetch, slot switch, stack push/pop) is **27.0%**,
handlers excluded. The other hot code is the blend LUT above and `0x40e1c1`
(object/actor walk, 5.4%). Evidence:
`scratch/runs/20261124-interp-bench/curse_monkey_island_demo/`.
