# Cave Story and Captain Claw output sampling

The Cave Story run `P1-cave-short-tmpdir-gameplay-20261223` stopped when its
caller scanned a queue entry between listing `.100.json.*.pending` and the
queue atomically renaming it. `lstat` returned `ENOENT`; the caller treated
that sampling error as fatal and sent itself SIGTERM. Disk, RAM and sampled
output were within their limits. This is separate from earlier disk-floor
stops and unexplained parent cancellations.

`tools/allocated-output.cjs` provides `allocatedOutputBytes([evidence, tmp])`
for the next Cave Story and Captain Claw callers. It counts allocated blocks
once per device/inode across both roots and overlapping paths, without
following symlink entries. A vanished child triggers at most one rescan,
allowing the renamed destination to be observed. Missing roots and unexpected
I/O errors still throw. It neither sends signals nor changes any guard limit.
Callers retain their root-identity checks, output cap, 250 ms monitoring,
6,000,000,000-byte free-space floor and existing shutdown behavior.

This remains a sampled filesystem observation, not an atomic snapshot or a
proof of the peak between samples. The bounded second pass retains the union
of observed inodes and can conservatively count an entry removed during it.
Stop sampling after the owned processes join and before removing their roots.
Closed callers and historical receipts must not be modified or rerun.

Validation is retained in `scratch/runs/P2-cave-claw-output-sampler-20261223/`.
The regression uses a real rename between directory listing and `lstat`, a
separate concurrent queue writer, hard links and a directory symlink, plus
missing-root and I/O-error controls. Physical Node 24.18.1 passes the focused
test (discovered in the unit tier) and the exact locked normal build command;
its native receipt is exit 0, signal null and no leaks. The final outer tool
wrapper subsequently reported 143, with cause unknown; that separate outcome
is retained rather than relabeled as a clean wrapper exit. The fourteen held
tracked diffs remain byte-identical. Game acceptance remains open; this
host-only fix does not establish gameplay, audio, normal Quit or performance.
