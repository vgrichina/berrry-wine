# LF2 v1.9: six-fighter match and natural Quit; simulation counter unqualified

One fresh canonical v1.9 original ran successfully: player 3 Dennis plus five
CPU fighters fought in Tai Hom Village, produced advancing nonzero audio,
accepted ordinary movement/attack input, reached a natural six-player Summary,
and exited normally with Escape/code 0. Rudolf won; the other five fighters
were dead. The summary displayed 01:27. This is newly observed gameplay and
path evidence, not a game-rate or full-release qualification.

Evidence: `scratch/runs/P1-lf2-v19-normal-path-discovery-20261223/`, principally
`normal-after-fd/`. [Recovery and caller archive](../perf/recipes/little_fighter_2/v19-normal-path-discovery-20261223/README.md).
The original ran against published source `69a7b69b8cf83f7da89ec1b5966ffa9901d67c8a`.
This work uses ordinary guest input and read-only original inspection solely
for Windows 98 emulator compatibility. No real-user input, executable,
roster, assets or live guest state was patched. No v2.0 substitution occurred.

## Authenticated current bytes and controls

All 188 actual compiler reads (176 distinct paths), 165 WAT facts inputs and
compiler inventory match current published source. The reused canonical module
is 2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`, retained
at `scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`.
The dirty physical build and foreign WIP were excluded; no fresh compile or
FULL build is claimed. Final authentication confirms all 7,779 pinned runtime
input OIDs, 20 helper files and ten frozen running callers, and unchanged
contents/binary diff for the 16 held foreign files.

All 517 installed payloads plus metadata retain their bytes, inode and link
identities. The correct registered stock v1.9 executable remains SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
Full 3,445-byte `data/data.txt` is SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
Three shared system payloads were authenticated separately. Actual browser
compile and pre-first-slice mounted executable/index hashes also match.

The nine relevant observer/Worker/interpreter/test sources remain unchanged.
The predecessor's 90 snippet controls and 50 maintained assertions were
reused by source equivalence, without rerunning the matrix. They prove
observer mechanics, not the full ordinary-update contract.

Workers used 512 MiB, slice 100000, ordinary rendering/audio/clocks, serial
threads off, presentation cap 0 and native frameControl 1. The marker was
`4239a1`, pace 0. Observations came from owning Worker slot 0/endpoint 1;
the page instance counter stayed 0. Bounded EIP tracing used the maintained
Worker range control, with its debug guard disabled during measured windows.

## New path evidence and remaining semantic gap

`game-analysis.json` retains the ordered relevant block entries and full raw
trace files. EIP logging reports block entries, not every instruction.

- Title/menu trace: no entries in the selected match-body range; menu marker
  remained 0. Passive startup saw loading 1 then 0, not a proved load-2 path.
- First-match initialization trace: three menu paths reached `424086`, then
  ordinary paths took `4210a1 -> 4210b6 -> 41b910 -> 4210c4`, followed by
  `423987 -> 4239a1 -> 42405b`. Five such call/return-continuation and marker
  sequences are present. Its 100,000-row cap overflowed during a later path;
  only the retained prefix is evidence. No trace-rate estimate is made.
- Pause trace: 11 entries at `41d690` and 11 render-only branches through
  `420368`; zero `41b910` calls and zero marker entries. Timer/count stayed 17.
- One ordinary F2 press: 18 entries, 17 render-only paths and exactly one
  `41b910` call/continuation and marker path. Timer/count changed 17 to 18,
  with pause restored to 1. The complete bounded trace did not overflow.
- Natural Summary trace: four `41b910` calls and four `4210c4` continuations,
  but **zero `4239a1` entries**. The round timer/count stayed 2602 while the
  summary age exceeded 100. Thus calling `41b910` alone is not an exclusive
  ordinary-combat step counter. This trace did not overflow.

The original-byte conditional at `4210a1` compares loading flag `44598c` to 2;
its equal branch clears the flag and jumps to `4210c4`, skipping `41b910`.
This run did not observe that branch. It neither proves its invocation
conditions nor all opaque callees' semantic completion. ROOT's earlier
limited direct-CFG result remains limited (3,183 contiguous instructions,
479 control operations, 121 opaque calls), not a full invocation proof.

`4239a1` remains a **conditional round advance**, `4239bc` remains rejected,
and `4239bf` includes Summary. The new observations distinguish menus,
ordinary combat, pause, F2 and Summary, but do not establish a universally
qualified completed-simulation counter. No raw count is called steps/s.
No qualified slow simulation was established, so the declared conditional
owning-Worker CPU-profile requirement did not activate. No CPU/top-cost,
shared-host A/B, quiet-box benchmark or perf-suite qualification is claimed.

## Complete declared combat windows

The three windows were declared before launch and recorded in full, with
trace/debug guard off, pace 0 and frameControl 1 throughout sampled controls.
Each sent 100 ordinary Enter attack pairs, 100 ms down/100 ms up, with the
indicated direction held in each 50-pair burst. They were not selected after
seeing their rates. All passive intervals, slow samples, deaths and
transitions remain retained; there was no window hunting or replacement.

| Complete window | Wall seconds | Raw conditional advances | Presentation consequences/s |
| --- | ---: | ---: | ---: |
| Left + attack | 21.608 | 653 | 30.27 |
| Right + attack | 22.690 | 627 | 27.63 |
| Stationary + attack | 22.091 | 669 | 30.28 |

Presentation rates use presentation-counter deltas and page observation
boundaries. Raw advances use owning-Worker observation boundaries, separately
retained in the analysis. Presentation rates are descriptive shared-host
observations, not simulation speed or final CPU performance measurements.
Audio context time advanced with nonzero analyser output in every window;
44.1 kHz output and original 22.05 kHz mono voices were observed. Images show
movement, attacks, weapon use, health loss and deaths. Image 23 still has six
nonzero red health bars; image 27 has several empty bars and a lower-density
combat tail. The three windows are not claimed to be continuously six alive.
The natural final
Summary records Dennis attack 581, HP lost 689, one kill and three pickups.

Selected images include `18-six-fighter-roster`, `19-six-fighter-fight-ready`,
`20-first-arena-paused`, `22`–`27` combat checkpoints,
`28-post-window-combat` (natural Summary), `29-after-natural-summary`
(character selection) and `30-normal-quit-retired`.
The earlier `08-five-computers` filename was mistaken: its UI selected four
CPU fighters. Images 10/12 show only five total. Ordinary overlay Exit and
reselection corrected the CPU count to five; image 17 explicitly verifies it,
and image 18 verifies Woody, Davis, Dennis P3, John, Louis and Rudolf. No match
was started with the incorrect five-fighter roster. All earlier images remain.

## Normal Quit and physical closure

Normal Escape yielded process/code 0, stopped true, runtime retired,
memory and instance null, no forced retirement or pin. The retained owning
link completed retirement and held neither its main Worker nor legacy render
endpoint. Thread manager and starting Worker were absent. A separate render
manager was never created, so no standalone render-manager retirement flag is
claimed. Passive sampling and all Wasm/owning getters stopped before Escape.
Only property observations followed Quit; separate queue finish came after
the full observed retirement.

Actual TTY **68430**, outer native, native, client, controller and Chrome all
joined 0 with null signals. Both controller streams reached EOF, finished gzip,
fsynced and decoded completely (2,181,115 stdout bytes, zero stderr bytes).
Chrome has independent stdout/stderr EOF receipts. Client and outer TTY streams
are inherited/combined, so separate EOF/gzip receipts for those do not exist.

The scope ran `18:38:08.402Z`–`18:49:57.049Z`, below 2400+20 seconds.
Independent watch and native resource guard never fired; sampled free disk
minimum was 6,169,649,152 bytes and available RAM minimum 2,885,840,896 bytes.
The independently verified closure has all 52 recorded PIDs and four PGIDs
absent, four leases free, both gzip streams whole, and task TMP roots and
handles absent after automatic cleanup. No manual cleanup or resource retry
occurred. Guardian 613295/start 187145338 and the actual sole 718018/718008
row were validated before admission; guardian was left live.

## Preserved initial refusal and amended authorization

Historical commit `69a7b69b8cf83f7da89ec1b5966ffa9901d67c8a` documented the
initial pre-browser refusal; this note supersedes its no-game outcome.
Actual TTY 7773 joined 1 at `18:32:42.294Z`: the authored extra outer
supervisor used `stdio:'inherit'`, losing nonstandard flock descriptors.
The native owner correctly refused before preload, workspace, queue, client,
Chrome or original startup. Its closed receipt remains unchanged, with all
six PIDs/three PGIDs absent and four leases free; no original was consumed.
Two offline audit parse failures and their corrected passing audit also remain.

ROOT's explicit `18:35:29.268Z` task/board amendment authorized forwarding the
actual four held lock descriptors, proving the same maintained native spawn
path with a tiny child, then using the still-unused single original allowance
in a new scope. `fd-forward-proof/` actually joined 0, verified all four child
FLOCK WRITE descriptors and closed without an emulator. `normal-after-fd/`
is that separate first original scope; neither failed receipts nor running
callers were overwritten. No shared source fix or extra original was made.

Full release/perf-entry gates remain OPEN, specifically qualified completed
simulation, load-2 skip invocation/completion, cadence and top observed CPU
cost. Gameplay, audio/input, natural Summary and normal Quit are now observed.
No benchmark box was created: box ID/state/expiry/stop receipt are all null.
