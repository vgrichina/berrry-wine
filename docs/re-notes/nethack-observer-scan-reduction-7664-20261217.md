# NetHack exact observer scan reduction, 7664

The observer now shares exact memory scans between flat crossing hashes and
input coverage. It also samples each endpoint once for both the MARK and the
snapshot comparison. Every crossing, all globals and every memory byte remain
observed. This is an observer change, not an interpreter optimization or a CPU
gain. NetHack's complete active original/WARP/native/work/lifecycle admission is
not established by the authored fixtures below.

The existing intermediate-host-write failure had an actual grammar mismatch:
`record.js` drains host writes before **every MARK**, while the original adapter
only drained them at the final MARK. A host write at intermediate batch 3 could
therefore be overwritten before the next export, losing its distinct coverage
event. The adapter now drains at every intermediate MARK. The unchanged
8ae1f39d8 failure is retained; the repaired fixture passes with the independent
WARP audit, eager coverage and block coverage. No assertion was waived.

For flat crossings, the existing complete-bank scanner now supplies both the
coverage shadow and the flat SHA reader at the same parked boundary. Each
scan visits every guest byte; changed banks are copied into private immutable
snapshots. The flat SHA is reused only after a new exact scan proves its bank
revision unchanged, or the immediately preceding coverage scan supplies that
same crossing. Unknown/raw-alias writes remain fully scanned. The public flat
SHA and coverage grammar are unchanged; block crossing roots remain explicitly
separate. Globals and scalar/FP word encodings are still freshly read.

Endpoint sampling returns the actual freshly computed MARK state to the
original adapter, which compares it immediately with the independently parsed
snapshot. External snapshot/schema work precedes the scan. Post-window finish
still samples memory afresh to detect subsequent writes. The actual consumer's
strict source census includes the scanner for flat and block originals.

An authored actual-adapter count fixture compares the 8ae1f39d8 observer with
this observer using identical inputs. All four executions' endpoints, crossings
and coverage are identical. Buffer equality operand bytes fall from 9,442,432
to 2,102,400; SIMD guest scan bytes change from 1,572,864 to 3,407,872 because
the old flat JS scans have moved into the scanner. Counting each SIMD scan
conservatively as two full reads gives 12,588,160 versus 8,918,144 compared
operand bytes. This is an operation count, not measured memory traffic or CPU.
Total hash-input bytes also decrease, but include source/provenance hashing.
The 64-KiB bank reader still reads every guest byte on each unproved crossing.
The busy NetHack window/class getters reach actual atomic lock stores and
therefore retain their full return scans; their names supply no exemption.

Node 24 focused checks, the 108-check original fixture, all 49 earned-fullstate
checks and the locked build passed. Both actual native engines pass the fresh
195-check authored fixture, including complete endpoint/crossing comparisons
and failure/EOF controls. Its first projection attempt correctly rejected a
missing scanner source-census entry; both native scopes had closed, and that
failure remains retained separately. The actual empty-MIDI service route also
passes. The new discovered UNIT entry checks exact scan counts, raw-alias
writes, reentry, traps, memory changes and the actual adapter/WARP fixture.

The new run-local driver installs both stream-completion Promises and the
child-close Promise before awaiting anything. Fast exit, finite timeout and
output-cap controls prove actual child-close plus both EOF/finish/fsync joins.
The old 7656 missing receipt remains UNKNOWN.

Evidence: `scratch/runs/nethack-observer-scan-reduction-20261217T7664/`.
The unique 7524 module and source provenance remain separate from this HEAD
build and peer WIP. Sam7644's active 256-MiB reservation requires serializing
large capture outputs; no replacement capture has been started at this point.
No benchmark box, CPU gain or perf-suite entry is claimed.
