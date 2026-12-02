# System Shock 2: fresh original gameplay and strict capsule, 2026-12-02

Tasks T-3446ed2f and T-797f7d86. Nonpublic evidence:
`scratch/runs/20261202-systemshock2-fresh-capsule/`. Suite preparation:
`scratch/perf-suite/system_shock2_demo/fresh-20261202/`.

This task uses the registered original promotional demo for Windows emulator
compatibility and performance preparation. Inputs control only the guest game.
No deployment, game/config patch, imported save, Wine reference run or rejected
GetCaps/input-filter/clipboard/toolbar/hit-test action was attempted.

All 37 original files (36 browser-manifest entries plus the registered EXE)
were verified before fetching or running. Sizes and SHA-256 values match the
retained extraction and prior original inventory. The EXE SHA-256 is
`029d79335d77d5d1e60cee53b27018ad8178a3e8e4de5a3c29d1b29f462b528c`.
Nothing was fetched. Actual launch uses `c:\shock\shock2.exe` with CWD
`c:\shock`. A run-local inventory EXE path had an escaping typo; the original
receipt is preserved and `media-path-correction.json` explains it. Actual loader
paths and all file-byte hashes were unaffected.

The current compiler freshly read all 152 source inputs with matching
before/actual-read/after hashes. Its fresh named module is
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`;
the actual snapshot twin is
`5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
Actual native construction and host reads were checked, with exact Git and
foreign-WIP recovery patches retained. No historical module or snapshot was
executed. The full locked build passed. No emulator code was edited.

## Personally inspected fresh ordinary route

The first run used the default service clock, cooperative threads, 100000
blocks per batch and entropy 3446. Complete composited canvases show:

| Batch | Ordinary control / inspected state |
| --- | --- |
| 100 | Main menu; New Game hover/down/up at 100/105/110, (480,50) |
| 240 | Difficulty; Start Game hover/down/up at 240/245/250, (375,296) |
| 350 | Welcome; Continue hover/down/up at 350/355/360, (490,435) |
| 460 | Key reference; Continue down/up at 460/465 |
| 965 | Transfer/loading |
| 1765 | Textured first-person corridor |
| 1817 | W held 1766..1816: visibly nearer blue doors; Ramsey caption appears |
| 1878 | Further W held 1817..1877: closer to closed doors |
| 1908 | Ordinary right click at 1878: doors still closed |
| 1993 | W held 1908..1988: immediately in front of doors |
| 2053 | Existing guest right-button hold 1993..2003: doors still closed |
| 2098 | D held 2053..2093: viewpoint turns back along the corridor |

Movement, turning and the location caption are established. Door opening,
training completion, audio and browser behavior are not established here.

A subsequent controller tick-size request failed because the default service
clock cannot change its batch tick size. The controller closed the entire
scope immediately; native exit 0/no leaks does not establish a saved snapshot.
Requests after that failure were never executed, and no stale endpoint was
contacted. `excluded-ordinary-seed.json` preserves the failed preparation.
A separate fresh original boot with 200 ms configured at launch was queued for
maintained S/A/C/R at 1766..1816; there is no duplicate snapshot-load argument.

Capture work waits for explicit recorder-owner RELEASE and fresh source pins.
The recorder owner's stable reader RELEASE was announced at 16:17:01 UTC.
Final capsule status and closure are recorded below when the bounded work ends.

## Fresh snapshot qualification

The maintained verifier's separate original boot saved S at 1766 and continued
through 1816. C and R each explicitly loaded that newly saved S once. No base
snapshot-load option could supersede either path. A/C all 512 MiB match:
`28fe68de:ce1a4dd9`. All 2,194,499 guest crossings and digest
`bf12520d:6037805a`, all 19 host parts, and both final canvases agree. Both
canvases were personally inspected and show the approached doors/Ramsey caption.
All 22 non-META snapshot chunks match on R. The redundant R snapshot was removed
only after reconstruction with retained `R-meta.json` reproduced its complete
file SHA-256.

An independent native-instance observer checked all 4,323 mutable globals of
all five actual instances, including the two retired instances sharing tid 2,
at both endpoints. Starts match the snapshot and A/C ends match one another.
Raw start/end memory hashes also cover the entire 512 MiB. All actual source
reads and native module bytes are pinned; `verify-all-globals.json` retains the
identity ledger and checks.

After the recorder owner's explicit 16:17:01 reader RELEASE, new source pins
were taken for the supported producer. The tiny control uses one guest batch,
1766..1767. Its export scan seed includes all nonzero S pages, all 48 live HOST
allocation buffers (including zero buffers), and current compiler input-state
regions: 1,051 chunks / 68,878,336 bytes. Future allocations are tracked through
both mapping endpoints. All impure imports and pure probes retain full-memory
scans. There is no light-export override, writer-only import exemption,
excluded hash region, loose mismatch, settings override or flush. Strict FULL
and raw all-instance/all-memory endpoint checks must pass before any full
window is admitted. No failed historical policy or capture is reused.

## Final capsule exclusion and closure

The tiny scope acquired a slot at 16:25:48 UTC. Its independent disk guard
observed 1,685,245,952 free bytes and stopped the scope at 16:25:50, below the
1.7 GB reserve and above the 1.5 GB hard floor. Native cleanup sent TERM then
KILL to the remaining guest and reported no leaked processes. There was no
subsequent runtime, stale endpoint contact, smaller-window retry, recorder
repair or relaxed check.

The raw file contained a truncated initial SNAP: 12,288 complete pages followed
by a declared 2,841-page chunk with insufficient remaining words. It had no
complete END. The 58,720,256-byte unusable prefix was SHA-256 catalogued and
removed for headroom; `excluded-tiny.json` retains its hash, header and precise
truncation. The first original CLI boundary and raw mutable globals of all five
instances remain, but there is no ending boundary or qualified guest-time /
presentation denominator. The killed guest could not flush its final actual-read
audit, another reason this attempt cannot qualify. Strict FULL was not run.
No synchronization failure or emulator regression is inferred from this
resource termination.

The full 1766..1816 / approximately ten guest-second configuration is retained
but was **not launched**, because the tiny strict FULL prerequisite remains
unqualified. The new suite subdirectory contains an explicit `game-preparation`
recipe and immutable receipt hashes, under
`fresh-20261202/system_shock2_demo/`. The current maintained loader accepts it
only with `allowPreparations:true` and refuses normal measurement admission.
The earlier canonical preparation remains unchanged; no quiet queue entry was
created. `suite-validation.json` pins the actual current loader and its sources.

Fresh original movement, turning and complete snapshot equivalence passed;
the requested ten-second strict performance capsule remains excluded. No CPU,
wall-FPS, audio or browser qualification follows. No benchmark box was created:
box ID, state, expiry, create/delete/stop times and stop receipt are all null.
All owned scopes and helpers are checked closed before publishing `result.json`
last. Foreign WIP and original game files are preserved.
