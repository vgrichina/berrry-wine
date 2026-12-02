# Disciples II visible browser battle — 2026-12-02

**Stopped at storage reservation before build or browser launch. Browser victory
and sound remain untested.** This is an environment prerequisite, not a
demonstrated browser or emulator defect. Evidence:
`scratch/runs/20261202-disciples2-visible-browser-battle/`.
Tier A request: `T-c2cdfca7-6fdf-4927-aa08-823742849143`.

The initial `df -B1 /home/user/wine-assembly /tmp` reported **1,536,286,720
bytes available** on their shared filesystem. This attempt used the newly
authorized **1,520,000,000-byte guard** and **1,500,000,000-byte hard floor**;
it did not reuse the previous 1.8-GB admission rule. The selected reservation was:

| Component | Bytes |
| --- | ---: |
| Guard retained free | 1,520,000,000 |
| Selected-evidence cap | 4,000,000 |
| One fresh module, sized from existing output | 2,624,624 |
| Build workspace allowance, one existing combined.wat size | 26,646,578 |
| Bounded fresh Chrome profile allowance | 80,000,000 |
| Required available space | **1,633,271,202** |
| Shortfall at admission | **96,984,482** |

The workspace/profile allowances are conservative reservations, not measured
peak usage or proven minimum Chrome requirements. Even the module, evidence
and workspace allowances exceed the 16,286,720 bytes available above the guard
before reserving a profile. No smaller safe profile/workspace bound was established.
The final task instruction disallows `/dev/shm`; no profile, cache or media was
copied there or elsewhere. No admission polling, waiting for disk recovery,
build, module copy, emulator slot acquisition, server or game allocation followed
the failed reservation. Read-only preparation was monitored separately through
its closure, without reconsidering the terminal launch decision.

## Verified prerequisites and intended route

All **128 installed originals** match the previous retained sizes and SHA-256
pins, including original `discipl2.exe`
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
Node **24.18.1**, maintained-probe Puppeteer **25.7.0** launch/connect exports,
and `/usr/bin/google-chrome --version` (**151.0.7922.108**) were verified.
Chrome was invoked for its version only; its process close receipt is retained.
No download, installation or browser session occurred. The current DirectX
source matches allowed SHA-256
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Git HEAD, relevant tracked/untracked binary diffs and source hashes are retained;
the existing module is identified as unexecuted, not as a fresh or loaded build.

The [first-victory note](disciples2-first-victory-20261202.md) supplies control
guidance only: Single Player / New Quest / The Search for Timmoria / Undead
Hordes / defaults / Huun'reh / story confirmations; select leader, plot and
confirm eastward movement, then plot and confirm the northeast encounter at
476,144 in the 800×600 guest canvas. The proven CLI attack targets were 480,242;
242,359; 483,392; 483,392, with a personally reviewed state before each attack.
Its XP +25 and surviving leader are prior CLI evidence. Browser input must
independently establish each consequence through ordinary visible controls;
CLI batch counts cannot certify browser pacing or success.

No screenshot or audio sample was captured or personally reviewed in this
attempt. Audio is **unobserved**, not silent or verified audible. There were
zero game inputs, ACKs, browser/native game processes and stale endpoint
requests. No historical module, imported save, guest patch, cheat or forced state
ran. Input and binary inspection in this project serve compatibility engineering
for the original Windows 98 game inside the emulator. No rejected action was
retried, and the excluded census file/watcher were untouched.

## Preparation and closure

All pre-existing Disciples II perf artifacts, including the canonical recipe,
are hash-preserved. The new read-only app-named entry is
`scratch/perf-suite/disciples2_demo/visible-browser-battle-20261202/disciples2_demo/recipe.json`.
Maintained `loadRecipe` rejects it by default as PREPARATION and accepts it only
with `allowPreparations:true`; the canonical loader passes. No recording or CPU
is inherited. Missing gates include actual browser gameplay/audio, representative
snapshot/exact twin, full-memory/crossing/host-part A/C/R and exact roundtrip,
complete approximately ten-second WARP/END/sidecars, strict FULL replay/all
mutable globals with negative control, independently verified guest duration
and presentation count, actual loaded provenance, and quiet both-engine CPU.
All release gates remain UNKNOWN; no ops CPU/FPS or benchmarking was performed.

This documentation-only finding is published with explicit owned paths. A full
build and runtime tests were not run because their reservation failed; no code
changed. There is no runtime to resume. A future authorized attempt needs the
selected reservation available, renewed checks before a full locked build and
game, two nonblocking weighted slots, integrated disk guarding, and a fresh
finite browser scope. No public deployment, worker or Boat box was created;
box ID/state/expiry/create/delete/stop receipt are all null. Evidence `result.json`
is written last after publication and owned helper closure; ownership is released
on the append-only board and this single task stops.
