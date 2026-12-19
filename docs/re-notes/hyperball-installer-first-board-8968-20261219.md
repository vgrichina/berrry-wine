# HyperBall original installer, bounded8968 — 2026-12-19

**BLOCKED at default destination acceptance, before licence/README or game.**
One ordinary unmodified original installer ran. Its title attributes
“HyperBall Shareware Version Installation (C) 1999 Xtreme Games LLC”. Accepting
the default `C:\xtreme\hypersw` destination caused a fatal guest `unreachable`
trap. The retained public host diagnostics do not identify an API or Win16
ordinal. No specific compatibility repair is justified by this evidence.

Evidence: `scratch/runs/hyperball-installer-first-board-8968-20261219/`.

## Original and observed route

Reused the original archive and already extracted installer **read-only**, from
`scratch/runs/hyperball-original-8928-20261219/`. No download, archive search,
duplicate extraction, substituted game, or extracted-game bypass occurred.

| Original | Bytes | SHA-256 |
|---|---:|---|
| `hypersw.zip` | 2799539 | `e9d5d88b7fe5968204908192c259dbafff25edbb51e6d201a40e9c11da96d6cc` |
| `package/hypersw.exe` | 2819250 | `585f28719af9630a3fdedf019077055421306954da8f42b50e01acf4b667b555` |

Both hashes were freshly checked. The prior [8928 note](hyperball-original-8928-20261219.md)
records the two-member outer ZIP manifest and CRC/closure verification.
The period BBS catalog/DIZ is mirror provenance, not publisher byte
authentication. The installer title is now direct original-UI attribution to
Xtreme Games LLC; a numeric version, personal author name, licence, trial terms,
README, and complete installed payload manifest remain **UNKNOWN**.

The first scope admitted at **03:17:49.248 UTC** with 2117349376 bytes free and
4981260 KiB available RAM. It held all three existing emulator locks in
ascending order, using nonblocking whole-set acquisition. Its queue and scope
each had a fixed 600-second limit. Installed Chrome 151.0.7922.108 used a fresh
disk-backed profile, normal browser defaults and Worker execution.

The welcome text said this program would install the HyperBall shareware
version. The small welcome dialog's buttons were not visible in the capture;
an initial mispositioned click did not advance it. A balanced Enter press
selected its normal default and opened **Select Destination Directory**.
The default path was visible and left unchanged. A balanced click on that
dialog's visible **OK** button at 03:18:31.491 UTC immediately preceded the
fatal trap at **03:18:31.587 UTC**. The first scope closed; there was no second
original, retry, extension or stale endpoint contact.

`events.jsonl` and `ui-review.json` retain the normal window-title/text logs and
the fatal diagnostic. Neither names an unimplemented API/ordinal. Source-only
inspection found that the generic Win16 unimplemented dispatcher has its own
marker/packed-key diagnostics; those are not established in this run's log.
That does not establish a decoder, selector, API, installer or media defect.
No speculative handler, silent-success stub or unrelated repair was added.

The tiled paddle/brick **Ready** artwork is the **installer background**, not a
running game board. Installation completion, player-owned paddle/ball action,
brick/score consequence, audio and normal guest Quit are all **UNVERIFIED**.

## Precise next evidence needed

A real Windows VM capture of **this exact installer**, through ordinary default
destination acceptance and its licence/README/author UI, is needed to establish
the expected next screen and permitted trial route. Supply the original author
documents from the exact laptop media if available. There is no demonstrated
identity contradiction, refusal of trial permission, or no-RE clause in the
screens reached; none is inferred from absence. Gameplay was not attempted
without the terms. No Wine oracle was used.

All input and diagnostics served Windows 98 emulator compatibility. There was
no guest disassembly, code/data inspection, memory dump, patch, registry/save/
installation seed, settings/clock/audio/renderer change, or real-user capture.

## Build, lifecycle and publication

The initial required strict pull fetched `origin/main` but refused to merge
because foreign `src/07d-uop-engine.wat` and `src/07e-uop-compiler.wat` would be
overwritten. Both files and all other foreign WIP were preserved. The checkout
was **not synchronized**. The runtime instead used the authorized canonical
Git source view at **39c90eb257055a6e48569868c179b0a865473099**, with no owned
production overlay. Canonical source reads, streams and source/review directory
enumeration excluded foreign WIP and used current published review anchors.

Node **24.18.1** full `flock /tmp/wine-build.lock bash tools/build.sh` passed
through that source view. The build, module/map/facts capture and provenance
verification occurred under the lock: **163** compiler inputs verified,
module SHA-256
`30b9b2fa7c5506ada901380a248fe5bfccb39aed3ff516f629543b1d3b5da6a7`,
map SHA-256
`2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`.
All **116** distinct recorded HTTP source/module/map assets matched their pins.
The exact retained module was served to the original. This is build/runtime
provenance, not a gameplay or API repair pass.

The existing native supervisor exited **1**, `leaked:false`, with no incoming
signal or disk-guard termination. Sampled minimum free disk was **2020085760**
bytes, above the 1750000000-byte runtime floor. Chrome closed **normally** with
code 0, close ACK, drained pipes and no cleanup signals. All 28 tracked children
plus the supervisor receiver were independently absent afterward; the fresh
profile was removed. Normal guest Quit/memory retirement was not established
before browser cleanup. The emulator locks released with their processes.

Performance preparation is **UNREADY**: no eligible gameplay window, snapshot,
WARP, measurement recipe or CPU/FPS claim. No benchmark box was created;
box ID/state/expiry/stop receipt are all null. No app registration, desktop/public
assets or deployment. This note is the only tracked change; publication status
and exact local commit are recorded in the run's `publication.json`.
