# SimCity 2000 Demo: residential check not reached (2026-12-13)

**UNKNOWN: no residential placement was established.** One fresh browser
scope failed in the harness before Launch delivery. Puppeteer's
`page.click('button[onclick="launchApp()"]')` rejected with
`Node is either not clickable or not an Element`. No Load Demo City,
neutral treasury/map baseline, zoning tool/density/quote, ground input,
settled zone or construction debit was observed. This is a harness failure,
not evidence of an emulator defect. No second browser/original, patch,
historical state, snapshot or stale-endpoint continuation followed.

Evidence: `scratch/runs/simcity2000-browser-first-residential-zone-20261213T5384/`.
The earlier [browser road result](simcity2000-browser-first-road-placement-20261212.md)
remains separate evidence; it does not establish residential zoning here.

All 46 installed payloads plus the manifest match 4448's retained 3680
path/size/SHA-256 pins, before and after this attempt. The manifest contains
45 members. The shared `test/binaries/tlbs/stdole2.tlb` also matches 4448.
The source installer remains absent: source-package authentication and native
installer acceptance are unproved. No download, installation or new terms
acceptance occurred.

Preparation used published Git revision
`3df923c7a79328313eb89705689d9ad415265af7` through read-only Git reads,
excluding concurrent/frozen WIP without rewriting shared files. A Node
24.18.1 compile under the nonblocking build lock passed; compiler/build
fingerprints and all 160 compiler inputs match that revision. This was a
prepared module only: **no WASM module or game payload was served or executed**
in the browser scope. All 173 successful static responses match the pinned
published bytes. The physical shared checkout was dirty; no clean shared-tree
or final-published-module identity is claimed.

The registered app still specifies 100000 blocks/s and an indexed desktop.
A fresh private browser profile was used. Actual Worker memory, deadline
clock, indexed rendering and audio were not exercised. The pre-launch shell
reported `crossOriginIsolated=false`; its optional 404s were not used as the
terminal condition. No configuration, city, save, candidate or production
source change was made. No full build or new tracked regression was needed
for this notes-only outcome.

Admission had 5,323,112 KiB available RAM, 4,398,104,576 bytes free on /home,
and one nonblocking emulator lock. The fixed primary bound was 720 seconds
with 30 seconds for cleanup; it was not extended. The attempt ended after
about 17 seconds. Browser exit was 0 with stdout/stderr EOF, server closure
and profile removal. Native supervisor, actual outer terminal and lock wait
returned **1**, with `leaked:false`; all 29 recorded native/primary identities
were absent afterward. Native runtime output went to an owned regular file,
not pipes. The cleanup-local `closed.failed=false` does not override the
recorded exception and nonzero primary result.

**Primary Stop custody is missing:** `stop-ack.json` is null. Guest memory
release is unestablished, and this route stays parked. Process absence and
profile removal are not substituted for a host Stop acknowledgement.
The supervisor samples descendants; its receipt does not prove complete
unsampled-process discovery or nested renderer/audio retirement.

Static preparation also retained an initially incorrect compiler-input path
mapping, a post-close `/proc` read of an absent process, a verifier variable
collision, and an overly strong free-slot assertion after another worker
could reuse the slot. Corrected offline checks do not repair or repeat the
closed browser attempt.

No population, services, evolution, save persistence, full playability,
audio fidelity or performance result is claimed. No workers, Wine, Python,
Windows oracle, deployment or external Boat box was used. Box ID, state,
expiry, create/delete times and stop receipt are all null.
