# Caesar III service and mission attempt, 2026-12-02

Run `scratch/runs/20261202-caesar3-service-mission/`, task `T-c2cdfca7`.
**Population 30 was observed; a built functioning well, population 150 and
Assignment 1 completion remain unproved.** One fresh original session ended
when its independent disk guard deliberately stopped it. No emulator defect
was demonstrated, no runtime source changed, and there was no restart.

## Fresh build and original media

`flock /tmp/wine-build.lock bash tools/build.sh` passed before execution.
The newly built retained module SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Its equality with the previous run's hash does not mean that old module was
copied: this run copied the output of its own successful full build.
All 152 compiler inputs matched compiler facts and remained unchanged at
postflight. The DirectX input, `src/09a8-handlers-directx.wat`, matches the
authorized `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
All 230 observed host-source pins also remained unchanged. These are source
observations, not an audit of every runtime file read.

All 114 registered media paths matched the preceding original-media manifest
and remained byte-identical after closure. Original `c3.exe` SHA-256 is
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
No media was fetched, replaced or copied. `provenance.json` identifies the
Git anchor; compressed binary diffs and compiler facts have verified lossless
recovery metadata in `compressed-recovery.json`.

The launch explicitly used `WA_SKIP_EXE_COMPAT_PATCHES=1` and the default
**The new governor**. Guest mouse/keyboard inspection here served Windows 98
emulator compatibility engineering only. No guest patch, cheat, forced state,
imported save, historical module, snapshot or WARP was used.

## Personally reviewed gameplay

Nine selected PNGs total **6,824,358 bytes**. Their exact identities are in
`execution-summary.json`; each was personally inspected.

- `01-original-name.png` and `02-assignment-briefing.png` show the original
  name and **Assignment 1 – Aventine**, objective **Population 150**.
- `03-paused-city.png` visibly confirms Spacebar pause, population 0 and
  treasury 2000. Ten individual housing clicks and fifteen clearing clicks
  beside the road precede `04-broad-cleared-site.png`, treasury **1916**.
  Several bare patches are visible. The housing and clearing charges were
  not captured separately, so this run does not independently isolate a
  24-Dn clearing charge. A bare-looking patch does not prove a valid well
  footprint.
- `05-well-footprint-preview.png` and `06-well-information.png` retain
  unsuccessful attempts while the pause banner remains visible. Their
  filenames describe intended checkpoints: neither proves a well preview
  was valid or a well information panel opened. Treasury remains 1916.
- After ordinary Spacebar unpause, `07-live-water-menu.png` shows the native
  **Well – 5 Dn** submenu. `08-live-well-panel.png` shows population **25**,
  occupied tents, a red placement footprint and unchanged treasury 1916;
  it contains no well information panel.
- A further seven clearing clicks around the intended location, another
  water-menu selection and placement attempt precede
  `09-exact-footprint-well-inspection.png`: **population 30, April 500 BC,
  treasury 1916**. No built well or service panel is visible. The filename
  is not evidence that the footprint was verified clear or construction
  succeeded. Neither functioning water service nor mission progress beyond
  inhabited housing is claimed.

Cancellation attempts used ordinary right-clicks; Escape was not used.
The last request also used the maintained held right-button input commands
with separate execution slices. Their acknowledgements do not establish
that the guest consumed them as intended. No input implementation repair is
inferred from the unsuccessful inspection or placement attempts.

## Execution boundary and closure

`command.json` holds the literal CLI vector: registered original app,
800×600, 50,000-block batches, frozen stdin control, batch clock at 200 ms,
quiet API/blocks, no build, this run's module, and finite 840-second /
90,000-batch CLI bounds. The maintained native supervisor additionally had
a 780-second runtime bound and 25-second cleanup margin. One free emulator
slot was held; the app does not request `bigMemory`.

The separate disk-guard process polled every 500 ms, independently of guest
execution, with guard **1,650,000,000 bytes** and floor **1,500,000,000 bytes**.
At **17:15:35.083 UTC**, free space was **1,649,405,952 bytes** and it sent
SIGTERM to the supervisor. The sender is known here; this is not another
unexplained external cancellation. The native receipt's `terminated` field
says `supervisor SIGTERM`, `leaked:false`. Controller and guest close records
report code 0, no signal, with both guest output streams drained; these
values do not turn guard cancellation into normal gameplay completion.

Exactly **372 commands have 372 acknowledgements**. Requests 1–7 completed;
the last ACK is the ninth PNG at batch **10630**. Request 8 was written
without first checking the already-terminal scope, but was never processed:
there are no corresponding command sends, replies or tenth capture. Its
proposed final placement and simulation are **not executed evidence**.
The endpoint was never reopened and no further runtime was launched.

The scratch launcher missed the guard's already-fired close event and waited
after the native scope had closed. It was explicitly terminated during
cleanup; its actual parent wait is unavailable. All six recorded launcher,
slot, supervisor, guard, controller and guest PIDs were subsequently absent,
and an independent flock probe acquired the released slot. No external
control socket was created. `native-closure.json` preserves that distinction.

Only this truthful new note is published. The separate immutable preparation
is `scratch/perf-suite/caesar3_demo/service-mission-20261202/caesar3_demo/`:
default loader **REFUSES**, `allowPreparations` **PASSES**, with explicit
missing recording, restore, presentation denominator and both-engine quiet
CPU evidence. The canonical qualified recipe and old exclusions are unchanged.
No ops CPU/FPS, remote box, worker, public deployment or rejected action was
used. Box ID/state/expiry/create/delete/stop receipt are all null.
Caesar III has no current candidate-manifest entry; `candidateId:null` leaves
this investigation available through the note, without a linked dashboard card.
Evidence metadata is written last in `result.json`.
