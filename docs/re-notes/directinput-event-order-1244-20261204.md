# Buffered keyboard event order inspection, 2026-12-04

Stopped at equivalent existing tests, as requested. No distinct supported
keyboard sequence/order or overflow gap was identified in this bounded static
inspection. No fixture was authored, no production function was claimed or
edited, and no runtime test or build was run. This is emulator compatibility
work for guest Windows input, with no real input or original game execution.

## Contract and existing coverage

Microsoft's [GetDeviceData contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417894(v=vs.85))
specifies a record capacity of configured size minus one, PEEK preserving
records, NULL output retaining other side effects, and overflow reporting.
The [DIDEVICEOBJECTDATA contract](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416611(v=vs.85))
defines offsets in the selected format, press/release in bit 7, event-time
milliseconds, and increasing sequence numbers with wrap-aware comparison.
These are documentation references, not a Windows 98 execution oracle.

- `test/test-directinput-buffered-keyboard.js` already authors A down,
  Space down, A up, Space up independently of observed output, expecting
  `[[30,128],[57,128],[30,0],[57,0]]`, timestamps `[101,109,121,130]`, and
  sequence deltas `[0,1,2,3]`. It verifies identical repeated peeks and the
  consuming read. Separate groups cover rapid down/up between polls,
  typematic suppression, partial consume, NULL flush, size-minus-one capacity,
  sticky overflow, clearing overflow, and independent device cursors.
- `test/test-directinput-buffer-properties.js` exercises published COM slots
  through guest x86. With size 3 it authors four transitions, expects retained
  A records `[[30,128,1000,1],[30,0,1000,2]]`, and then expects Space sequences
  5 and 6 after draining. Its expected sequence gap explicitly accounts for
  dropped events. It checks HRESULT, count, all four record DWORDs, stride
  padding, output and count perimeters, property guards, PEEK, partial consume,
  overflow clearing, reacquisition, and actual final COM Release.
- `test/test-directinput-buffer-invalid-flags.js` already uses an authored
  CPU fixture, public LoadLibrary/GetProcAddress/factory/CreateDevice and COM
  calls. Size-3 and size-5 keyboards independently retain two/four ordered
  records. Invalid flags must preserve FIFO, metadata, overflow and the other
  device. It checks complete caller stack bytes, stdcall ESP, count/output
  perimeters, untouched record padding, bounded returns, Unacquire and Release.

The latter two tests include direct-host and in-process synchronous RPC
variants. No additional matrix was created or executed.

## Production and harness inspection limits

`$handle_IDirectInputDevice_GetDeviceData` rejects unknown flag bits before
collecting, captures keyboard overflow before consuming, writes the returned
count and advances ESP by 24 bytes. `$di_kbd_collect` reads the arrival FIFO,
maps offsets, writes exactly four DWORDs at each selected stride, and commits
only for consuming reads. `lib/host-window.js` delegates to the renderer's
context-owned device map. `lib/renderer-input.js` stamps and sequences genuine
edges before per-device admission, filters before capacity, preserves retained
FIFO entries on overflow, and clears overflow through consume. Reset deletes
the device subscription; renderer registrations use weak references.

The inspected public tests explicitly check stack cleanup and COM lifetime
operations; they do not establish comprehensive heap reclamation or explicit
EBX/ESI/EDI/EBP preservation. Their output guards are source assertions,
not fresh passing results. The focused keyboard test constructs device state
and calls exported handlers directly, so it alone is not public-factory ABI
coverage. None of these observations proves all keyboard behavior correct.

## Evidence and disposition

Run: `scratch/runs/20261204-refill-1244-directinput-event-order/`.
The source receipt records exact inspected file hashes, the Git revision and
relevant foreign working-tree diffs; no source/module/media copies were made.
No module was compiled or tested. Tests/build are NOT RUN because equivalent
tests trigger the requested stop condition. Only this inspection note is
published; the proposed test file remains absent. Foreign WIP is preserved.
No emulator slot, browser, worker, real input, Wine reference, deployment or
benchmark box was used. Box ID/state/expiry/create/stop receipt are all null.
