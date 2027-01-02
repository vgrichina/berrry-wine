# SimCity: attributed one-batch recorder responsiveness defect

**OPEN: reproduced and attributed; no causal repair claimed.** Evidence is
`scratch/runs/P2-simcity-onebatch-20270102T1350/`. The one authorized diagnostic
original is closed. Prior1334's ctl169/8003 failure remains CLOSED FAIL.
Guest input and read-only state inspection serve Win98 emulator compatibility,
not real-user input capture.

The retained prior failure, source and logs were examined first. Its gzip
prefix stops inside SNAP's2826-page payload: it does not contain a crossing
trail from which to identify the innermost work. The original source therefore
does not establish which crossing consumed that historical deadline.

The fresh original uses Node24.18.1, unchanged472a/aa89 modules, all168 compiler
inputs, maintained controls, serial scanner0, live presentation and the GDI
display audit. The genuine27248-byte July1906 `3f449046…` city is imported and
ordinarily loaded; export matches its bytes. The reviewed later display shows
August1906 and the developed city. The early PNG still showed the title screen;
that image alone did not establish Load. This is a fresh ordinary reproduction
of the failure class, not an exact replay of prior1334's state: an additional
export/step, different PNG cuts and omission of its later245:340 road gesture
change the route. No new paid-road consequence is claimed here.

Only run-local diagnostics change: a preload enables the recorder's existing
`progress.js` side buffer, sampled by a host-only diagnostic thread. It neither
reads guest memory nor changes scan policy, command completion or deadlines.
The serialized controls complete178 exchanges, every pre-record step≤100 and
every recording step=1. There are no held input edges or diagnostic evals.
SNAP8000 and ACK8017 are actual. Next ctl179 requests exactly step1 from8017
and exceeds the unchanged30000ms total ACK deadline at13:56:24.641UTC.

The retained progress union contains every sequence1..68913 with zero missing
events and zero cursor loss. One transient unavailable slot is recovered by a
later sample. All297 samples during the failed request's final30-second
interval are in `scan-search`. The last sample before its deadline is inside
the `get_window_rect` import under export `menu_paint_bar`, with951 scan searches
since MARK8017 already entered. The same batch reaches1067 searches before
KILL; no MARK8018 or completion ACK is observed.

The completed outer `run` in this batch contains452 scan searches, including
236 around `svc_flush` and200 around `get_window_rect`. Its following menu
paint contains404:214 `svc_flush`,172 `get_window_rect`,14 presentation,
2 upload and2 menu-export searches. It completes after the deadline, during
TERM grace. These are counts of complete-memory searches, not measured bytes
of bus traffic or final CPU/FPS numbers. The event trail establishes continuing
scan work rather than a stuck guest/native body or a scanner-worker wait;
there are zero scanner Workers in this run.

The source explains the amplification: `record.js` defaults to scanning all
exports and synchronizes writer imports; `dirty-chunks.js` searches the full
512MiB memory against its shadow. The service clock adds `svc_flush` crossings.
Menu drawing repeatedly requests surface dimensions through `get_window_rect`
in `gdi_window_surface_dimensions`. The batch ACK waits for this synchronous
work. This attributes the reproduced responsiveness defect to full-state
crossing-scan amplification across guest execution and painting. Reducing a
caller's step count cannot subdivide this one callback; no batch-size change
is claimed to repair the menu callback either.

No bounded causal source repair was established. No pure/range waiver, weaker
memory/global check, deadline extension, binary/save/fingerprint patch or
metadata rewrite is introduced. Focused code regressions and normal locked
FULL are UNRUN because no tracked code changed. Strict full endpoint replay
is UNRUN: there is no END, recorder report or transport manifest. The partial
WARP and SNAP journal are diagnostic evidence, not a suite candidate; window
guest milliseconds, presentation events and logical frames remain null.

Queue TERM then KILL after3seconds closes the CLI with null/SIGKILL. Native
exit1/signal-null/terminated-null/no leak, all4 owned PIDs absent, slot2 free
and both pipes' EOF/gzip-finish/fsync are audited. Ordinary Exit FAIL and zero
maintained finishes remain explicit. Minimum observed RAM is3014393856bytes;
disk7956922368bytes. No endpoint is contacted after failure and no second
original, verifier, FULL, worker agent or box is started. The heavy slot is
released; source delta is zero, all43 original nonmusic assets verify, and
foreign staged Simdead50 plus ROOT/Cave work are preserved. Sound independently
remains OPEN pending owner real-Windows8317; no music/device changes. Box id,
state, expiry, creation time and stop receipt are all null.
