# Win16 message-filter fixture repair (10436, 2026-12-20)

Test-only maintenance of emulated Windows filtering and far Pascal ABI;
no production changes, real-user input capture, Wine reference or game run.
Base: `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.

The original `.cjs` fixture fails WATX EMIT before assertions: unknown
`win16_metafile_stream` in `win16_h32`. Its authored extraction list predates
the recording-DC guard. Restore verbatim production `win16_metafile_h32`,
`win16_metafile_stream`, `gdi_dc_meta_entry` and `crash_unimplemented`.
Read the DC handle bounds/count from production literals and relocate only
fixture metadata storage. The existing handler-observation seam remains
explicit. The allocator seam fails if called: metadata lookup uses create=0.
The actual crash helper calls the observed host import and executes unreachable.
No missing helper becomes a no-op, and no implementation becomes an oracle.

After that repair, the whole-source `.js` suite exposes a second authored
setup omission: selectors 1..3 are registered but the allocation frontier
is unset. First call32 allocates standalone scratch over the live caller.
Fresh diagnostic scope reports CA002E20 at 0x100114; an added code-lifetime
assertion proves the caller's 22 bytes became zero. Set next_seg=4, matching
the NE loader's frontier after its two application segments and thunk segment.
Keep the new before/after caller-byte assertions on every invocation.
The maintained full-source fixture remains necessary for actual filtering;
the tiny closure observes adapter arguments only.

Node 24.22.1 verification:

- All 17 original tiny cases preserved and passing; three added controls
  cover ordinary/missing metadata, live recording rejection before bridge/MSG
  mutation, stream retirement/reuse, and exclusion of non-DC HWNDs.
- Existing full-module GetMessage/PeekMessage inventory passes in normal and
  compatibility modes: HWND/child/range endpoints, retained FIFO, NOREMOVE,
  excluded timer, scoped empty-query idle, fresh filters, WM_QUIT, far MSG16,
  Pascal cleanup, register/stack/MSG canaries and caller code lifetime.
  These are **RAM current-source candidates**, not canonical build passes:
  normal `a476a6e35f0f4b33d7b11585058c4c6f5c7ef3860acc9229d2baccccedb26e1b`,
  compat `e553a822deb48a0c3c0d2896d8424c2b8cee95c803484731e14b3b3bac067c81`.
- Public NE SetMetaFileBits ownership/reuse/deletion/ABI suite passes against
  unchanged canonical normal `9e3e3445` and compat `bf5cd15f` modules.
- Posted-filter 36 cases and timer-filter 28 cases pass. Four RAM mutants
  fail assertions: recording guard removed, min/max swapped, Pascal overpop,
  and constant BOOL. Fixture syntax, discovery (unit), scratch-dependency and
  whitespace checks pass. No filter/BOOL/sentinel expectations were relaxed.

Publication is pending. Initial free disk was 1,460,748,288 bytes, below the
1,500,000,000-byte floor. No full build, commit, pull/push, capacity poll,
cleanup, module copy or evidence-directory allocation was attempted.
Conditional run `scratch/runs/win16-message-filter-fixture-10436-20261220/`
and result.json are absent; logs, module hashes and exact owned Git diff are
retained in the session. Only these two fixture files and this note are WIP;
all foreign production/test WIP is preserved and unadopted. No boxes were
created: box ID/state/expiry/stop receipt are null.

Telegram API accepted the completion message as message ID 6867; owner read
status is unknown. All test scopes exited and ownership was released.
