# Homeworld fresh fleet action: stopped before guest launch

The single fresh default-browser scope stopped during Chrome startup on
2026-12-24. The first refusal was the inner resource guard at
**12:09:31.351 UTC: 5,998,706,688 bytes free**, below the unchanged
6,000,000,000-byte floor. The native supervisor independently measured
5,998,649,344 bytes at 12:09:31.552 UTC and recorded `disk low space`.
The cause of the disk change is UNKNOWN. No retry or manual recovery occurred.

Evidence: `scratch/runs/P3-homeworld-fresh-fleet-action-20261224/`.
ROOT registered this assignment at 12:07:45.598 UTC, with a whole-task
deadline of 13:22:45.598 UTC. Its existing guardian PID1813692/start193973595,
actual ROOT session83382, expiry15:01:36.847Z was verified and left untouched.
Higher P0–P2 work remained documented as blocked or held.

## Qualified preparation

The initial pull passed. Published main was
`5ea66ec27359069e17ca56b12656961d54f60b8c`. All 188 actual compiler reads
(176 distinct paths), 165 WATX input facts and the recorded runtime/import
configuration matched this published main. The canonical module was qualified
by reference only: `scratch/runs/P1-diablo-published-queue-gameplay-20261222/current.wasm`,
2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
It was never served or executed in this scope. Dirty physical
`build/wine-assembly.wasm`, foreign WIP and the untracked static-pins helper
were excluded. No maintained code changed and no new full-build claim is made.

All 17 local media pins were rehashed against the parent preflight, including
the external manifest's 15 members. The EXE and manifest match the documented
historical hashes; historical comparisons for the other 15 files remain
UNKNOWN. Published registry and generated file-size pins matched. No media
was downloaded, extracted, copied, modified or reconstructed. No installer,
new terms, old save, snapshot, capsule, guest disassembly, memory probe,
guest-state read or patch was used. Intended controls implement the Win98
guest APIs, never capture a real user's input.

Final caller wiring and all seven caller syntax checks passed under
Node24.18.1 with `NODE_OPTIONS` unset, before the launcher. Every static,
media, support and module response pin was checked through the maintained
pinned reader. A finite host-only TTY probe received two lines and exited0.
The launcher retained the physical heavy-runtime and slot1 leases; ROOT's
guardian covered both the 3600-second runtime and 20-second cleanup bound.
Admission passed at 12:09:27.517 UTC with 6,002,970,624 bytes disk and
4,920,082,432 bytes available RAM, above the exact 6e9/2.5e9 floors.

## Observed limit and closure

Chrome was created, but startup was cancelled before `Browser.getVersion`,
page target creation, emulator navigation or Launch. There are no current
game screenshots or guest input events. Single Player, default Kushan,
training alert, fleet arrival, visible owned-ship selection, movement or
collector consequence, progressing mixed audio, balanced guest input and
normal guest Quit are all UNKNOWN. Full client finish was not reached.
The earlier December12 mission-loading result remains historical.

The queue failed honestly with parent cancellation/completion UNKNOWN.
Its browser child exited1; Chrome was joined with SIGTERM and both output
pipes at EOF. Browser cleanup recorded no errors. Both controller streams
reached actual EOF, gzip finish and fsync; their compressed logs decompress.
Native supervision exited1 with `leaked:false`. All seven recorded runtime
PIDs and the owned process group were absent; all five physical leases were
free. The task-owned short disk-backed `/tmp` workspace was removed.
Postflight verified all 17 tracked foreign WIP files and all 17 media pins
unchanged. No endpoint was contacted after failure. The board watcher was
separately joined during closeout.

`README.md` gives read-only recovery, `owned-callers.patch` preserves the new
run-specific inputs, and `foreign-before.binary.patch` records excluded WIP.
`result.json` is written last. No causal emulator defect, gameplay, audio,
performance, normal guest exit or clean full-client completion is claimed.
No Boat box was created: box ID/state/expiry/stop receipt are all null.
