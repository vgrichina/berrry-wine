# Two native Workers: APC delivery and isolation (5732)

This is Windows 98 emulator compatibility coverage for guest APCs, thread
handles, event waits and callback stacks. The PE is independently authored;
no original game, host input, Wine reference or Windows parity claim is involved.
Evidence is in `scratch/runs/native-apc-isolation-20261214T5732/` (ignored).

5708 repaired native alertable sleep notification; 5720 repaired native parked
event-wait APC preflight. The new two-worker fixture is already correct with
those fixes. No production code, notification policy or lifecycle code changes,
and no causal source reversion is warranted.

Run with Node 24 and a built module:

```
node test/test-native-apc-isolation-5732.cjs
```

`ISO5732_EVIDENCE` retains output; `ISO5732_WASM` selects a built module.
Tracked tests never read retained runs. Every launch records consumed PE,
module and relevant helper/producer SHA-256 values before execution, requires
stable sources/module through completion, and uses the ordinary CLI checked
PE loader (`stageAndLoadPeOwned` / `checkLoadPeEntry`). Raw PE/module bytes are
retained separately from bounded metadata, never expanded into JSON arrays.

Both serial and actual parallel CPUWorker modes exercise the same PE:

- Main creates two returned thread handles, their valid DuplicateHandle aliases,
  distinct unsignaled manual-reset events and per-thread stack sentinels. Both
  TID2 and TID3 must have actual native parked records with no local instance,
  distinct owner Workers and 16-byte Ex wait frames before readiness.
- After QueueUserAPC through TID2's alias, only its public callback runs. Public
  TID/data/count, stdcall continuation, WAIT_IO_COMPLETION, sentinel and event
  TIMEOUT are checked. After two completed scheduler observations TID3 still
  has its original parked record and unchanged phase/count/event/stack.
- Only then main queues to TID3. Its once-only callback and public wait result
  pass while TID2's continuation remains valid. Later public SetEvent releases
  each new wait with OBJECT_0, without another APC; zero-time probes retain
  the manual-reset signaled state.
- The roles reverse: TID2 parks nonalertably on its own second event while TID3
  parks alertably. TID2's pending APC survives a scheduler turn and TID3's
  complete callback/WAIT_IO_COMPLETION/event probe, with unchanged TID2 wait,
  count, phase and sentinel. Public SetEvent releases TID2 normally; its later
  alertable entry delivers the deferred APC once. The unsignaled probe remains
  TIMEOUT. Both public continuations exit normally with their own DWORDs.
- Main releases separate final barriers, joins thread objects, reads exit codes
  and closes handles. Passive observers require actual CPUWorker exits and
  settled terminate promises, including process/event service Workers.

The observer only reads scheduler records and public guest state and releases
separate readiness events through ordinary `setEvent`. It never completes a
target wait, dispatches an APC, changes a target object, edits the inbox or
injects a callback. Actual owner preflight results are TID2/true, TID3/true,
TID2/false while nonalertable, then TID3/true. No optional callExport fields are
treated as credentials. Barriers avoid simultaneous APC/event precedence.

Eight separate public FAIL controls queue through the wrong target alias,
demand the wrong callback TID, change the DWORD, omit or duplicate a queue,
have a callback signal the other thread's event, corrupt the other thread's
stack sentinel, or queue to main and let main enter alertable SleepEx. Each
must produce public FAIL/254. The event and foreign-stack controls are caught
by main's public probes after the selected callback completes.

Each new isolation process takes all three emulator slots, nonblocking and
without holding partial locks while waiting. Unavailable admission is WAIT/75,
not a runtime failure. RAM must be at least 2500 MiB available and free disk
over 1.5 GB. Three guest contexts (main plus two CPUWorkers) have a conservative
1536 MiB context budget; these Workers actually share one 512 MiB Memory.
Process high-water RSS is recorded separately rather than conflated with that
reservation budget. Service Workers are not extra guest instances. Each scope
has fixed native-supervise primary/cleanup deadlines, actual close and both
pipe EOFs, PID/start-token absence checks and Worker exit/termination joins.

Focused validation covers 5720 serial/parallel, 5708 serial/parallel, APC/FIFO,
resident ReadFileEx, event waits, native suspended primary, CLI retirement,
codec/refusal and checked PE callers. The required full build uses Node 24 PATH
and `flock /tmp/wine-build.lock bash tools/build.sh`. Final results and any
shared-producer build prerequisite or publication blocker are in `result.json`.

No TID16, snapshot expansion, abnormal termination policy, external participant
policy, performance, CI or clean-module qualification is added. Five existing
Win98 oracle families remain unchanged. No Boat box is created: ID, state,
expiry and stop receipt are null. Foreign/frozen work and review anchors remain
untouched; this task owns only its new helper, test and note.
