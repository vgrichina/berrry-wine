# Message / event handling

## GetMessageA delivery order

GetMessageA in `09a5-handlers-window.wat` delivers messages in a priority-based phased sequence. This list was last checked against the code on 2026-12-02 (symbol names only, not the full order); read `$handle_GetMessageA` before relying on a detail.

1. **WM_QUIT** — if `$quit_flag` is set
2. **Pending child WM_CREATE** — queued during CreateWindowExA for child controls
3. **Pending child WM_SIZE** — follows child WM_CREATE
4. **Post queue** (`$post_queue_count`, per-thread `$LOCAL_POST_QUEUES` partition) — drained FIFO, 64 slots of {hwnd, msg, wParam, lParam} 16-byte entries per thread. PostMessageA and TranslateAcceleratorA write here. Host diagnostics use the exported queue base, not a fixed address.
5. **Pending main WM_SIZE** (`$pending_wm_size`) — set by CreateWindowExA, consumed after post queue drain
6. **Startup phases** — sequential one-shot messages: WM_ACTIVATEAPP → WM_ACTIVATE → WM_SETFOCUS → WM_ERASEBKGND
7. **Host input poll** — `$host_check_input()` returns packed `(wParam<<16)|(msg&0xFFFF)`, with hwnd/lParam via separate imports
8. **WM_PAINT** — if `$paint_pending` is set for main window
9. **Child paints** — per-hwnd paint flags (`$paint_flag_*`, seeded by `$paint_seed_child_paints`); this replaced the older `$paint_queue_pop` queue
10. **Timers** — `$TIMER_TABLE` walk, delivers WM_TIMER
11. **WM_NULL** (idle) — returned when nothing is pending

## Synchronous sends

**ShowWindow** delivers WM_SIZE synchronously by redirecting EIP to the wndproc (not via the message queue). This happens inside `$handle_ShowWindow` when the target is `$main_hwnd` and `$pending_wm_size` is non-zero.

**SendMessageA** (`$handle_SendMessageA`) dispatches synchronously: pushes wndproc args on the guest stack, sets EIP to the target wndproc, and uses a CACA0005 continuation thunk to resume the caller when the wndproc returns.

## UpdateWindow and painting

**UpdateWindow** consumes existing damage without creating or expanding it; a clean window sends no paint. `$update_window_prepare` owns common damage checks and visible unsubclassed native-control painting. Win32 `$update_window_now` sends WM_PAINT through `$wnd_send_message`; BeginPaint sends any pending WM_ERASEBKGND with the clipped paint DC and derives fErase from the callback result. Nested sends and guest subclasses preserve the outer guest context. Win16 `$win16_update_window_start` uses an invocation-owned guest-stack continuation for synchronous far WM_PAINT; its BeginPaint adapter owns a separate stack-resident canonical PAINTSTRUCT and far WM_ERASEBKGND continuation, interpreting the full DX:AX result. Both are used by their MoveWindow(TRUE) completion, after position notifications. BeginPaint snapshots and validates consumed damage before callbacks; EndPaint releases its DC without discarding newer invalidations. The sender does not erase an unhandled update. A subclass may replace painting or chain through CallWindowProc to the native painter. This ordering prevents later deferred paint from overwriting work the app draws immediately after the call (Taipei's splash screen). Special native tab/status-bar paint interceptors remain separate exceptions. `test-parent-child-paint-order.js` covers Win32/native/subclass painting; `test-win16-windowpos-defproc.js` covers real far callbacks, partial BeginPaint regions, nested UpdateWindow and positioning, target destruction, and stack restoration.

## Input injection (test harness)

`test/run.js` supports `--input=BATCH:ACTION:ARGS,...` for keydown/keyup/keypress/click/dblclick/post-cmd/png and more. `BATCH:dump-mem:0xADDR[:LEN]` hexdumps guest memory *at that batch* — reach for it instead of `--dump=`, which only fires at exit, by which time a scratch buffer has usually been freed and reissued and its contents are a picture of whatever moved in afterwards (that reads convincingly as corruption). Output format matches `--dump`, so `tools/dump2png.js` parses either. The renderer's `inputQueue` feeds into `check_input()`. For the full action list, read the `--input` parser in `test/run.js` (search for `kind === 'dump-mem'`; it moves, so don't trust line numbers).

## Native coordinate-hover pump completion

A proven empty GetMessage/PeekMessage query publishes its native thread, HWND
filter and message range through `input_pump_idle`. The renderer acknowledges
only live windows in that memory/thread whose WM_MOUSEMOVE is admitted by the
query. A nonzero HWND includes that window and native WS_CHILD descendants;
owned top-level popups, siblings and thread-only (-1) queries do not qualify.
Mouse-excluding ranges cannot finish hover. PM_NOREMOVE emptiness qualifies,
while a successful repeated peek does not acknowledge exhaustion or remove MSGs.
The existing pointer generation, window object, process lifetime and hover time
floor still apply. Worker batching collapses only identical complete scopes;
CLI observers forward all arguments. `test-disciples2-native-hover-pump.cjs
--unit` covers real API/callback/button ordering and scoped/lifetime negatives.
