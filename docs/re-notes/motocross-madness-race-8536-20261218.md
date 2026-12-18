# Motocross Madness original-media preflight, 8536

December 18, 2026. **UNREADY: all 311 registered original inputs are absent.
Recovery attempts did not produce a complete authenticated trial. No original
scope started, and no new throttle, steering, normal Quit or renderer-latency
observation exists. Missing media is not an emulator regression.**

Evidence: `scratch/runs/motocross-madness-race-8536-20261218/`.
Initial strict pull passed on main at
`a582bd04016adf6e2995cff9c067aa5397db1fbf`. Current registration, the main
game note, independent-sampling note and original-driving notes were read.
Historical forward displacement remains accepted separately; combined-input
ACKs and the renderer sample crossing release still do not establish steering.
The older responsiveness finding was not assumed to persist on current main.
Guest keyboard/DirectInput investigation would implement original game behavior
inside the Windows 98 emulator; no guest investigation was needed here.

## Tested media blocker

The current `APPS.mcm` manifest names 310 media files plus MCM.EXE, all below
`test/binaries/shareware/mcm/mcm_ex/`. Direct filesystem reads returned ENOENT
for every path. `media-preflight.json` retains the exact 311-path inventory.
The manifest-path fixture passes, establishing registration layout only.

The historical complete trial inventory totals 45,460,823 bytes. Its executable
is 1,029,632 bytes, SHA-256
`f0370d1d526be46eaf6ea5f941f185a393a8432baec695e1529f8672a314a71b`.
Neither executable nor complete inventory was recovered in this task.

The old [Microsoft trial URL](https://download.microsoft.com/download/motorcross/Trial/1.0/WIN98/EN-US/Msmcm.exe)
returned HTTP 404. [ModDB's trial listing](https://www.moddb.com/games/motocross-madness/downloads/motocross-madness-1-trial-version)
advertises `msmcm.exe`, 19,922,944 bytes, MD5
`33aec5f486ec870a94bf991aad23cfbf`; the actual download request returned
HTTP 403 with a Cloudflare challenge. No challenge bypass was attempted.

The [Zone mirror index](https://web.zone.sat.do/portal/hotgames) lists another
`msmcm.exe`. Its actual `/portal/hotgames/file/msmcm.exe` response was only
8,388,608 bytes, SHA-256
`29968a9820023b1a3c481fa0bbf0970245f6b810837be7e7333599999f8e07df`.
7-Zip reports **Unexpected end of archive**, checksum error and PE physical size
19,928,352 bytes. A range header probe for bytes 8388608–16777215 returned
HTTP 200, Content-Length 8388608 and no Content-Range. This does not establish
recoverable missing bytes. Nothing was extracted or run. The owned truncated
download was removed after recording its identity and listing. The alternate
ZIP link was inspected by headers only; it was not used as substitute media.

The exact missing paths and executable identity were posted on the board for
laptop sync. The next prerequisite is the complete original registered trial,
verified against the historical executable identity and a full media inventory.
Retain the install-root hierarchy; do not duplicate scenes at C root or invent
an installed tree from partial bytes. Then pin canonical Git plus own runtime
inputs/module/map under the build lock, excluding foreign WIP, before a fresh
ordinary-browser attempt with independent balanced release and during-hold
scene samples.

## Scope and closure

Initial free disk was 1,938,755,584 bytes, below the 2,000,000,000-byte original
admission floor; the later recorded media preflight had 2,042,417,152 bytes and
5,113,757,696 bytes available RAM. No original was admitted and no emulator
locks, browser, guest, server, profile, snapshot or external box were created.
All measured disk samples exceeded 1.5 GB. Box ID/state/expiry/stop receipt are
all null. Both original allowances remain unused by this task.

No production code, controller, clocks, quality, app registration, DESKTOP_APPS,
foreign WIP or review was changed. No build was needed or claimed: no module
was compiled or executed. Manifest validation and perf-suite preparation
validation pass; the preparation is also refused as a runnable measurement.
The [perf entry](../perf/recipes/mcm/race-8536/README.md) contains zero runnable
measurements, no gameplay WASNAP/WARP and no CPU/FPS claim. Existing historical
release workloads are unchanged. Publication and delivery receipts are retained
in the run; `result.json` is sealed last.
