# LF2: fresh stock crowded combat, audio and ordinary ESC

Fresh ordinary browser gameplay passes on published main: Dennis/P3 and five
CPUs fight in Tai Hom Village, player movement and attacks work, mixed audio
advances with nonzero samples, and ordinary ESC produces guest exit 0. The
queue, browser child, client and native scope all close normally with exit 0.
Full release, sustained busy-scene speed qualification and a current perf-suite
entry remain open.

Evidence: `scratch/runs/P1-lf2-stock-gameplay-20261223/`.
This is Windows 98 emulator guest-input and read-only compatibility work,
never real-user capture. The task changes documentation only.

## Source, stock media and admission

Initial and final pre-admission pulls succeeded. Runtime source is published
`e165630a153f74a0a73d55142ebfbb559601f515`, excluding the fourteen held diffs.
The canonical module remains by reference at
`scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
All 188 actual recorded compiler reads, 176 distinct compiler inputs and 165
facts inputs match the current published compiler inputs before reuse. The
browser's actual compile hash matches that module. No shared dirty build,
fresh compilation, emulator code change or full-build claim is involved.

The existing installed seed supplies all 517 payload files and its metadata,
by reference. All 518 entries retain their bytes, inodes and link counts.
No refetch, media copy, reduced roster, state patch or injected actor is used.
Before the first guest slice, the maintained browser-shell `beforeRun` seam
checks the actual mounted bytes:

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| `c:\lf2.exe` | 3,829,760 | `41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251` |
| `c:\data\data.txt` | 3,445 | `e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70` |

Cave worker 3711567 and Claw worker 3719987 retained priority. LF2 remained
LIGHT until Claw's positive whole-scope release at 01:45:40, then independently
verified its closure receipt and all 23 named PID absences. One fresh LF2 scope
was admitted at 01:46:45.240 with all four actual locks, 7,895,384,064 free
bytes and 3,959,222,272 available RAM bytes. The current fleet and watchdog
were recorded; no predecessor endpoint was contacted.

The fixed, enforced 256 MiB allowance covers both evidence and the external
private workspace. Published `allocatedOutputBytes` samples both roots every
250 ms with device/inode/type/owner checks and the exact 6,000,000,000-byte
free-space floor. It observed a 22,110,208-byte combined peak, minimum free
7,790,804,992 bytes and maximum summed descendant RSS 3,289,772,032 bytes,
with no trigger. The initial RSS limit was 3,584 MiB, admission RAM minimum
3 GiB and runtime remaining-RAM floor 1 GiB. Those limits were chosen before
children, with the current browser footprint considered; no active guard changed.

The 0700 disk-backed `/tmp/lf23-*` workspace is on the `/home` filesystem.
An actual host bind/connect/close fixture and Chrome's actual SingletonSocket
both prove an 85-byte Unix-socket path, within 107 bytes. Browser startup stayed
15 seconds, original scope 2400 seconds and cleanup bound 2420 seconds, without
extensions. Node is 24.18.1; the browser uses the normal guest Worker backend.

## Reviewed original gameplay

Mouse hover preceded the title click. Loading completed before VS selection;
the actual surface census then found **245 live DirectDraw surfaces**. The
combat census later found **262**, with the original full stock index intact.
The normal clock, present cap 0 and original frame-control DWORD 1 remained;
F5, Alt+Enter, deterministic CLI batch clocks and performance recording were
not used.

P3 joined through Enter, then ordinary Right presses selected Dennis. Fighter
and Independent team confirmation exposed the computer-count dialog after its
normal countdown. Four Right presses changed 1 to 5. Each CPU's random fighter
and Independent team were confirmed normally. The reviewed final roster is
Freeze, Deep, Dennis/P3, Louis, Davis and John. Difficulty remained Difficult.

Background selection responds to Enter, not Right. Enter cycled Random to
Leo On Road; eight more presses reached the explicitly displayed Tai Hom
Village. Three Up presses reached Fight. These are observed menu transitions,
not inherited batch counts or a random-background assumption.

`16-healthy-stock-arena.png` shows six populated HUDs and textured combat.
Ordinary P3 Right movement changes position and scrolls the arena in
`17-player-movement.png`. Two 40-pair Enter attack sequences hold Left and
Right respectively, followed by 30 stationary attack pairs; each pair is
100 ms down and 100 ms up. The later captures show weapon handling, melee,
projectiles, knockdowns, ice effects and reduced health. The selected
`19-combat-consequence.png` shows all six fighter sprites in the same scene;
this is not a claim that all six are visible in every frame.

The original Summary at **01:03**, personally reviewed in `22-summary.png`,
reports P3 **Attack 230, HP Lost 629, Picking 2, Kill 0, MP Usage 0,
Lose (Dead)**. Deep CPU wins. This proves an attack consequence and player
defeat, not a player kill or victory. These are the game's displayed statistics,
not inferred numeric health fields.

## Audio, Quit and physical closure

The supported browser master analyser returns advancing, nonzero mixed audio
from a running 44,100 Hz context during combat. For example, response 65 has
time 122.03247, peak 0.26159, RMS 0.15972; response 70 has time 139.07592,
peak 0.98519, RMS 0.43622. Seven retained combat observations advance in time
and all have nonzero peak/RMS. Menu silence and suspended idle samples remain
retained; no claim isolates individual sounds or physical speaker output.

Ordinary ESC from Summary yields exited process/code 0, stopped true, retired
guest runtime, released memory/instance and no main guest Worker, with forced
retirement false. The window is gone in `23-ordinary-esc-quit.png`. That state
is recorded before queue shutdown. No render-retired value was reported for
this 2D route, so none is invented.

Only then does the persistent client call maintained `client.finish()`.
The queue driver sends its own supported cleanup command and receives its
ACK: report pass true, child exit 0/signal null, both streams EOF, gzip finished
and fsynced. All **81 exact exchanges** are durably archived; no consuming
ACK is missing. Native tool session 69643 joins with exit 0, signal null,
no termination cause and no tracked leaks. Client and Chrome have actual
waits with exit 0; Chrome also has both pipe EOFs. All 34 known PID identities
are absent and all four locks are free before positive release at 01:53:24.

Sampling stopped after native and client joins, before workspace/root removal.
The receiver audit is disposed and fsynced with zero incoming signals. The
workspace is removed and the endpoint permanently retired. The queue retains
the nonfatal post-exit `unexpected message sliceDone` diagnostic; it does not
replace the actual exit and join evidence. Pinned serving also retains optional
build-info, unrelated desktop-media probes and absent type-library 404s.
No alternate LF2 media or runtime source was substituted.

Offline verification checks actual source reads, served pinned bodies and WAB1
bundles, immutable media and held diffs, source-input equivalence, queue history,
audio, guest Quit and full owned closure. Selected screenshots and recovery
instructions are retained; source and media are referenced rather than archived.
Only this note and its [route recipe](../perf/recipes/little_fighter_2/stock-gameplay-20261223/README.md)
are published. No benchmark box, worker or deployment was created; box ID,
state, expiry and stop receipt are all null.
