# D3D9 indexed UP source lifetime investigation (2026-12-04)

Stopped at the requested oracle gate. No defect was reproduced, no new test
was added, and production remained read-only. This is Windows 98 emulator
compatibility work: guest D3D9 draws consume the guest program's data.

## Existing coverage inspected first

- `test/test-d3d9-gps-cpu.js`, cases B and F, exercises indexed UP fan
  expansion and a large INDEX16 draw. Its frame helper presents and reads
  pixels before the next caller-data write. It therefore does not prove
  survival of an overwrite between DrawIndexedPrimitiveUP and readback.
  Its references are expanded draws or retained old-emulator frames.
- `test/test-d3d9-gps-frame.js` checks DrawPrimitiveUP and literal inside,
  outside and edge pixels after executor readback. It is not indexed UP.
- `test/test-gps-coherence.js` checks lazy target readback and subsequent
  target writes; these are destination lifetime checks.
- `test/test-d3d9-gps-streams.js` covers UP declarations and transformed
  layouts, without the requested indexed caller-array overwrite sequence.
- `test/test-d3d9-index-rebind-draw-1346.js` uses public x86 COM calls and
  complete literal 4x4 frames, but draws bound index buffers with
  DrawIndexedPrimitive rather than caller arrays.

A search for DrawIndexedPrimitiveUP and indexed-UP wording under `test/`
found the two calls in the GPS CPU test. No equivalent combined test was
identified. This finding alone would permit a new test; the contract gate
below prevents proceeding with the requested combined oracle.

## Public contract and unresolved part

Microsoft's [DrawIndexedPrimitiveUP documentation](https://learn.microsoft.com/en-us/windows/win32/api/d3d9/nf-d3d9-idirect3ddevice9-drawindexedprimitiveup)
specifies the user index pointer, INDEX16/INDEX32 formats, vertex pointer,
and nonzero vertex stride. It explicitly requires stream 0 and index-buffer
bindings to become null after the call. Its lifetime sentence explicitly
names vertex data and says access finishes before return. It does not
explicitly extend that sentence to index data.

The [d3d9helper counterpart](https://github.com/MicrosoftDocs/sdk-api/blob/docs/sdk-api-src/content/d3d9helper/nf-d3d9helper-idirect3ddevice9-drawindexedprimitiveup.md)
and Microsoft Learn searches for this method with index-data persistence,
synchronous access, and return-time wording did not establish a separate
index lifetime guarantee. This is a limitation of the sources checked, not
proof that Windows retains the index pointer. Synchronous index consumption
is plausible, but treating it as established here would be an inference.
Under the task's explicit stop-if-oracle-ambiguous rule, no combined
index-plus-vertex overwrite assertion was implemented. A real Windows VM
reference would be needed if documentary evidence remains insufficient;
Wine was not used as a reference.

The null binding oracle itself is clear. Exact stream offset/stride values
after nulling should not be inferred solely from that null-pointer wording.

## ABI, outputs, and cleanup review

Read `src/09ad-handlers-d3d9.wat`'s DrawIndexedPrimitiveUP handler and
GetStreamSource/GetIndices handlers. Indexed UP has nine stdcall arguments
including `this`; four trailing arguments come from the guest stack and its
handler advances ESP by 40 bytes including the return address. It calls
the GPS frontend with kind 1 and clears stream 0 and index binding on the
normal draw path. Source inspection is not runtime validation or an
independent Windows oracle.

The adjacent public index-rebind fixture provides bounded x86 returns,
stdcall ESP and nonvolatile-register checks, preserved argument/code bytes,
stack canaries, and zero public span-cursor checks. Pointer, descriptor and
LOCKED_RECT outputs have whole-allocation guards. GetStreamSource has three
separate guarded DWORD outputs; getter-owned COM references are released.
Its finally block unlocks resources, ends a scene, unbinds buffers, restores
the backbuffer, releases objects, destroys the window, unloads DLLs and
frees guest allocations. These checks were inspected, not executed or
claimed as passes for this task.

## Evidence and limits

Evidence: `scratch/runs/20261204-refill-1355-d3d9-indexedup-source-lifetime/`.
The requested test path remains absent. Only this note is published. No
build or focused runtime test was run because no code was added and the
task stopped before implementation. No pixels, binding aftermath, ABI or
resource cleanup were established dynamically. No performance, browser,
WebGL, game or native Windows result is claimed.

No emulator slot, worker, module/media/source copy or Boat box was used.
Boat ID, state, expiry and stop receipt are null. The temporary board
watcher is stopped at handoff. Evidence is below 8 MiB; sampled actual free
disk exceeded 6,000,000,000 bytes. Free space between samples is unproved.
Foreign WIP is preserved. The run records exact Git identity, relevant
working-tree diff, source hashes and this new note as a patch; result.json
is written last.
