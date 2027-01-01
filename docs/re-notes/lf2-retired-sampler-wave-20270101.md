# LF2 retired-worker observation closure, 2027-01-01

The run-owned caller is repaired and its complete consumer controls pass. One
fresh stock LF2 run reached Stage 1 Easy combat and closed normally, including
both full retirement census/input pairs and exactly one separately awaited
finish. The overall gameplay goal remains unmet: the fresh final image has a
GO-right marker, but the zero-enemy transition and onward combat were not
captured. The live run also did not repeat observation-close after retirement;
that precise null-worker regression has complete consumer control coverage,
not fresh live reproduction. This is a preserved shortfall, not a green result.

This work implements emulated Windows game compatibility and ordinary guest
input, not real input capture. Evidence is retained in
`scratch/runs/P1-lf2-retired-sampler-wave-20270101T1340/`.
The failed1310 scope remains failed and immutable; it was neither retried nor
relabeled. Its ordinary Escape exited the guest naturally, but a second
observation-close dereferenced null `guestWorker.link`, leaving only one census
pair, zero actual finishes, and whole exit 1/null.

## Caller repair and controls

Only the fresh run-owned `browser-driver.cjs` changes the closure behavior.
The previous unconditional `new WeakRef(w.guestWorker.link)` is replaced by:

```js
if (!w) throw Error('owned guest unavailable');
const prior = window.__lf2Lifetime, link = w.guestWorker?.link;
window.__lf2Lifetime = {
  weakLink: prior?.weakLink instanceof WeakRef ? prior.weakLink
    : link ? new WeakRef(link) : null,
  renderManagerWasCreated: !!prior?.renderManagerWasCreated
    || !!w._renderWorkerManagerReady
};
```

The state expression maps an explicitly observed absent weak link to null;
unobserved ownership remains undefined and is rejected. Repeated closure keeps
a prior WeakRef and the renderer-created observation. Passive/perf readers still
close and drain; no strong guest-worker diagnostic reference persists. All
retirement, ownership, input and natural-exit assertions remain in place.
The executed driver SHA-256 is
`80cc9963b5f6b9771a7e476ae0fb0a4d95d6a290404130fd80373c5ff4d13ef7`.

Pinned Node 24 `test-complete-closure.js` passes 20 checks through the actual
handler, cleanup and session consumer. Live-then-retired and already-null cases
both produce complete RAW16host7alias/input pairs, explicit natural state,
and one separately awaited actual finish; retained ownership and pending input
refuse before finish. Telemetry uses its actual stream/gzip/readback/fsync path.
Browser and join effects are synthetic in these controls.

Complete generated authentication controls pass 14 cases through the actual
binder, stage/launch producers and complete owner, including two admissions and
all 809 physical manifest pins before allocation. The exact actual Root stage
grant separately passes six inert requests; the exact actual runtime grant
passes 14 controls/two inert requests before the original starts. Those controls
make no network call or guest allocation. Final-pair, second-census and ordinary
Escape clock controls also pass. Local derivation/path/schema/test-boundary and
offline-verifier refusals are preserved rather than deleted.

## Fresh gameplay and closure

The fresh public picker and ordinary Launch start stock LF2 v1.9. The actual
compiled module matches current P01122 tail
`85a7f90ed9a6860cf00eaf607431248415f05674bee1f16aebdb29e9b22e36bd`.
The source binding physically matches 169 compiler inputs, 196 canonical files,
899 extended paths, FULL 53 build steps and all 14 focused checks. No production
emulator source changed. Four unused inherited synthetic native-fixture seeds
are omitted from this stage; no fresh native fixture campaign was admitted.
Historical reference 23572 remains historical only.

Fifteen named full screenshots were retrieved and personally reviewed. The
first post-title image still showed stock loading, so no menu input was sent
until a later fresh image showed the mode menu. Ordinary selection confirmed
Henry as player 3, Firen/Woody/Deep as three CPU allies on Team 1, Stage 1, Easy,
and the actual Fight highlight before Enter. No state, health or save patches,
cheats or snapshots were used.

`route-07.png` shows Stage 1-1 forest combat, four allies/HP2000 and two
enemies/HP74. Henry then received ordinary Right for three seconds and
Right+Enter for five seconds. `route-08.png` shows the GO-right marker,
four allies/HP1842 and the enemy indicator at seven/HP259. Natural damage is
preserved; CPU damage is not attributed entirely to Henry. All four allies
remain visible. The zero-enemy transition was not captured, so strict
first-wave acceptance remains unearned. No onward movement/attack was sent.

The local onward-plan deadline guard refused before publication or API. A
subsequent mistaken local runner invocation returned ENOENT for that absent
plan; it also made no transport request. The ordinary Escape reserve won.
Its acknowledgement at 14:14:32.325Z precedes the 14:16:32.250Z Escape deadline.
Explicit natural state then returned stopped/not running, process exit 0,
released memory, retired runtime, absent worker/managers, null retained link,
and released physical keys with pending input zero. A separate command awaited
actual finish exactly once. All 63 actual commands completed normally.

Both complete RAW16host7alias/input pairs pass, as do the actual final-state,
Chrome ACK close without signals, browser, queue, native and whole joins with
EOF/gzip/fsync. Original handle 29521 and whole child/watchdog 29533/29543 exit
0/null. The live sequence has only the reserve's pre-Escape observation-close;
explicit state and session.finish do not repeat it. Earlier broad live-fix
wording is corrected in `live-coverage-shortfall.json` and on the board.

Five actual initial RAM samples exceed 4.2 GB; 76 frozen runtime pins still
match. Twelve fixed early actual-guest samples and the separate stream-close
marker are retained. Instrumented audio clock advancement and nonzero signal
are observed; personally heard quality, busy and performance acceptance are
not claimed.

## Custody and recovery

Complete closed-file custody verifies 96 files/1,641,525 bytes through 194
Root RAW responses and 75 gzip checks. The author's 190 complete RAW responses
and all 76 frozen runtime pins also verify. All 88 local operation/phase joins
and the board watcher join normally. Final physical proof verifies all 932
literal rows and 117 task PIDs absent; PID 5957 is excluded only as the proven
retained platform API ancestor. All seven locks are simultaneously free, the
namespace has zero processes, the workspace and actual X1 are gone, and Root
has released the source freeze. The closed namespace remains Root's cache.

No guest endpoint, new original or lifecycle API is used after finish. The
known-normal closed final-audits read used only file transport (handle 34748);
no author API follows the custody request. This corrects the overly broad
zero-API-after-closure field in the preserved v2 request. The Root host is `bx_g8cp4mz2`, boot
`ec400299-f943-4af8-846a-030ddbdc1873`, expiry
`2027-01-01T16:36:30.354Z`. The host remains running/unarchived under Root at the 14:26:58.909Z physical
proof. This worker created no box, performed zero lifecycle actions, and has
a null stop receipt.

Git is the source archive. Recovery uses tested commit
`e4d6f9bc83096bfcb079154bee049794958cde63`, `relevant-binary.diff`,
`source-binding.json`, and each owned helper's `.new.patch` recorded in
`recovery-current.json`. Module/media pins and recovery sources are recorded
without source-tree snapshots or extra game-media copies. The exact closure
replacement above also records the narrowly scoped caller repair.
