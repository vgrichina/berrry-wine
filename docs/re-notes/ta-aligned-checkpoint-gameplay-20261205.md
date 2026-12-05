# TA aligned gameplay checkpoint and canonical replay, December 5

Run `scratch/runs/ta-aligned-checkpoint-gameplay-20261205T194113/` completes
[the existing Commander gameplay capture](ta-settled-checkpoint-gameplay-window-20261205.md).
This is Windows 98 WebAssembly emulator compatibility work. Ordinary input
controls only the emulated game. No maintained code changed, no startup route
was replayed, and no workers or boxes were created.

The retained `window-start.wasnap` really is S26980. Static comparison checks
every nonzero memory page, the zero-page set and every mutable global in all
four instances against the unchanged WARP SNAP. This is alignment evidence,
separate from normal restore.

One fresh original CLI game session normally restores S26980. Its same-batch
resave matches MEMM, GLOB, all 19 HOST chunks and DIGS byte for byte; only
META `savedAt` differs. This covers all 512 MiB and 13,884 nonzero pages.
Two PNG captures at S26980 are byte-identical and also match the prior settled
S26979 PNG. The original S26980 save did not retain a separate PNG. I personally
inspected the fresh restored Commander near (539,332), selected and Standby.
The session executes no gameplay steps, quits normally, and closes both EOFs.

The existing recording remains unchanged: balanced ordinary down/up edges at
S26980/S26981 order the Commander north toward (560,260). I personally inspected
the retained moving image, arrival near (550,250) at S27187, and the same location
with Standby at S27287. No combat damage or mission completion is claimed.
The immutable END covers S26980..27605, exactly 10,000 guest ms, 423 presentation
events and 3,126 run calls. Original writer-closed-before-quit, scanner exit0 and
both-EOF evidence is authenticated with the entire prior artifact manifest.
No old runtime endpoint was contacted or restarted.

Fresh V8 and SpiderMonkey engine processes pass strict FULL at BOTH endpoints:
all memory, all 4,411 mutable globals and all four instances. There are no
settings, loose comparisons or flushes; timing callbacks return zero. Each
engine acquires two weighted global slots. The new canonical recipe truthfully
names the now normally restored S26980 checkpoint and passes both maintained
`loadRecipe` and `projectCapture`. It lives under the run's
`canonical/total_annihilation_demo/`; the note-linked inventory entry is
`scratch/perf-suite/total_annihilation_demo/aligned-checkpoint-gameplay-20261205T194113.json`.
The frozen original recipe and previous rejected candidate remain untouched.

The harmless actual CLI fixture passes nonce, balanced input, small steps,
snapshot, PNG, END, writer FD closed before quit, exit0 and both EOFs. All
scanner threads are gone with its native process. Its separate scanner callback
JSON was overwritten by the later restore's guest-load audit; no fresh fixture
scanner exit-code claim is made. The original recording retains all four
explicit scanner exit0 callbacks. Both worker_threads spellings use the same
authenticated scanner wrapper. Thirty-five focused adapter checks pass.
The initial offline checker used Node 20, which cannot read retained zstd;
Node 24.18.1 is required. An initial static global-word check also compared
signed values with unsigned wire words; the corrected checker compares exact
u32 bits. These were checker errors, not restore or replay failures.

Admission/runtime/overall bounds remain 180/600/780 seconds; only one of two
permitted game sessions was needed. All owned native processes, threads,
sockets, private directories and watchdogs are gone; EOFs and slot release
are retained. Free disk stays above 1.5 GB. CPU is null and measurements are
empty. Box ID/state/expiry/stop receipt are null. Historical UNKNOWN,
UNQUALIFIED, previous SIGTERM sender UNKNOWN and rejected/closed scopes remain
unchanged. Checksummed recovery and the final result live in the run directory.
