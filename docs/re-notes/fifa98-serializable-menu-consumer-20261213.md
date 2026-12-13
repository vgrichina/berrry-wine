# FIFA 98 renderer receipt serialization, 2026-12-13

Run `fifa98-serializable-menu-consumer-20261213T4752` reproduced the 4744
serialization failure and repaired its run-only logger for hover receipts.
**Full smoke qualification failed before DOWN; no original ran.** The
MainMenu → MatchSelect diagnosis remains unperformed. No emulator API RED,
production change, guest click, second smoke or retry is claimed.

The compact checked-PE controller used published source
`53e142c289abd914290130145e137d77084ace9b` and matching module
`45697546eb5c3a8c914601a56f3599a5f8a9d728c8e0b27c8473763f20c932a1`.
All 160 compiler inputs matched. LocaleInfo4740/DKMenu4748 pins were respected;
no source/build files were owned. Earlier helpers were copied into the new
run; frozen 4696 and pointer work remained untouched. All 231 original media
hashes and the retained manifest were checked without launching the game.

One shared `renderer-receipt.cjs` installer is used by the smoke and the
unexecuted prepared original controller. It wraps the real renderer methods,
retaining their result and propagating exceptions. Instead of retaining raw
event/host/process arguments, it freezes explicitly selected scalar fields:
method/type, timestamp, coordinates, button, HWND, message parameters, mouse
mask, queue time, warp serial and published window-owner TID when available.
The last three queue entries use a separate explicit numeric schema. Missing
numbers become null; invalid numbers throw. No generic graph cloning or
traversal is used. The existing renderer bank remains 64 rows, now with a
suppression counter. The qualified Worker observer is byte-identical to 4744:
256 records, eight pending, 20,000 API/trace callbacks and closing reserve 16.

The same browser/controller scope temporarily installed the exact old 4744
logger. A real `_dispatchMouseEvent` hover argument had `pointerProcess`;
JSON serialization threw a circular-reference error through
`pointerProcess.wine._processObject`, and the actual Puppeteer/CDP evaluation
returned undefined. The corrected shared logger then returned valid empty
before-hover and populated after-hover snapshots. Its schema and JSON
serialization were checked inside the page, then the actual returned values
were checked again in Node. The after-hover receipt contains real TID 1,
HWND 65537, WM_MOUSEMOVE, mask 0 and client point `(79,79)`.

The controller's independent coordinate assertion incorrectly expected
`(80,80)` from its CSS-scaled target. The actual renderer method received
`(79,79)`. That harness assertion stopped the smoke before its first guest
DOWN. Its raw failure, exact tested helper and scalar receipts are retained;
it was not relabeled GREEN or rerun. Physical held/UP serialization, callback
LRESULT, consumed DI state/buffer and new original menu behavior are unknown.
The inherited 4728 all-16/rejoin/COM-ID/ordinary-RET qualification remains
historical support only. No original was admitted because this smoke failed.
The prepared original still requires the missing successful smoke receipt.

Offline audit passed the retrieved schemas, rejected five malformed schema
variants, checked served published Git responses and preserved all 86 sealed
4744 artifacts. Node 24 syntax and LoadPE caller gate passed. No new full
build is claimed for this documentation-only publication. This establishes
the raw-event cause and partial helper repair, not full controller acceptance.

Stop acknowledged memory release with no pin. Controller/native/outer exit
was 1, signal null, both output pipes EOF; Chrome was 0 with both pipes EOF.
The server closed, the temporary profile was removed, native leaked=false
and all 30 recorded native/receiver PIDs were absent. No primary cancel,
signal, deadline or disk-pressure trigger occurred. Individual render/audio
ACKs remain unknown. No Boat box was created: ID/state/expiry/create/delete/
stop receipt are null. CI authentication remains unverified. No Friendly,
match/gameplay, capture/replay, performance or deployment work followed.
