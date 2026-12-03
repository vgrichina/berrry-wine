# Selector-aware synchronous ValueProbe loads

ValueProbe now supports bounded read-only selector:offset byte, word and DWORD
loads at the existing synchronous main-instance block-entry callback. This is
emulated Windows memory inspection for old-game compatibility. No original-game
execution or disassembly was performed in this task.

The [Civ II observation plan](civ2-win16-windowlong-object-observation-plan-20261203.md)
at a1efb03e6 identifies the actual GetWindowLong return continuation and parent
stack tuple. Resolve that continuation from the executing original-segment map
and verify its loaded bytes before a separately authorized future observation.
No historical linear address or object pointer is prescribed here. In the
following expression replace `RETURN_ENTRY` with that verified linear block
entry; it is a placeholder, not parser syntax:

```text
RETURN_ENTRY@eax&0xffff|edx&0xffff|esp|w[esp+0x80]|w[esp+0x7e]|w[esp+0x7c]|[esp+0x78]|[edx&0xffff:eax&0xffff+0x2d]|[edx&0xffff:eax&0xffff+0x31]|[edx&0xffff:eax&0xffff+0x35]|[edx&0xffff:eax&0xffff+0x39]
```

This copies offset, selector, ESP, parent HWND/message/wParam/lParam and four
packed far-pointer fields in one callback. The flat ESP-relative parent reads
retain the plan's prerequisites: verify the live SS base/size and frame layout,
with no stack offset wrap. Null returned P remains visible as zero in the first
two fields; its object loads are unknown. Nonzero readable field contents do
not establish object lifetime, ownership or target execution. Each packed target
still needs its own live selector/offset validation before interpreting it.

The syntax is `[selector-expression:offset-expression]`, prefixed with `w` or
`b` for smaller unsigned scalars. Both sides permit nested existing expressions;
operators remain left to right with no precedence or parentheses. Explicit
`&0xffff` extracts AX/DX before the field addition. Selector/offset arithmetic
rejects unsigned overflow/underflow rather than wrapping. Offset plus scalar
width must fit both 64KB and the exported segment size; size65536 is full64KB,
size0 is empty, and a byte at size-1 is valid. Existing flat syntax and unsigned
arithmetic remain supported; unreadable operands now propagate unknown through
all operators rather than becoming zero. Integer flat reads also validate each
byte and use their actual width, fixing the previous eight-byte blanket bound.

`src/08c-ne-loader.wat` already exports `win16_seg_base(index)` and
`win16_seg_limit(index)`. They only read the live table, enforce its complete
bounds and reject the reserved loader scratch entry; selector>>3 matches the
actual Win16 index conversion. The limit is a byte size, as also documented by
the Win16 pointer-span checker in `src/09e-win16-api.wat`. No region address,
original-segment-only table, selector creation, guest allocation/write, forced
call or new WAT export is needed. The supplied CLI `g2w` closure uses
`lib/mem-utils.js` with the current memory buffer and image base; it performs
read-only direct/DIB/PTE translation. Its small host-side view cache does not
change guest state. In contrast, WAT `guest_to_wasm` calls `$g2w`, whose miss/lazy
paths can update fault state, clear the sink or materialize mappings; this
extension deliberately does not call it. Sentinel and invalid translations are
unknown even if the buffer contains zero. Every scalar byte is translated
separately and assembled in little-endian order, permitting nonadjacent backing.
The cached DataView refreshes after memory growth. Tiny caller-provided fake
translators in tests obey this same read-only interface; production CLI wiring
is unchanged.

Histograms are unordered and main-instance only. No absence, callback pairing,
immutable call token, cross-instance, installed-callback execution, gameplay or
performance claim follows. The broader immutable correlation primitive discussed
in the plan remains outside this extension.

Evidence: `scratch/runs/20261203-win16-selector-aware-value-probe/`. Input hashes
and relevant initial binary diff pin inspected sources; initial exploratory
reads preceded those pins and are disclosed. Maintained authored fake exports
exercise production parser, evaluator, arm/onTag/report, with no tracked test
dependency on scratch. Final maintained suite before: 5 checks passed and47
failed, including three existing unknown-arithmetic failures. After: all52 pass.
Six targeted in-memory mutations separately demonstrate bounds/translation
witnesses. The initial overflow mutation survived because the common scalar
reader independently refused the invalid address; the corrected mutation
models wrapping the address as well and is rejected. This was an authored
negative-control correction, not a production failure or approval rejection.
Focused checks and the full ordinary locked build pass before the explicit-path
commit and strict SSH pull/push. Exact owned patches and publication records
are retained; result.json is written last. No games, browser, snapshot, replay,
timings, module copy, download, box, key read, worker or deployment occurred.
Box ID/state/expiry/create/delete/stop receipt are all null.
