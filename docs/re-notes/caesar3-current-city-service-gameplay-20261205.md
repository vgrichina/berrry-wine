# Caesar III: inhabited housing and a built Well, 2026-12-05

**Population 10 and Well construction are demonstrated. Well operation remains
unproved.** An incoming SIGTERM of unknown origin closed the only fresh game
before the information-panel capture or gameplay checkpoint. This is original
Windows 98 game compatibility and emulated guest input work, not real-user input
capture. Tasks: `T-c2cdfca7` / `T-797f7d86`.

Evidence: `scratch/runs/caesar3-current-city-service-gameplay-20261205T200858/`.
The exact app note is [caesar3-demo.md](caesar3-demo.md). The service-mission,
message-pump/sampler and next-visible-route notes were read; their historical
UNKNOWNs and exclusions are unchanged. Static pump observations establish no
lost-edge cause, and no new disassembly or emulator repair was attempted.

## Original city progress

The normal locked full build passed. Its retained base module is SHA-256
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
All five retained checkpoint candidates identified by the December 4 note name
older base modules; none was restored with this module. The single fresh run
used registered `caesar3_demo`, original installed media, default **The new
governor**, and `WA_SKIP_EXE_COMPAT_PATCHES=1`. Original `c3.exe` independently
matches SHA-256 `d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`.
No media was fetched, replaced or copied, and no guest state was patched.

The literal arguments and environment are in `game-command.json`: 800×600,
50,000-block batches, explicit batch clock/200 ms, cooperative execution,
frozen stdin control, `--snapshot-control`, and the retained current module.
Each actual CLI request grants at most five guest batches and has a unique
nonce-prefixed ID. Ordinary mouse gestures have separate down/up execution
intervals; held right-button gestures use the maintained `rmousedown/rmouseup`
path. ACKs are transport evidence, not proof of city outcomes.

Personally inspected selected captures show:

- `05-assignment.png`: Assignment 1 – Aventine, Population 150 objective.
- `06-city.png`: January 500 BC, population 0, treasury 2000.
- `08-housing-placed.png`: four ordinary housing placements cost 20 denarii.
- `09-city-immigration.png`: March, population **10**, treasury **1980**, and
  two occupied tents alongside the existing road. No numerical per-house
  occupancy panel was obtained.
- `10-water-menu.png`: original **Well — 5 Dn** submenu.
- `11-well-preview.png`: forbidden red preview at the initial site.
- `12-clear-tool.png` actually shows **Build roads**; the next capture,
  `13-clear-land-label.png`, confirms **Clear land** at (680,315). No map
  action used the mistakenly selected road tool.
- `14-cleared-site.png`: one clearing gesture at (410,505), treasury **1978**.
- `15-cleared-well-preview.png`: green Well structure preview at that site.
- `16-well-built.png`: placement at that same site, treasury **1973** and the
  built structure beside the tents. The separate **5-Dn** deduction follows
  the reviewed valid preview. The overlapping construction preview is now red.

The planned Well-panel image was never produced. A right-button release at
(389,494) was queued at 6475 and subsequent steps were acknowledged through
6500, but that does not prove a panel or service operation. No functioning
water service, housing evolution, population 150 or assignment completion is
claimed. The attempted keydown/up Space gesture did not produce a reviewed
pause banner; no pause/unpause claim is made.

## Controller fixture, local repair and closure

Before the game, one harmless authored sleep guest ran through the actual CLI
input/recorder path. Balanced Space down/up, five-batch maximum requests,
snapshot at 10 and WARP 10..12 completed. Both full-memory endpoint hashes and
all mutable globals are retained. The WARP ends with END; `/proc` FD inspection
confirmed its writer closed **before** explicit quit. CLI exit 0 and both EOFs
were observed. This fixture is not a gameplay capture or engine qualification.

A run-local ACK-file reader initially saw an incomplete JSON write after the
CLI had acknowledged batch 3475. The local producer stopped its advance; its
following PNG command still ran. There was no missing CLI ACK for that step.
The owned reader was corrected to await complete JSON within its original
deadline, and request publication now uses rename. An authored partial-then-
complete reply test passed with exactly one request write and zero guest
resends (`file-reader-test.json`). This is a scratch-controller repair, not a
shipped emulator change. Original and corrected scripts are retained.

The game supervisor received SIGTERM at **20:18:38.112 UTC**, before its
600-second runtime deadline. Node supplies no sender siginfo, so the sender
remains **UNKNOWN**. Its disk guard did not trigger: sampled minimum free
space was **3,120,623,616 bytes**. The guest handled termination with exit 0
and both output EOFs; the controller exited 1 because its next five-batch ACK
was absent. That is a failed scope despite the guest's exit code. The scope
was never reopened; a later local PNG request was refused before transport.

Native custody reports `leaked:false`; the launcher, controller and guest PIDs
were independently absent afterward. One global emulator slot (2) was held
until closure and released. The queue allowance was 180 seconds, runtime 600,
overall 780, with a 1.56-GB disk guard above the owner's 1.5-GB floor. No
foreign process, lock, source file, WIP or rejected action was changed.

## Capture exclusion and recovery

No quiet gameplay checkpoint or 8–12 guest-second gameplay WARP was obtained.
Consequently strict FULL V8/SpiderMonkey gameplay replay and a qualified new
canonical measurement were not possible. The new named perf-suite blocker
entry has **CPU null**; the existing canonical recipe is untouched. No quiet
box was allocated without a valid batch. Box ID/state/expiry/create/stop
receipt are all null. No second fresh game, worker or deployment ran.

`git-head.txt`, `source.diff.gz`, `provenance.json`, the retained module/facts,
literal command logs, selected PNGs and an owned note patch provide recovery
inputs without a source-tree or media archive. Runtime source recovery is
anchored at Git `9cede88533e62ff87c992ae595e96871e2ff5d2c` plus that binary
working diff; the provenance pins cover the named files, not every file read
by the process. Final checksums and publication/closure records precede
`result.json`, written last.
