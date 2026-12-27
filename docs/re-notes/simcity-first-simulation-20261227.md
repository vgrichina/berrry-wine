# SimCity Classic: simulation state and status font

Run: `scratch/runs/P1-simcity-first-simulation-20261227/`.

This task implements Windows 98 guest API/input compatibility. The original
nonmusic executable is examined only to learn the behavior the emulator must
supply. It does not capture real-user input or conduct security research.

## Published font correction

Fix `d8973bc678fb94a3e5539933f906515b6b2eb460` preserves an installed raster
family's realized positive cell minimum when style selection uses a scalable
substitute. The minimum comes from the bound installed strike, before DC
mapping. It does not impose a global 13px minimum, alter the requested LOGFONT,
or enlarge unbound scalable or unknown-family requests.

Original SCW entry 205 (`18:0134`) copies the `Helv` name at DGROUP `277c`,
requests weight 700, and searches descending positive heights for decreasing
`tmAveCharWidth`. The complete retained historical CLI trace records the final
request at height 2. Entry `16:135a` calls that chooser and `16:135f` retains
its font at `41c6`. The date painter formats eight characters and successfully
calls TextOut with length 8 in the same complete historical trace. These facts
identify a font realization problem rather than an empty date string; they do
not themselves establish current-runtime date advancement.

Published baseline module `cb16cc3b...` fails the new focused regression:
requested bold Helv height 2 realizes as 2 instead of its installed 13px cell.
The candidate passes on clean tail-call and compatibility modules. Helv,
MS Sans Serif bold/italic, and Courier retain their 13px cells; System retains
its distinct 16px cell. Anisotropic quarter scaling produces 3px and 4px
respectively. GetObject still returns requested height 2; Arial, Times New
Roman and the unknown-family fallback still realize at 2px.

The first candidate fixture incorrectly required hinted outline cell height
to equal logical realized height. The outline's cell is 12 for a 13px positive
request. The corrected test proves that the below-minimum and explicit full-cell
requests share the same hinted outline strike. The failed fixture log remains.

The first normal locked build failed because the new helper lacked mandatory
GdiFont variant attribution. An explicit selected-font attribution was added
to `tools/union-gate.js`; no gate predicate changed. The 38 union-gate contracts,
four focused font tests, and final normal Node24-PATH locked full build pass.
The three own source/test/gate paths were committed explicitly and immediately
pulled/pushed with strict SSH. All 18 foreign WIP files remain byte-identical.

The actual clean compiler receipt reads 167 source inputs from in-memory Git
plus the exact owned font overlay and 8 physical frontend inputs. All 175 were
verified against published main after the commit. No source tree was copied.
Clean modules:

- Tail: `c184e9f267c6735cff193584c86014fade492fc28fdc78f0fcaad3ed033ff368`, 2,999,102 bytes.
- Compat: `aede111e360f6847a90608233202e6871ff0bf83e8a0f29599319e7bf10e2b42`, 3,002,187 bytes.

## Original save/read provenance

`analyze-original-state.cjs` checks 20 exact instruction sites in original
SCW.EXE SHA-256 `02eef7a455028ba15909da11679985a022e6ed6cca57cb97586ce47bff4d47a0`.
It derives fields from the actual original read/write code, not differences
or guessed offsets.

At `20:0938..094a`, Save copies simulation counter high/low words from
DGROUP `3c96/3c94` into the block pointed to by `1974`, at block offsets
`10/12`. The six-byte descriptor table has a 128-byte header, six 480-byte
blocks, the 240-byte state block, and a 24,000-byte map block: 27,248 bytes
total. Thus the state block begins at file offset 3008. Helper `20:0000`
swaps the bytes in each word after the first 128 bytes before `_lwrite`.
Load invokes the same swap and restores the counter at `20:05b5..05c0`.
The resulting counter field at file offset 3024 is big-endian.

The unchanged imported RIVER save has counter 123. The original road author's
save on published `517756d7e` has counter 781: an increase of 658. The ordinary
cycle path increments this exact counter at `8:1ace`; New City initializes it
to zero at `38:0322`. This establishes advancement of saved simulation state
in that retained actual run. It does not establish city growth or correct
behavior of every simulation subsystem. The visible date was unreadable.

The same original code maps block offsets `64/66` to DGROUP `19ea/19e8` and
the status painter formats that value through entry 46. The saved field falls
from 20,000 to 19,980. This report does not yet independently attribute the
20-unit change to the two road charges. The exact save difference remains 67
bytes. The previously unknown bytes 3026/3027 are now identified as the low
counter word; the historical reports remain unchanged. RIVER's initialization
predates `517756d7e`; no corruption claim is made.

## Fresh original scope

ROOT granted a fresh native/browser scope at 01:09:02 UTC. Its unconsumed
handoff initially specified maxTaskModels=4, which the qualified caller refuses.
No runtime had started. ROOT corrected only that field to 2 at 01:10:03,
retained the original bytes, and left every window and guard unchanged.

The actual whole TTY session 11339 started once at 01:12:15 on published
`d8973bc67`. All seven leases were held before source/module/media pins and
browser allocation. The fresh client passed the nonce transport probe before
Boot. Threads were explicitly unchecked, and ordinary picker steps selected
SimCity for Windows 3.0. The final personally inspected image,
`picker-04-click.png`, shows that selection above an empty desktop; Launch
had not been clicked. No original SimCity guest was started.

At 01:14:16.631 the native supervisor's unchanged disk guard observed
5,999,636,480 free bytes, below its 6,000,000,000-byte floor. It terminated the
scope with disk-guard custody. The separate resource guard recorded
5,999,595,520 free bytes and its own boundary trigger. This is a resource-stop
failure before the game, not a game regression. No retry, stale endpoint
contact, manual cleanup, cap change, or guest progression/time write followed.

The actual whole tool joined exit 1. Launch and native joined 1, watchdog 0,
and the client and Chrome actually joined 0 with null signals. Browser outcome
is unfinished with cancellation SIGTERM. Client process exit 0 does not prove
actual client.finish; finish was never submitted or awaited. Whole stdout and
stderr reached EOF and gzip finish/fsync, but normal game joins are false.

`terminal-failure-closure-audit.json` verifies all 152 recorded runtime PIDs
absent, all seven leases simultaneously reacquired and released, 92 Git source
reads and 44 package-lock/SRI dependency reads, and all 18 foreign WIP file
hashes unchanged. The source freeze was released after that audit. The normal
success auditor remains unchanged and was not run against this failed scope.

New City, readable date/funds, construction, fresh save/reload, natural guest
Quit, complete raw host/alias/input retirement censuses, and actual awaited
client.finish are **UNRUN** here. Overlapping map/toolbox surfaces remain an
unproved separate rendering issue. The published font regression is tested;
its visible effect in SimCity remains unproved. A later independently authorized
fresh scope should use ordinary New City once and establish those outcomes.

Only 43 nonmusic original files were selected, with Music=No. SCWMUSIC.TSF
was excluded. Prior failed scopes and all consumed grants/endpoints remain
closed. The earlier saved-counter proof is separate retained evidence and does
not turn this failed fresh scope into an accepted game run.

## Resource and recovery facts

The four-model build allowance was corrected after guardian 2131200 actually
signalled the separate LF2 and Claw preparation actors on 2026-12-27 at
01:01:39 UTC. Those failures remain failures, with no final reports fabricated.
Only SimCity and Cave continue through all subsequent Wasm tests/compiler/full
build and game allocations. Guardian predicates, scripts and expiries remain
unchanged.

The actual guardian history is 19 distinct signal rows: original natural
receipts have 1 + 5 + 7 = 13 older events, and current guardian 2131200 has six.
ROOT independently confirmed this correction; earlier summaries of 18 are
superseded. Self-test signalsSent=0 is not a global no-signals claim.

The run retains the qualified 54-caller graph (99 edges), exact binding patches,
current dependency inventory, syntax freeze, changed-module binding controls,
original byte assertions and selected historical trace excerpts. Generated
runtime pins must be produced before their first read and a new ROOT grant
must precede allocation. No duplicate full build is required for ignored
caller bindings.

No Boat box was created: box ID, state, expiry and stop receipt are all null.

## Recovery and evidence

The source fix is recoverable from Git commit `d8973bc678fb94a3e5539933f906515b6b2eb460`.
The actual clean compiler receipt is `clean-candidate/published-compile.json`;
`clean-module/compiler-equivalence.json` binds all 175 inputs to published Git.
Modules are retained once in `clean-candidate/`. The runtime used those bytes,
not the physical build containing foreign WIP.

`owned-final-callers.patch` retains ignored analysis/preparation/runtime helpers;
`final-evidence-manifest.json` pins the selected evidence and helpers.
`original-save-field-proof.json` preserves all 20 instruction assertions and the
exact 67-byte save diff. The two saves stay at their original earned paths
named in that proof, with SHA-256 and length. Recreate original media from its
recorded nonmusic recovery recipe; never infer or recreate a missing trace tail.
The complete historical trace is referenced by path and stream SHA in
`historical-font-trace-excerpts.json`, with selected 155 rows retained here.

For future preparation, verify original executable/media pins, module receipt,
qualified helper graph and dependency SRI before using the retained callers.
Rebind a fresh namespace and actor identities, qualify changed bindings, and
obtain a current ROOT handoff with full route/cleanup/publication reserve.
Do not run `whole.cjs` or use the consumed handoff/endpoints in this namespace.
No source-tree snapshot, media copy, or frame series is required for recovery.
