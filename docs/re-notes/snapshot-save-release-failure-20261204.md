# Snapshot SAVE settle/release failure investigation, 2026-12-04

No concrete reachable SAVE release defect was established. Production source
and maintained tests were left unchanged. This investigates reliable
pause/save/continue for original Windows 98 games in the emulator; no guest,
WASM, Worker, browser, game, download, benchmark or Boat box was executed.

Evidence: `scratch/runs/20261204-snapshot-save-release-failure/`. The source
baseline is `e42fbc17e619c7aac48eee8ded8517ee7e4d3004` plus the retained
relevant binary diff; source hashes identify foreign WIP actually inspected.
The earlier writer repair `1590e6a6f` remains read-only. Its matrix was not
rerun. Node was v20.20.2.

## Reachable call path and release ownership

`test/run.js` awaits `snapLoop.top` before executing the batch.
`armRunLoop().top` in `lib/snapshot/run-wiring.js` calls
`session.atLoopTop`. Scheduled and controlled SAVE requests reach `trySave`:
registry settle, registry quiesce, Worker save, child-tree save, then session
save and the container writer. The outer `atLoopTop` awaits
`registry.release` in `finally`, including when settle rejects. SAVE is marked
done only after `trySave` returns successfully.

`registry.settle` and `registry.release` use the same topological `after`
ordering, with registration order breaking ties. The production registry has
one release registration: ThreadManager's `threads` state part. The other
thread parts (`thread-sends`, `named-events`) have no release hook. The
registered VFS, GPU, GDI, COM and render parts settle work but do not register
release hooks. Thus multiple independently registered parked parts and an
earlier release preventing a later release were not established as reachable.

The `threads` release first calls
`GuestThreadHost.snapshotReleaseSends`, clears `_snapshotSliceHold`, and
calls its saved hold closure. The former clears `_sendPark` and resolves the
native Promise created by `snapshotSettle`. The hold closure is idempotent,
clears the boundary, and dispatches still-owned active threads in insertion
order with their original arguments. It uses `_freeRunDispatch`, whose
production `_runWorkerThread` is async, and attaches rejection handling.
Neither release operation awaits a fallible external operation or returns a
rejecting Promise. No ordinary registered path making this hook throw was
found. A fabricated throwing release callback would make the outer finally
replace a SAVE error and stop registry release iteration, but that does not
establish a production defect and was not tested or patched.

The CLI has no free-run scheduler arm; the shared hold machinery is also used
by browser scheduling, whose snapshot entry point is not implemented. The
controls below exercise that machinery directly without claiming a browser
SAVE route. Child-tree request handling, restore, readers, admission and
decompression were not investigated.

## Finite controls and results

Inspected the existing thread-settle, VFS-settle, process-send and free-run
hold controls before authoring four additional run-local controls. They use
the actual session, registry, ThreadManager registration, GuestThreadHost
settle/park/release and hold closure. Tiny authored thread/send-step records
and an async slice recorder replace guest execution. A plain 64 KiB
ArrayBuffer supplies the memory serializer; no WebAssembly API is invoked.

| SAVE failure | Original error assertion | Separate release assertion |
| --- | --- | --- |
| thread `ioFill` rejects during real settle | Same Error object | Release safely completes before any hold was acquired |
| real host Worker-save path receives `{error}` | Exact production-created error message | Two parked send steps finish; two held slices dispatch in order |
| tiny authored part's `save` throws | Same Error object | Both sends and slices release; all hold/park fields clear |
| real writer open in a nonexistent parent | Same native filesystem Error object, ENOENT/open and temporary path | Both sends and slices release; all hold/park fields clear |

All four controls pass, and each separately asserts that the failed SAVE
was not marked done. The filesystem control observes and rethrows the exact
error from real `fs.openSync`, restoring that observation wrapper in finally;
it does not stub the writer. There is no output snapshot or temporary file
because its parent does not exist. Three held-work controls each exercise
two work items within the one real release part, without adding imaginary
release registrations or reordering production hooks.

`node test/test-snapshot-thread-settle.js` and
`node test/test-snapshot-process-send-browser.js` also pass. VFS-settle and
free-run-hold were read only; their memory/long-wait fixtures were unnecessary
for this bounded failure investigation. No full build was run because there
is no code change.

Two initial fixture failures are retained: the first fixture allowed free-run
rescheduling into missing fixture main exports; the second expected ENOENT to
name the destination instead of the writer's temporary path. The final
fixture disables automatic rescheduling with a stale host-step timestamp and
checks the actual native error identity/path. Neither failure was attributed
to production.

## Limits and cleanup

This establishes completion of the synchronous release hook and the authored
parked steps/resumed slice dispatch, not completion of arbitrary guest work.
Worker transport failures, infinite settle waits, original game execution and
browser delivery remain unmeasured. No release rejection case was invented.
Normal ordering and game execution semantics were not changed.

Evidence includes source recovery pins, relevant foreign WIP diffs, the four
control results and both related Node logs. All fixture work completes; its
finite watchdog is cleared and the owned board watcher is retired before
the final result. No production/source pins or foreign WIP were edited.
Disk stayed above 6 GB. Box ID/state/expiry/create/stop receipt are all null.
