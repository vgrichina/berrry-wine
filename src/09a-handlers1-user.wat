  ;; RegisterWindowMessage is an *interning* call: registering the same name
  ;; twice must give the same number back, which is how two components (or two
  ;; spellings of one API) agree on what "commdlg_FindReplace" means. On
  ;; Windows the number comes from the global atom table, shared with
  ;; RegisterClipboardFormat, so intern through the same table $clipfmt_intern
  ;; owns. Both spellings land here; the W one only narrows on the way in.
  (func $register_window_message (param $name_g i32) (result i32)
    (local $id i32) (local $name_wa i32)
    (local.set $id (call $clipfmt_intern (local.get $name_g))) (local.set $name_wa (call $g2w (local.get $name_g)))
    ;; FNV-1a("commdlg_FindReplace") = 0x1A9C8FD4. Common-dialog clients
    ;; register FINDMSGSTRING and later compare a delivered message against the
    ;; value they got, so the find/replace dialog has to send that same one.
    (if (i32.and
          (i32.ne (local.get $id) (i32.const 0))
          (i32.eq (call $hash_api_name (local.get $name_wa))
                  (i32.const 0x1A9C8FD4)))
      (then (global.set $findreplace_message (local.get $id))))
    ;; FNV-1a("SHELLHOOK") = 0x684BA376. RegisterShellHook has no message-id
    ;; argument, so retain the exact interned value while the name is still
    ;; available instead of trying to reconstruct it from a counter later.
    (if (i32.and
          (i32.ne (local.get $id) (i32.const 0))
          (i32.eq (call $hash_api_name (local.get $name_wa))
                  (i32.const 0x684BA376)))
      (then (global.set $shell_hook_message (local.get $id))))
    (local.get $id))

  ;; A registered message id is only this process's numbering. On Windows it
  ;; comes from the global atom table, so every process agrees on it; here each
  ;; emulated app interns into its own table. A broadcast of one to the other
  ;; running apps therefore travels by name -- a case-folded FNV-1a, since the
  ;; names compare case-insensitively -- and each receiver maps it back to its
  ;; own id. InstallShield 3 is why: its 32-bit engine closes the 16-bit
  ;; SETUP.EXE's "preparing the InstallShield Wizard" window by sending
  ;; LOGO_MSG_LOGOCLOSE_30 to HWND_BROADCAST, and without this the launcher
  ;; and its 28% progress box stayed up behind the wizard for good.
  (func $regmsg_name_hash (param $name_g i32) (result i32)
    (local $h i32) (local $c i32)
    (local.set $h (i32.const 0x811C9DC5))
    (block $done (loop $next
      (local.set $c (call $gl8 (local.get $name_g)))
      (br_if $done (i32.eqz (local.get $c)))
      (local.set $h (i32.mul
        (i32.xor (local.get $h) (call $tolower (local.get $c)))
        (i32.const 0x01000193)))
      (local.set $name_g (i32.add (local.get $name_g) (i32.const 1)))
      (br $next)))
    (local.get $h))

  ;; Sender half: HWND_BROADCAST of a registered message also goes to every
  ;; other app. A message nobody registered by name has no meaning outside this
  ;; process, so only an interned id is sent on.
  (func $regmsg_broadcast_out (param $msg i32) (param $wparam i32) (param $lparam i32)
    (local $name i32)
    (if (i32.or (i32.lt_u (local.get $msg) (i32.const 0xC000))
                (i32.gt_u (local.get $msg) (i32.const 0xFFFF)))
      (then (return)))
    (local.set $name (call $clipfmt_name_of (local.get $msg)))
    (if (i32.eqz (local.get $name)) (then (return)))
    (drop (call $host_broadcast_registered_message
      (call $regmsg_name_hash (local.get $name))
      (local.get $wparam) (local.get $lparam))))

  ;; Receiver half: post this process's id for that name to each of its
  ;; top-level windows, hidden ones included -- InstallShield's listener is a
  ;; hidden popup. A process that never registered the name has no window that
  ;; could recognise the number, so it gets nothing, which is what an unknown
  ;; registered message amounts to on Windows. Returns the windows posted to.
  (func $regmsg_broadcast_in (param $hash i32) (param $wparam i32) (param $lparam i32) (result i32)
    (local $i i32) (local $e i32) (local $id i32) (local $rec i32) (local $hwnd i32)
    (local $posted i32)
    (block $found (loop $scan
      (br_if $found (i32.ge_u (local.get $i) (global.get $CLIPFORMAT_SLOTS)))
      (local.set $e (i32.add (global.get $CLIPFORMAT_TABLE)
        (i32.mul (local.get $i) (i32.const 8))))
      (br_if $found (i32.eqz (i32.load (local.get $e))))
      (if (i32.eq (call $regmsg_name_hash (i32.load (local.get $e))) (local.get $hash))
        (then
          (local.set $id (i32.load offset=4 (local.get $e)))
          (br $found)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (if (i32.eqz (local.get $id)) (then (return (i32.const 0))))
    (local.set $i (i32.const 0))
    (block $done (loop $walk
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $rec (call $wnd_record_addr (local.get $i)))
      (local.set $hwnd (i32.load (local.get $rec)))
      (if (i32.and (i32.ne (local.get $hwnd) (i32.const 0))
                   (i32.eqz (i32.load offset=8 (local.get $rec))))
        (then
          (local.set $posted (i32.add (local.get $posted)
            (call $post_queue_push (local.get $hwnd) (local.get $id)
              (local.get $wparam) (local.get $lparam))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $walk)))
    (local.get $posted))

  ;; 66: RegisterWindowMessageA(lpString) — return unique msg ID from 0xC000+ range
  (func $handle_RegisterWindowMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $register_window_message (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; Retire or promote this thread's main window before its table record is
  ;; removed. Kept separate so lifecycle tests can exercise this decision
  ;; without invoking the host-facing recursive destruction path.
  ;;
  ;; Real USER posts nothing when a window dies: WM_QUIT only ever comes from
  ;; PostQuitMessage (usually the app's own WM_DESTROY/WM_NCDESTROY handler,
  ;; which $wnd_destroy_recursive delivers). So a surviving top-level window
  ;; simply inherits the emulator's convenience $main_hwnd and nothing quits.
  ;; UT2004 is why this matters: its startup splash is the first top-level,
  ;; so it is main, and destroying it while the game viewport lives on used
  ;; to leave $quit_flag=1 for the rest of the run. The game pumps with
  ;; PeekMessage, which ignores that marker, but has_pending_message and
  ;; MsgWaitForMultipleObjects count it, so every idle wait returned at once.
  ;;
  ;; A windowless interval is legal too: modeless wizards can destroy one page
  ;; before retrieving the thread message that creates the next. Inventing a
  ;; quit here makes GetMessage return zero before that message is delivered.
  ;; Leave all termination decisions to the guest (including its WM_DESTROY
  ;; callback); an explicit PostQuitMessage must survive this bookkeeping.
  (func $destroy_main_window_lifecycle (param $hwnd i32)
    (local $repl i32)
    (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
      (then
        (if (i32.and
              (i32.and
                (i32.ne (call $wnd_table_get (i32.add (global.get $main_hwnd) (i32.const 1))) (i32.const 0))
                (i32.eq (call $wnd_get_thread (i32.add (global.get $main_hwnd) (i32.const 1)))
                        (global.get $current_thread_id)))
              (i32.ne (call $wnd_get_parent (i32.add (global.get $main_hwnd) (i32.const 1)))
                      (global.get $main_hwnd)))
          (then (local.set $repl (i32.add (global.get $main_hwnd) (i32.const 1))))
          (else (local.set $repl (call $main_hwnd_successor (local.get $hwnd)))))
        (if (local.get $repl)
          (then (call $main_hwnd_adopt (local.get $repl)))
          (else
            ;; The slot is removed next. Leave no stale main handle behind so
            ;; a replacement top-level created during an SDL video-mode reset
            ;; becomes the new input/paint target.
            (global.set $main_hwnd (i32.const 0)))))))

  ;; The visible top-level window that takes over as $main_hwnd when $dying
  ;; goes away, or 0. Top-level means no parent; a window $dying owns is
  ;; excluded because USER destroys owned windows with their owner, and so
  ;; are WAT-native control records. The newest (highest HWND) candidate wins:
  ;; a replacement is normally created just before its predecessor is torn
  ;; down, which is exactly UT2004's splash -> viewport hand-off.
  (func $main_hwnd_successor (param $dying i32) (result i32)
    (local $i i32) (local $ptr i32) (local $h i32) (local $best i32)
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $ptr (call $wnd_record_addr (local.get $i)))
      (local.set $h (i32.atomic.load (local.get $ptr)))
      (if (i32.and
            (i32.and
              (i32.ne (local.get $h) (i32.const 0))
              (i32.ne (local.get $h) (local.get $dying)))
            (i32.and
              (i32.eqz (load.field.memarg WndRecord parent (local.get $ptr)))
              (i32.ne (load.field.memarg WndRecord wndproc (local.get $ptr))
                      (global.get $WNDPROC_CTRL_NATIVE))))
        (then
          ;; main_hwnd and its focus callback context are per thread. Never
          ;; promote a foreign window when a helper UI thread tears down its
          ;; last top-level: its wndproc requires the owner's stack and TLS.
          (if (i32.and
                (i32.eq (call $wnd_get_thread (local.get $h)) (global.get $current_thread_id))
                (i32.and
                  (i32.and
                    (i32.ne (call $wnd_get_owner (local.get $h)) (local.get $dying))
                    (i32.gt_u (local.get $h) (local.get $best)))
                  (call $wnd_is_effectively_visible (local.get $h))))
            (then (local.set $best (local.get $h))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $best))

  ;; Make $hwnd the emulator's main window. A synthetic teardown marker
  ;; (flag 1) is stale from this moment: it stood for "the app has no main
  ;; window left", and now it has one. GetMessageA used to be the only place
  ;; that noticed, so an app pumping with PeekMessage kept the marker forever.
  (func $main_hwnd_adopt (param $hwnd i32)
    (global.set $main_hwnd (local.get $hwnd))
    (if (i32.and
          (i32.ne (local.get $hwnd) (i32.const 0))
          (i32.eq (global.get $quit_flag) (i32.const 1)))
      (then (global.set $quit_flag (i32.const 0)))))

  ;; 83: DestroyWindow
  (func $handle_DestroyWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $focus_lost i32) (local $focus_parent i32) (local $focus_guard i32) (local $reactivate i32)
    (local $generation i64) (local $owner_generation i64)
    (local $wndproc i32) (local $ret_addr i32) (local $valid i32) (local $owner_thread i32) (local $owner_pid i32)
    ;; Validate before changing focus/main state or entering destruction. A
    ;; zero WNDPROC can still name a live row; a retired row cannot be revived
    ;; by its renderer publication while host teardown finishes. Renderer-only
    ;; registered windows remain a legitimate lifecycle path without a row.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; DestroyWindow is restricted to the creating guest thread. Reject a
    ;; known foreign owner before focus/activation, main succession, recursive
    ;; notifications or host teardown. Zero means no local owner metadata
    ;; (including legitimate renderer-only lifetimes), not a foreign thread.
    ;; The reference specifies BOOL failure, but no particular error code for
    ;; this case; do not reuse invalid-HWND's ERROR_INVALID_WINDOW_HANDLE.
    (local.set $owner_thread (call $wnd_get_thread (local.get $arg0)))
    (if (i32.and (i32.ne (local.get $owner_thread) (i32.const 0))
                 (i32.ne (local.get $owner_thread) (global.get $current_thread_id)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    ;; A desktop publication can identify another process even when this
    ;; guest table has no creator TID for it. Absence of local metadata grants
    ;; no destruction authority over a known foreign process. Unknown-owner
    ;; renderer-only lifetimes retain the existing compatibility path.
    (if (i32.eqz (local.get $owner_thread))
      (then
        (local.set $owner_pid (call $host_get_window_info (local.get $arg0) (i32.const 3)))
        (if (i32.and (i32.ne (local.get $owner_pid) (i32.const 0))
                     (i32.ne (local.get $owner_pid) (call $current_process_id)))
          (then
            (i32.store offset=0 (global.get $reg_base) (i32.const 0))
            (i32.store offset=16 (global.get $reg_base)
              (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
            (return)))))
    (local.set $generation (call $wnd_lookup_generation (local.get $arg0)))
    ;; Recursive destruction removes children and owner-linked popups. If any of them held
    ;; focus, that focus is lost just as surely as when the root itself held
    ;; it. Tetris closes an About dialog whose OK child has focus; retaining
    ;; that dead child made every subsequent arrow key disappear.
    (if (global.get $focus_hwnd)
      (then
        (if (i32.eq (local.get $arg0) (global.get $focus_hwnd))
          (then (local.set $focus_lost (i32.const 1)))
          (else
            (local.set $focus_parent (select (call $wnd_get_parent (global.get $focus_hwnd))
              (call $wnd_get_owner (global.get $focus_hwnd))
              (call $wnd_get_parent (global.get $focus_hwnd))))
            (block $focus_done (loop $focus_ancestors
              (br_if $focus_done (i32.eqz (local.get $focus_parent)))
              (if (i32.eq (local.get $focus_parent) (local.get $arg0))
                (then
                  (local.set $focus_lost (i32.const 1))
                  (br $focus_done)))
              (local.set $focus_guard (i32.add (local.get $focus_guard) (i32.const 1)))
              (br_if $focus_done (i32.ge_u (local.get $focus_guard) (global.get $MAX_WINDOWS)))
              (local.set $focus_parent (select (call $wnd_get_parent (local.get $focus_parent))
                (call $wnd_get_owner (local.get $focus_parent))
                (call $wnd_get_parent (local.get $focus_parent))))
              (br $focus_ancestors)))))))
    ;; After main_hwnd promotion below, transfer focus to the (possibly new)
    ;; main window rather than leaving a handle that recursive destruction
    ;; just removed from the table.
    (if (local.get $focus_lost)
      (then (global.set $focus_hwnd (i32.const 0))))
    ;; When destroying main_hwnd, promote to next window only if it's a sibling
    ;; top-level window — NOT a child of the destroyed window.  A hidden first
    ;; window may only be a startup/helper HWND: Pinball destroys its invisible
    ;; splash before creating the visible table window.  Do not leave a stale
    ;; WM_QUIT behind in that case; a later GetMessage path (Options > Music)
    ;; would consume it and terminate an otherwise healthy app.
    (call $destroy_main_window_lifecycle (local.get $arg0))
    ;; An active top-level window hands activation to its owner as it dies.
    ;; Dialogs become active when shown (82658957a); without this a closed
    ;; modeless dialog left no window active and its owner's caption grey.
    ;; Publish only the state (no WM_ACTIVATE): the focus transfer below
    ;; already redirects EIP into the main window's WM_SETFOCUS.
    (local.set $reactivate
      (select (call $wnd_get_owner (local.get $arg0)) (i32.const 0)
        (i32.eq (global.get $active_hwnd) (local.get $arg0))))
    (local.set $owner_generation (call $wnd_lookup_generation (local.get $reactivate)))
    ;; Give the parent back the area this window covered, before the record
    ;; that says who the parent is goes away.
    (call $wnd_uncover_parent (local.get $arg0))
    ;; Recursively destroy window, its children and owned popups (frees slots)
    (if (i64.eq (local.get $generation) (call $wnd_lookup_generation (local.get $arg0)))
      (then (call $wnd_destroy_recursive (local.get $arg0))))
    (if (i32.and (i32.ne (local.get $reactivate) (i32.const 0))
          (i32.and
            (i32.ne (call $wnd_table_get (local.get $reactivate)) (i32.const 0))
            (i64.eq (local.get $owner_generation) (call $wnd_lookup_generation (local.get $reactivate)))))
      (then
        (global.set $active_hwnd (local.get $reactivate))
        (drop (call $host_activate_window (local.get $reactivate)))))
    ;; The pre-destruction successor may itself have belonged to the owned
    ;; tree just retired (including an indirectly owned popup). Reconcile the
    ;; convenience main handle against the surviving USER rows before focus
    ;; continuation; never call a procedure through a dead promoted HWND.
    (if (i32.and (i32.ne (global.get $main_hwnd) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_live (global.get $main_hwnd))))
      (then (call $main_hwnd_adopt (call $main_hwnd_successor (local.get $arg0)))))
    ;; Transfer focus to main_hwnd: deliver WM_SETFOCUS synchronously via EIP redirect.
    ;; On real Windows, destroying the focused window gives focus to the next foreground window.
    ;; Only if main_hwnd is valid and different from the destroyed window (may have been promoted).
    ;; WM_DESTROY may already have restored a modal owner's live focus.
    ;; Do not overwrite that synchronous consequence with the main fallback.
    (if (i32.and (i32.and (i32.ne (local.get $focus_lost) (i32.const 0))
                   (i32.eqz (call $wnd_lookup_live (global.get $focus_hwnd))))
                 (i32.and (i32.ne (global.get $main_hwnd) (i32.const 0))
                          (i32.ne (global.get $main_hwnd) (local.get $arg0))))
      (then
        (local.set $wndproc (call $wnd_table_get (global.get $main_hwnd)))
        (if (i32.eqz (local.get $wndproc))
          (then (local.set $wndproc (global.get $wndproc_addr))))
        ;; A Win16 WndProc is a packed selector:offset, not a linear EIP. This
        ;; handler can run below the Win16 call32 bridge (USER.53), so let the
        ;; task's ordinary queue dispatcher resolve that far procedure after
        ;; the bridge has restored its real stack. Tic Tac Drop destroys its
        ;; splash this way while promoting the playable VB form.
        (if (global.get $win16_in_call32)
          (then
            (global.set $focus_hwnd (global.get $main_hwnd))
            (drop (call $post_queue_push (global.get $main_hwnd)
              (i32.const 0x0007) (i32.const 0) (i32.const 0))))
          (else
        (if (i32.and (i32.ne (local.get $wndproc) (i32.const 0))
                     (i32.lt_u (local.get $wndproc) (i32.const 0xFFFF0000)))
          (then
            (global.set $focus_hwnd (global.get $main_hwnd))
            (local.set $ret_addr (call $gl32 (i32.load offset=16 (global.get $reg_base))))
            ;; DestroyWindow stdcall(1): [ret, hwnd] = 8 bytes. The focus
            ;; wndproc must return through CACA002A before the API caller:
            ;; otherwise its LRESULT (commonly zero) becomes DestroyWindow's
            ;; BOOL. Use the same saved-return frame as SetFocus, but retain
            ;; TRUE as this API's result.
            (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 40)))
            (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $setfocus_ret_thunk))
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (global.get $main_hwnd))
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)) (i32.const 0x0007))  ;; WM_SETFOCUS
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)) (i32.const 0))      ;; wParam = 0
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)) (i32.const 0))      ;; lParam = 0
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)) (local.get $ret_addr))
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)) (i32.const 1))
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)) (i32.load offset=12 (global.get $reg_base)))
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 32)) (i32.load offset=24 (global.get $reg_base)))
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 36)) (i32.load offset=28 (global.get $reg_base)))
            (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 40)) (i32.load offset=20 (global.get $reg_base)))
            (global.set $eip (local.get $wndproc))
            (global.set $steps (i32.const 0))
            (return)))))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

(func $compat_is_pinball_exe (result i32)
    (if (i32.ne (global.get $exe_name_len) (i32.const 11))
      (then (return (i32.const 0))))
    (if (i32.ne (i32.load (global.get $exe_name_wa)) (i32.const 0x626E6970))
      (then (return (i32.const 0)))) ;; pinb
    (if (i32.ne (i32.load offset=4 (global.get $exe_name_wa)) (i32.const 0x2E6C6C61))
      (then (return (i32.const 0)))) ;; all.
    (if (i32.ne (i32.load offset=8 (global.get $exe_name_wa)) (i32.const 0x00657865))
      (then (return (i32.const 0)))) ;; exe\0
    (i32.const 1))

  ;; 85: GetDC — Phase B: alloc DcRecord via host_alloc_window_dc
  ;; (whole=0). GetDC(NULL) and GetDC(GetDesktopWindow()) → screen DC.
  (func $handle_GetDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hdc i32) (local $target_hwnd i32)
    ;; Pinball uses its desktop handle as a window-clipped primary surface.
    ;; Giving it the canonical desktop bitmap draws the table behind
    ;; an opaque gray main window. Keep native desktop-DC behavior for other
    ;; apps (notably MFC WinHelp), but bind this request to Pinball's actual
    ;; compositor window.
    (if (i32.and
          (i32.eq (local.get $arg0) (i32.const 0x10000))
          (i32.and
            (call $compat_is_pinball_exe)
            (i32.ne (global.get $main_hwnd) (i32.const 0))))
      (then (local.set $target_hwnd (global.get $main_hwnd)))
      (else
        (if (i32.ne (local.get $arg0) (i32.const 0x10000))
          (then (local.set $target_hwnd (local.get $arg0))))))
    (if (local.get $target_hwnd)
      (then
        (local.set $hdc (call $host_alloc_window_dc (local.get $target_hwnd) (i32.const 0)))
        (call $dc_apply_client_clip (local.get $hdc) (local.get $target_hwnd)))
      (else
        (local.set $hdc (call $host_alloc_screen_dc))))
    (i32.store offset=0 (global.get $reg_base) (local.get $hdc))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; The SM_* table, with no calling convention attached. GetSystemMetrics is
  ;; the same question in Win32 and in Win16 — USER.179 takes the same indices
  ;; and means the same things — so the answers live here and both dispatchers
  ;; call in. An index with no entry is 0, which is what Windows returns for a
  ;; metric it does not define.
  ;; A DirectDraw SetDisplayMode replaces the screen metrics for as long as the
  ;; mode is in effect — it switches the whole display, so on Windows
  ;; SM_CXSCREEN/SM_CYSCREEN report the mode, not the desktop the app was
  ;; launched from, until RestoreDisplayMode. Caesar III depends on it
  ;; — in fullscreen it takes SetRect(0, 0, SM_CXSCREEN, SM_CYSCREEN) as its
  ;; client size and scales the cursor from there down to its 800x600 logical
  ;; screen, so reporting the host canvas (1280 wide in the browser) put every
  ;; click at ~62% of the position the player aimed at, and nothing in the main
  ;; menu ever highlighted or responded.
  (func $screen_metric_w (result i32)
    (if (call $dx_display_mode_get)
      (then (return (call $dx_display_w_get))))
    (i32.and (call $host_get_screen_size) (i32.const 0xFFFF)))

  (func $screen_metric_h (result i32)
    (if (call $dx_display_mode_get)
      (then (return (call $dx_display_h_get))))
    (i32.shr_u (call $host_get_screen_size) (i32.const 16)))

  ;; Bottom edge of the browser desktop's usable area. Keep the classic
  ;; taskbar reservation in one place so SPI_GETWORKAREA, GetMonitorInfo and
  ;; SHAppBarMessage cannot describe three different desktops.
  (func $screen_work_bottom (result i32)
    (local $height i32)
    (local.set $height (call $screen_metric_h))
    (select (i32.sub (local.get $height) (i32.const 28)) (i32.const 0)
      (i32.gt_u (local.get $height) (i32.const 28))))

  (func $system_metric (param $index i32) (result i32)
    (if (i32.eq (local.get $index) (i32.const 0))  ;; SM_CXSCREEN
      (then (return (call $screen_metric_w))))
    (if (i32.eq (local.get $index) (i32.const 1))  ;; SM_CYSCREEN
      (then (return (call $screen_metric_h))))
    (if (i32.eq (local.get $index) (i32.const 2))  ;; SM_CXVSCROLL
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 3))  ;; SM_CYHSCROLL
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 4))  ;; SM_CYCAPTION
      (then (return (i32.const 19))))
    (if (i32.eq (local.get $index) (i32.const 5))  ;; SM_CXBORDER
      (then (return (i32.const 1))))
    (if (i32.eq (local.get $index) (i32.const 6))  ;; SM_CYBORDER
      (then (return (i32.const 1))))
    (if (i32.eq (local.get $index) (i32.const 7))  ;; SM_CXFIXEDFRAME
      (then (return (i32.const 3))))
    (if (i32.eq (local.get $index) (i32.const 8))  ;; SM_CYFIXEDFRAME
      (then (return (i32.const 3))))
    (if (i32.eq (local.get $index) (i32.const 9))  ;; SM_CYVTHUMB
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 10)) ;; SM_CXHTHUMB
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 11)) ;; SM_CXICON
      (then (return (i32.const 32))))
    (if (i32.eq (local.get $index) (i32.const 12)) ;; SM_CYICON
      (then (return (i32.const 32))))
    (if (i32.eq (local.get $index) (i32.const 13)) ;; SM_CXCURSOR
      (then (return (i32.const 32))))
    (if (i32.eq (local.get $index) (i32.const 14)) ;; SM_CYCURSOR
      (then (return (i32.const 32))))
    (if (i32.eq (local.get $index) (i32.const 15)) ;; SM_CYMENU
      (then (return (i32.const 19))))
    (if (i32.eq (local.get $index) (i32.const 16)) ;; SM_CXFULLSCREEN
      (then (return (call $screen_metric_w))))
    ;; The 46 rows are caption + frame, which a mode-switched fullscreen app
    ;; does not have: there the full-screen client area is the whole mode.
    (if (i32.eq (local.get $index) (i32.const 17)) ;; SM_CYFULLSCREEN
      (then
        (if (call $dx_display_mode_get)
          (then (return (call $dx_display_h_get))))
        (return (i32.sub (i32.shr_u (call $host_get_screen_size) (i32.const 16))
                         (i32.const 46)))))
    (if (i32.eq (local.get $index) (i32.const 19)) ;; SM_MOUSEPRESENT
      (then (return (i32.const 1))))
    (if (i32.eq (local.get $index) (i32.const 20)) ;; SM_CYVSCROLL
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 21)) ;; SM_CXHSCROLL
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 28)) ;; SM_CXMIN
      (then (return (i32.const 112))))
    (if (i32.eq (local.get $index) (i32.const 29)) ;; SM_CYMIN
      (then (return (i32.const 27))))
    (if (i32.eq (local.get $index) (i32.const 30)) ;; SM_CXSIZE
      (then (return (i32.const 18))))
    (if (i32.eq (local.get $index) (i32.const 31)) ;; SM_CYSIZE
      (then (return (i32.const 18))))
    (if (i32.eq (local.get $index) (i32.const 32)) ;; SM_CXFRAME
      (then (return (i32.const 4))))
    (if (i32.eq (local.get $index) (i32.const 33)) ;; SM_CYFRAME
      (then (return (i32.const 4))))
    (if (i32.eq (local.get $index) (i32.const 34)) ;; SM_CXMINTRACK
      (then (return (i32.const 112))))
    (if (i32.eq (local.get $index) (i32.const 35)) ;; SM_CYMINTRACK
      (then (return (i32.const 27))))
    ;; Single virtual desktop, including the sizing frame on both edges.
    (if (i32.eq (local.get $index) (i32.const 59)) ;; SM_CXMAXTRACK
      (then (return (i32.add (call $screen_metric_w) (i32.mul (i32.const 2) (call $system_metric (i32.const 32)))))))
    (if (i32.eq (local.get $index) (i32.const 60)) ;; SM_CYMAXTRACK
      (then (return (i32.add (call $screen_metric_h) (i32.mul (i32.const 2) (call $system_metric (i32.const 33)))))))
    (if (i32.eq (local.get $index) (i32.const 36)) ;; SM_CXDOUBLECLK
      (then (return (i32.const 4))))
    (if (i32.eq (local.get $index) (i32.const 37)) ;; SM_CYDOUBLECLK
      (then (return (i32.const 4))))
    (if (i32.eq (local.get $index) (i32.const 38)) ;; SM_CXICONSPACING
      (then (return (i32.const 75))))
    (if (i32.eq (local.get $index) (i32.const 39)) ;; SM_CYICONSPACING
      (then (return (i32.const 75))))
    (if (i32.eq (local.get $index) (i32.const 43)) ;; SM_CMOUSEBUTTONS
      (then (return (i32.const 3))))
    (if (i32.eq (local.get $index) (i32.const 45)) ;; SM_CXEDGE
      (then (return (i32.const 2))))
    (if (i32.eq (local.get $index) (i32.const 46)) ;; SM_CYEDGE
      (then (return (i32.const 2))))
    (if (i32.eq (local.get $index) (i32.const 23)) ;; SM_SWAPBUTTON
      (then (return (global.get $mouse_buttons_swapped))))
    ;; Native Win98 COMCTL32 uses the small-icon metrics to size image lists.
    ;; Returning zero makes ImageList_Create fail before controls can populate.
    (if (i32.eq (local.get $index) (i32.const 49)) ;; SM_CXSMICON
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 50)) ;; SM_CYSMICON
      (then (return (i32.const 16))))
    (if (i32.eq (local.get $index) (i32.const 0x3D)) ;; SM_CXMAXIMIZED
      (then (return (i32.add (call $screen_metric_w) (i32.const 8)))))
    (if (i32.eq (local.get $index) (i32.const 0x3E)) ;; SM_CYMAXIMIZED
      (then (return (i32.add (call $screen_metric_h) (i32.const 8)))))
    ;; These late Win98 metrics describe the bitmap itself, not the padded
    ;; column the menu painter reserves around it. GetMenuCheckMarkDimensions
    ;; shares this exact authority and packs the same value into both words.
    (if (i32.eq (local.get $index) (i32.const 71)) ;; SM_CXMENUCHECK
      (then (return (call $menu_checkmark_size))))
    (if (i32.eq (local.get $index) (i32.const 72)) ;; SM_CYMENUCHECK
      (then (return (call $menu_checkmark_size))))
    (i32.const 0))

  ;; 90: GetSystemMetrics (actual slot used by imports)
  (func $handle_GetSystemMetrics (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $system_metric (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; Global handle promotion requires an authority reference and consumes the
  ;; local source. A numeric identity return grants neither contract across
  ;; real process peers. Keep unsupported promotion explicit.
  (func $handle_ConvertToGlobalHandle (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $crash_unimplemented (local.get $name_ptr))
  )

  ;; Primary-monitor enumeration. Each suspended callback owns a stack frame:
  ;; saved return, saved final ESP, RECT, HDC, SaveDC level (32 bytes).
  ;; Nested calls cannot overwrite it or consume another invocation's DC save.
  (global $monitor_enum_thunk (mut i32) (i32.const 0))
  ;; Return a saved DC level, -1 for an empty intersection, or 0 on failure.
  ;; Regions and RECTs here are DC-relative device coordinates, not logical
  ;; drawing units. Keep the actual region, including holes, for painting.
  (func $monitor_enum_prepare_dc (param $hdc i32) (param $clip i32)
      (param $rect_w i32) (result i32)
    (local $dc i32) (local $binding i32) (local $hwnd i32)
    (local $ox i32) (local $oy i32) (local $effective i32) (local $limit i32)
    (local $saved i32) (local $result i32)
    (local $clip_w ptr<Rect>)
    (local $cl i32) (local $ct i32) (local $cr i32) (local $cb i32)
    (local.set $dc (call $gdi_dc_state_entry (local.get $hdc) (i32.const 0)))
    (if (i32.eqz (local.get $dc))
      (then (global.set $last_error (i32.const 6)) (return (i32.const 0))))
    (local.set $binding (load.field.memarg GdiDcState window_binding (local.get $dc)))
    (local.set $hwnd (i32.and (local.get $binding) (i32.const 0x7fffffff)))
    (if (local.get $hwnd)
      (then
        (if (i32.lt_s (local.get $binding) (i32.const 0))
          (then
            (local.set $ox (call $wnd_window_screen_x (local.get $hwnd)))
            (local.set $oy (call $wnd_window_screen_y (local.get $hwnd))))
          (else
            (local.set $ox (call $wnd_client_screen_x (local.get $hwnd)))
            (local.set $oy (call $wnd_client_screen_y (local.get $hwnd))))))
      (else
        (if (i32.eqz (call $gdi_dc_is_screen (local.get $hdc)))
          (then (global.set $last_error (i32.const 6)) (return (i32.const 0))))))
    (block $cleanup
      (local.set $effective (call $gdi_dc_effective_clip_region (local.get $hdc)))
      (br_if $cleanup (i32.eqz (local.get $effective)))
      (local.set $limit (call $gdi_rgn_alloc_rect
        (i32.sub (i32.const 0) (local.get $ox)) (i32.sub (i32.const 0) (local.get $oy))
        (i32.sub (call $screen_metric_w) (local.get $ox))
        (i32.sub (call $screen_metric_h) (local.get $oy))))
      (br_if $cleanup (i32.eqz (local.get $limit)))
      (br_if $cleanup (i32.eqz (call $gdi_rgn_combine
        (local.get $effective) (local.get $effective) (local.get $limit) (i32.const 1))))
      (drop (call $gdi_rgn_delete (local.get $limit)))
      (local.set $limit (i32.const 0))
      (if (local.get $clip)
        (then
          (local.set $clip_w (cast ptr<Rect> (call $g2w (local.get $clip))))
          (local.set $cl (load.field Rect left (local.get $clip_w)))
          (local.set $ct (load.field Rect top (local.get $clip_w)))
          (local.set $cr (load.field Rect right (local.get $clip_w)))
          (local.set $cb (load.field Rect bottom (local.get $clip_w)))
          (if (i32.or (i32.ge_s (local.get $cl) (local.get $cr))
                      (i32.ge_s (local.get $ct) (local.get $cb)))
            (then (local.set $result (i32.const -1)) (br $cleanup)))
          (local.set $limit (call $gdi_rgn_alloc_rect
            (local.get $cl) (local.get $ct) (local.get $cr) (local.get $cb)))
          (br_if $cleanup (i32.eqz (local.get $limit)))
          (br_if $cleanup (i32.eqz (call $gdi_rgn_combine
            (local.get $effective) (local.get $effective) (local.get $limit) (i32.const 1))))))
      (if (i32.eq (call $gdi_rgn_get_box (local.get $effective) (local.get $rect_w)) (i32.const 1))
        (then (local.set $result (i32.const -1)) (br $cleanup)))
      (local.set $saved (call $gdi_dc_save (local.get $hdc)))
      (br_if $cleanup (i32.eqz (local.get $saved)))
      (if (i32.eqz (call $gdi_dc_clip_select (local.get $hdc) (local.get $effective)))
        (then (drop (call $gdi_dc_restore (local.get $hdc) (local.get $saved))) (br $cleanup)))
      (local.set $result (local.get $saved)))
    (if (local.get $limit) (then (drop (call $gdi_rgn_delete (local.get $limit)))))
    (if (local.get $effective) (then (drop (call $gdi_rgn_delete (local.get $effective)))))
    (if (i32.eqz (local.get $result)) (then (global.set $last_error (i32.const 8))))
    (local.get $result))

  (func $monitor_enum_continue
    (local $frame i32) (local $ret i32) (local $esp i32)
    (local.set $frame (i32.load offset=16 (global.get $reg_base)))
    (local.set $ret (call $gl32 (local.get $frame)))
    (local.set $esp (call $gl32 (i32.add (local.get $frame) (i32.const 4))))
    (if (call $gl32 (i32.add (local.get $frame) (i32.const 24)))
      (then (drop (call $gdi_dc_restore
        (call $gl32 (i32.add (local.get $frame) (i32.const 24)))
        (call $gl32 (i32.add (local.get $frame) (i32.const 28)))))))
    (i32.store offset=16 (global.get $reg_base) (local.get $esp))
    (i32.store offset=0 (global.get $reg_base)
      (i32.ne (i32.load offset=0 (global.get $reg_base)) (i32.const 0)))
    (global.set $eip (local.get $ret)))

  (func $handle_EnumDisplayMonitors (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ret i32) (local $end i32) (local $frame i32) (local $rect i32)
    (local $left i32) (local $top i32) (local $right i32) (local $bottom i32)
    (local $clip_right i32) (local $clip_bottom i32) (local $saved i32)
    (local.set $ret (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
    (local.set $end (i32.load offset=16 (global.get $reg_base)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (if (i32.eqz (local.get $arg2))
      (then (global.set $last_error (i32.const 87)) (return)))
    (local.set $frame (i32.sub (local.get $end) (i32.const 32)))
    (local.set $rect (i32.add (local.get $frame) (i32.const 8)))
    (if (local.get $arg0)
      (then
        (local.set $saved (call $monitor_enum_prepare_dc
          (local.get $arg0) (local.get $arg1) (call $g2w (local.get $rect))))
        (if (i32.eqz (local.get $saved)) (then (return)))
        (if (i32.lt_s (local.get $saved) (i32.const 0))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 1)) (return)))
        (call $monitor_enum_invoke (local.get $arg2) (local.get $arg3)
          (local.get $ret) (local.get $end) (local.get $arg0) (local.get $saved))
        (return)))
    (local.set $right (call $screen_metric_w))
    (local.set $bottom (call $screen_metric_h))
    (if (local.get $arg1)
      (then
        (local.set $left (call $gl32 (local.get $arg1)))
        (local.set $top (call $gl32 (i32.add (local.get $arg1) (i32.const 4))))
        (local.set $clip_right (call $gl32 (i32.add (local.get $arg1) (i32.const 8))))
        (local.set $clip_bottom (call $gl32 (i32.add (local.get $arg1) (i32.const 12))))
        (if (i32.lt_s (local.get $clip_right) (local.get $right))
          (then (local.set $right (local.get $clip_right))))
        (if (i32.lt_s (local.get $clip_bottom) (local.get $bottom))
          (then (local.set $bottom (local.get $clip_bottom))))
        (if (i32.lt_s (local.get $left) (i32.const 0))
          (then (local.set $left (i32.const 0))))
        (if (i32.lt_s (local.get $top) (i32.const 0))
          (then (local.set $top (i32.const 0))))))
    (if (i32.or (i32.ge_s (local.get $left) (local.get $right))
                (i32.ge_s (local.get $top) (local.get $bottom)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 1)) (return)))
    ;; With NULL HDC, clipping selects monitors; the callback still receives
    ;; the full monitor rectangle, not the selection intersection.
    (local.set $left (i32.const 0))
    (local.set $top (i32.const 0))
    (local.set $right (call $screen_metric_w))
    (local.set $bottom (call $screen_metric_h))
    (call $gs32 (local.get $rect) (local.get $left))
    (call $gs32 (i32.add (local.get $rect) (i32.const 4)) (local.get $top))
    (call $gs32 (i32.add (local.get $rect) (i32.const 8)) (local.get $right))
    (call $gs32 (i32.add (local.get $rect) (i32.const 12)) (local.get $bottom))
    (call $monitor_enum_invoke (local.get $arg2) (local.get $arg3)
      (local.get $ret) (local.get $end) (i32.const 0) (i32.const 0)))

  (func $monitor_enum_invoke (param $callback i32) (param $data i32)
      (param $ret i32) (param $end i32) (param $hdc i32) (param $saved i32)
    (local $frame i32) (local $rect i32)
    (if (i32.eqz (global.get $monitor_enum_thunk))
      (then (global.set $monitor_enum_thunk (call $com_cont_thunk (i32.const 0xCACA0036)))))
    (local.set $frame (i32.sub (local.get $end) (i32.const 32)))
    (local.set $rect (i32.add (local.get $frame) (i32.const 8)))
    (call $gs32 (local.get $frame) (local.get $ret))
    (call $gs32 (i32.add (local.get $frame) (i32.const 4)) (local.get $end))
    (call $gs32 (i32.add (local.get $frame) (i32.const 24)) (local.get $hdc))
    (call $gs32 (i32.add (local.get $frame) (i32.const 28)) (local.get $saved))
    (i32.store offset=16 (global.get $reg_base) (i32.sub (local.get $frame) (i32.const 20)))
    (call $gs32 (i32.sub (local.get $frame) (i32.const 20)) (global.get $monitor_enum_thunk))
    (call $gs32 (i32.sub (local.get $frame) (i32.const 16)) (i32.const 0x10000))
    (call $gs32 (i32.sub (local.get $frame) (i32.const 12)) (local.get $hdc))
    (call $gs32 (i32.sub (local.get $frame) (i32.const 8)) (local.get $rect))
    (call $gs32 (i32.sub (local.get $frame) (i32.const 4)) (local.get $data))
    (global.set $eip (local.get $callback))
    (global.set $handler_set_eip (i32.const 1))
    (global.set $steps (i32.const 0)))

  ;; 91: GetClientRect
  (func $handle_GetClientRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $cs i32) (local $owner_state i32)
    ;; Local USER rows retain precedence, including their retirement guard.
    ;; A foreign renderer publication must use its actual owner's sizing and
    ;; lifetime rather than the caller's empty control/client tables.
    (if (i32.and
          (i32.ne (local.get $arg0) (i32.const 0x10000))
          (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0)))
      (then
        (local.set $owner_state (call $host_getclientrect_foreign (local.get $arg0) (i32.const 0)))))
    ;; Preserve desktop/renderer-only windows, but never size a retired row.
    (if (i32.or
          (i32.eqz (call $window_handle_valid (local.get $arg0)))
          (i32.or (call $wnd_lookup_retired (local.get $arg0))
            (i32.eq (local.get $owner_state) (i32.const 2))))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (local.set $cs
      (if (result i32) (i32.eq (local.get $owner_state) (i32.const 1))
        (then (call $host_getclientrect_foreign (local.get $arg0) (i32.const 1)))
        (else (call $wnd_get_client_size_packed (local.get $arg0)))))
    (call $getwindowrect_store_long (local.get $arg1) (i32.const 0))       ;; left
    (call $getwindowrect_store_long (i32.add (local.get $arg1) (i32.const 4)) (i32.const 0))   ;; top
    (call $getwindowrect_store_long (i32.add (local.get $arg1) (i32.const 8))
      (i32.and (local.get $cs) (i32.const 0xFFFF)))     ;; right = clientW
    (call $getwindowrect_store_long (i32.add (local.get $arg1) (i32.const 12))
      (i32.shr_u (local.get $cs) (i32.const 16)))       ;; bottom = clientH
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 92: GetWindowTextA(hwnd, lpString, nMaxCount) → int
  ;; A window's title as ANSI, into the guest buffer $buf ($max bytes), with
  ;; the character count as the result. There are three places a title can
  ;; live and both spellings of GetWindowText have to look in all of them, so
  ;; the search lives here and GetWindowTextW widens what it finds.
  (func $window_text_ansi (param $hwnd i32) (param $buf i32) (param $max i32) (result i32)
    (local $src i32) (local $len i32) (local $copy_len i32) (local $i i32)
    ;; Child controls own their text in their WAT-side wndproc state. Route
    ;; the read through WM_GETTEXT so edit/button/static text stays consistent
    ;; with GetDlgItemTextA and SetWindowTextA.
    (if (call $ctrl_table_get_class (local.get $hwnd))
      (then
        ;; EDIT-family procedures write the window's creation encoding even
        ;; though their document storage is ANSI. This helper promises bytes.
        (if (i32.and (i32.eqz (global.get $code16))
              (i32.and (call $stock_settext_is_wide (local.get $hwnd))
                (i32.and (call $is_wndproc_marker (call $wnd_table_get (local.get $hwnd)))
                  (i32.eq (call $wnd_get_thread (local.get $hwnd)) (global.get $current_thread_id)))))
          (then (return (call $wnd_send_gettext_ansi
            (local.get $hwnd) (local.get $max) (local.get $buf)))))
        (return (call $control_wndproc_dispatch
          (local.get $hwnd) (i32.const 0x000D)
          (local.get $max) (local.get $buf)))))
    ;; Registered custom controls created from dialog resources live in the
    ;; WAT window table but may have no renderer-side child mirror. Their
    ;; wndprocs still expect USER's normal window-text storage to work.
    (local.set $src (call $title_table_get_ptr (local.get $hwnd)))
    (if (local.get $src)
      (then
        (if (i32.le_s (local.get $max) (i32.const 0))
          (then (return (i32.const 0))))
        (local.set $len (call $title_table_get_len (local.get $hwnd)))
        (local.set $copy_len (local.get $len))
        (if (i32.ge_u (local.get $copy_len) (local.get $max))
          (then (local.set $copy_len (i32.sub (local.get $max) (i32.const 1)))))
        ;; The title is linear USER storage; the caller's output may belong
        ;; to HEAP_SHARED or have separately backed guest pages.
        (block $done (loop $copy
          (br_if $done (i32.ge_u (local.get $i) (local.get $copy_len)))
          (call $gs8 (i32.add (local.get $buf) (local.get $i))
            (i32.load8_u (i32.add (local.get $src) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $copy)))
        (call $gs8 (i32.add (local.get $buf) (local.get $copy_len)) (i32.const 0))
        (return (local.get $copy_len))))
    (call $host_get_window_text
      (local.get $hwnd) (call $g2w (local.get $buf)) (local.get $max)))

  (func $handle_GetWindowTextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tmp i32) (local $size i32) (local $len i32) (local $i i32) (local $wp i32) (local $valid i32) (local $unicode i32)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
    (if (i32.or (i32.eqz (local.get $arg1)) (i32.le_s (local.get $arg2) (i32.const 0)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)) (return)))
    ;; A live current-thread guest procedure owns WM_GETTEXT, independently
    ;; of its caption. Reuse synchronous message/callback dispatch, including
    ;; subclasses and native DLL procedures; Win16 and foreign threads retain
    ;; their existing routes. No HWND state is consulted after the callback.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid))
      (then
        (call $gs8 (local.get $arg1) (i32.const 0))
        (i32.store (global.get $reg_base) (i32.const 0)) (return)))
    (local.set $wp (call $wnd_table_get (local.get $arg0)))
    (if (i32.and
          (i32.and (i32.ne (local.get $wp) (i32.const 0))
                   (i32.lt_u (local.get $wp) (global.get $WNDPROC_BUILTIN)))
          (i32.and (i32.eqz (global.get $code16))
            (i32.eq (call $wnd_get_thread (local.get $arg0))
                    (global.get $current_thread_id))))
      (then
        (local.set $unicode (call $wnd_unicode_get (local.get $arg0)))
        ;; A Unicode procedure writes WCHARs. Keep its temporary local to this
        ;; invocation, and use the existing bounded code-page conversion for
        ;; the ANSI caller. Capacity depends only on nMaxCount, not caption.
        (if (local.get $unicode)
          (then
            (local.set $tmp (call $heap_alloc (i32.shl (local.get $arg2) (i32.const 1))))
            (if (i32.eqz (local.get $tmp))
              (then
                (call $gs8 (local.get $arg1) (i32.const 0))
                (i32.store (global.get $reg_base) (i32.const 0)) (return)))
            (call $gs16 (local.get $tmp) (i32.const 0))))
        (local.set $len (call $wnd_send_message
          (local.get $arg0) (i32.const 0x000D) (local.get $arg2)
          (select (local.get $tmp) (local.get $arg1) (local.get $tmp))))
        ;; Incomplete bounded sends retain a live callback. Let the host's
        ;; quiescent recovery handle it; never free its output or return it.
        (if (i32.eqz (global.get $wnd_send_completed)) (then (unreachable)))
        (if (local.get $tmp)
          (then
            (local.set $len (call $wide_to_ansi
              (local.get $tmp) (local.get $arg1) (local.get $arg2)))
            (call $heap_free (local.get $tmp)))
          (else
            ;; Native ANSI procedures can fill capacity while returning the
            ;; truncated count. Enforce GetWindowText's terminating NUL.
            (if (i32.lt_s (local.get $len) (i32.const 0))
              (then (local.set $len (i32.const 0))))
            (if (i32.ge_u (local.get $len) (local.get $arg2))
              (then (local.set $len (i32.sub (local.get $arg2) (i32.const 1)))))
            (call $gs8 (i32.add (local.get $arg1) (local.get $len)) (i32.const 0))))
        (i32.store (global.get $reg_base) (local.get $len))
        (return)))
    ;; USER's retained-title path already uses guest stores. Native control
    ;; WM_GETTEXT and the host fallback write linear buffers, so give those
    ;; internal heap storage and scatter only the returned text and NUL.
    (if (i32.and (i32.eqz (call $ctrl_table_get_class (local.get $arg0)))
          (i32.ne (call $title_table_get_ptr (local.get $arg0)) (i32.const 0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $window_text_ansi
          (local.get $arg0) (local.get $arg1) (local.get $arg2)))
        (return)))
    (local.set $size (call $window_text_buffer_size (local.get $arg0) (local.get $arg2)))
    (local.set $tmp (call $heap_alloc (local.get $size)))
    (if (i32.eqz (local.get $tmp))
      (then
        (call $gs8 (local.get $arg1) (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0)) (return)))
    (call $gs8 (local.get $tmp) (i32.const 0))
    (local.set $len (call $window_text_ansi
      (local.get $arg0) (local.get $tmp) (local.get $size)))
    (block $done (loop $copy
      (br_if $done (i32.gt_u (local.get $i) (local.get $len)))
      (call $gs8 (i32.add (local.get $arg1) (local.get $i))
        (call $gl8 (i32.add (local.get $tmp) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (call $heap_free (local.get $tmp))
    (i32.store offset=0 (global.get $reg_base) (local.get $len)))

  ;; Return the canonical Win32 name for a WAT-owned standard control. These
  ;; children deliberately do not have renderer.windows entries, so the host
  ;; fallback cannot identify them. Frameworks such as InstallShield inspect
  ;; the notification HWND with GetClassNameA before dispatching WM_COMMAND.
  (func $control_class_name_ptr (param $hwnd i32) (result i32)
    (local $class i32)
    (local.set $class (call $ctrl_table_get_class (local.get $hwnd)))
    (if (i32.eq (local.get $class) (i32.const 1)) (then (return (region.addr $CLASS_NAME_STRINGS 0x00)))) ;; Button
    (if (i32.or (i32.eq (local.get $class) (i32.const 2))
                (i32.or (i32.eq (local.get $class) (i32.const 24))
                        (i32.eq (local.get $class) (i32.const 25))))
      (then (return (region.addr $CLASS_NAME_STRINGS 0x08)))) ;; Edit / RichEdit-backed edit
    (if (i32.eq (local.get $class) (i32.const 3)) (then (return (region.addr $CLASS_NAME_STRINGS 0x0D)))) ;; Static
    (if (i32.eq (local.get $class) (i32.const 4)) (then (return (region.addr $CLASS_NAME_STRINGS 0x14)))) ;; ListBox
    (if (i32.eq (local.get $class) (i32.const 5)) (then (return (region.addr $CLASS_NAME_STRINGS 0x26)))) ;; ComboBox
    (if (i32.eq (local.get $class) (i32.const 7)) (then (return (region.addr $CLASS_NAME_STRINGS 0x1C)))) ;; ScrollBar
    (if (i32.eq (local.get $class) (i32.const 8)) (then (return (region.addr $CLASS_NAME_STRINGS 0x6A)))) ;; SysTreeView32
    (if (i32.eq (local.get $class) (i32.const 17)) (then (return (region.addr $CLASS_NAME_STRINGS 0x2F)))) ;; progress
    (if (i32.eq (local.get $class) (i32.const 18)) (then (return (region.addr $CLASS_NAME_STRINGS 0x41)))) ;; SysListView32
    (if (i32.eq (local.get $class) (i32.const 19)) (then (return (region.addr $CLASS_NAME_STRINGS 0x58)))) ;; trackbar
    (if (i32.eq (local.get $class) (i32.const 21)) (then (return (region.addr $CLASS_NAME_STRINGS 0x174)))) ;; toolbar
    (i32.const 0))

  ;; The name a window's class was actually registered under, as a WASM
  ;; address, or 0 when this hwnd has no class record or the class was named
  ;; by atom rather than by string.
  ;;
  ;; This outranks the built-in name because a superclass is still its own
  ;; class: Storm registers "SDlgStatic" over USER's Static and then decides
  ;; which artwork each dialog child gets by strcmp'ing GetClassNameA's answer
  ;; against that exact string (storm.dll 0x15005112). Answering "Static"
  ;; makes every lookup miss, and a child with no art record paints black.
  (func $wnd_registered_class_name (param $hwnd i32) (result i32)
    (local $slot i32) (local $name i32)
    (local.set $slot (call $wnd_get_class_slot (local.get $hwnd)))
    (if (i32.lt_s (local.get $slot) (i32.const 0)) (then (return (i32.const 0))))
    ;; WNDCLASSA sits at class record + 8; lpszClassName is its +36 field.
    (local.set $name (i32.load offset=44 (call $class_record_addr (local.get $slot))))
    ;; A small value is MAKEINTATOM, which names no string to hand back.
    (if (i32.lt_u (local.get $name) (i32.const 0x10000)) (then (return (i32.const 0))))
    (call $g2w (local.get $name)))

  (func $copy_control_class_name
    (param $hwnd i32) (param $buf i32) (param $max i32) (result i32)
    (local $src i32) (local $len i32) (local $i i32)
    (local.set $src (call $wnd_registered_class_name (local.get $hwnd)))
    (if (i32.eqz (local.get $src))
      (then (local.set $src (call $control_class_name_ptr (local.get $hwnd)))))
    (if (i32.or (i32.eqz (local.get $src)) (i32.le_s (local.get $max) (i32.const 0)))
      (then (return (i32.const -1))))
    (local.set $len (call $strlen (local.get $src)))
    (if (i32.ge_u (local.get $len) (local.get $max))
      (then (local.set $len (i32.sub (local.get $max) (i32.const 1)))))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
      (call $gs8 (i32.add (local.get $buf) (local.get $i))
        (i32.load8_u (i32.add (local.get $src) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $copy)))
    (call $gs8 (i32.add (local.get $buf) (local.get $len)) (i32.const 0))
    (local.get $len))

  ;; The host needs linear storage, but neither caller capacity nor an
  ;; internal heap allocation proves a contiguous physical span. Start with
  ;; enough staging for a Win32 class name, growing only if the host fills it.
  ;; Scatter just the returned bytes and NUL, never the caller's unused tail.
  (func $host_class_name_to_guest (param $hwnd i32) (param $buf i32)
    (param $max i32) (result i32)
    (local $capacity i32) (local $tmp i32) (local $span i32)
    (local $len i32) (local $i i32)
    (call $gs8 (local.get $buf) (i32.const 0))
    (local.set $capacity (select (local.get $max) (i32.const 512)
      (i32.lt_u (local.get $max) (i32.const 512))))
    (loop $retry
      (local.set $tmp (call $heap_alloc (local.get $capacity)))
      (if (i32.eqz (local.get $tmp)) (then (return (i32.const 0))))
      (local.set $span (call $guest_span_in (local.get $tmp) (local.get $capacity)))
      (local.set $len (call $host_get_window_class
        (local.get $hwnd) (local.get $span) (local.get $capacity)))
      (if (i32.and
            (i32.eq (local.get $len) (i32.sub (local.get $capacity) (i32.const 1)))
            (i32.lt_u (local.get $capacity) (local.get $max)))
        (then
          (call $guest_span_release (local.get $span) (local.get $capacity))
          (call $heap_free (local.get $tmp))
          ;; capacity + min(capacity, max-capacity) cannot wrap.
          (local.set $capacity (i32.add (local.get $capacity)
            (select (local.get $capacity) (i32.sub (local.get $max) (local.get $capacity))
              (i32.lt_u (local.get $capacity) (i32.sub (local.get $max) (local.get $capacity))))))
          (br $retry)))
      (block $done (loop $copy
        (br_if $done (i32.gt_u (local.get $i) (local.get $len)))
        (call $gs8 (i32.add (local.get $buf) (local.get $i))
          (i32.load8_u (i32.add (local.get $span) (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $copy)))
      (call $guest_span_release (local.get $span) (local.get $capacity))
      (call $heap_free (local.get $tmp)))
    (local.get $len))

  ;; GetClassNameA(hwnd, lpClassName, nMaxCount) → chars copied
  (func $handle_GetClassNameA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $len i32) (local $src i32) (local $i i32)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
    (if (i32.or (i32.eqz (local.get $arg1)) (i32.le_s (local.get $arg2) (i32.const 0)))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)) (return)))
    ;; Retirement precedes class-row unlinking and renderer unpublication.
    ;; Neither retained metadata nor the host may revive this HWND's name.
    (if (call $wnd_lookup_retired (local.get $arg0))
      (then (i32.store offset=0 (global.get $reg_base) (i32.const 0)) (return)))
    ;; Preserve registered-class precedence, but write through guest memory
    ;; authority: a HEAP_SHARED destination has no linear WASM address.
    (local.set $src (call $wnd_registered_class_name (local.get $arg0)))
    (if (i32.eqz (local.get $src))
      (then (local.set $src (call $control_class_name_ptr (local.get $arg0)))))
    (if (local.get $src)
      (then
        (local.set $len (call $strlen (local.get $src)))
        (if (i32.ge_u (local.get $len) (local.get $arg2))
          (then (local.set $len (i32.sub (local.get $arg2) (i32.const 1)))))
        (block $done (loop $copy
          (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
          (call $gs8 (i32.add (local.get $arg1) (local.get $i))
            (i32.load8_u (i32.add (local.get $src) (local.get $i))))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $copy)))
        (call $gs8 (i32.add (local.get $arg1) (local.get $len)) (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (local.get $len))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $host_class_name_to_guest
      (local.get $arg0) (local.get $arg1) (local.get $arg2)))
  )

  ;; A local WND_RECORDS entry, the permanent desktop, or a top-level window
  ;; owned by another process through the shared renderer are the three valid
  ;; HWND domains. Keep this predicate shared so geometry APIs and IsWindow do
  ;; not drift on cross renderer-only windows.
  ;; The renderer is asked only when the first two domains miss: i32.or would
  ;; evaluate the host call every time, and under Threads that is a blocking
  ;; page round trip on every GetClientRect/GetWindowRect of a local window
  ;; (Spelunky Classic, ~180/s; worker-sync-rpc-census-20261215.md).
  (func $window_handle_valid (param $hwnd i32) (result i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 0))))
    (if (i32.eq (local.get $hwnd) (i32.const 0x10000)) (then (return (i32.const 1))))
    (if (i32.ge_s (call $wnd_table_find (local.get $hwnd)) (i32.const 0))
      (then (return (i32.const 1))))
    (i32.ne (call $host_get_window_info (local.get $hwnd) (i32.const 4)) (i32.const 0)))

  ;; A shared LONG can span adjacent live allocations. Admit all four bytes
  ;; before storing any, retaining per-DWORD failure atomicity and allowing
  ;; the earlier complete RECT fields to survive a later authority fault.
  ;; Ordinary, sparse and NULL outputs keep their existing scalar policy.
  (func $getwindowrect_store_long (param $dst i32) (param $value i32)
    (if (call $shared_heap_address (local.get $dst))
      (then
        (if (i32.atomic.load offset=4 (global.get $WRITER_SESSION))
          (then (drop (call $writer_check))))
        (drop (call $gl8 (local.get $dst)))
        (drop (call $gl8 (i32.add (local.get $dst) (i32.const 1))))
        (drop (call $gl8 (i32.add (local.get $dst) (i32.const 2))))
        (drop (call $gl8 (i32.add (local.get $dst) (i32.const 3))))
        (call $gs8 (local.get $dst) (local.get $value))
        (call $gs8 (i32.add (local.get $dst) (i32.const 1)) (i32.shr_u (local.get $value) (i32.const 8)))
        (call $gs8 (i32.add (local.get $dst) (i32.const 2)) (i32.shr_u (local.get $value) (i32.const 16)))
        (call $gs8 (i32.add (local.get $dst) (i32.const 3)) (i32.shr_u (local.get $value) (i32.const 24))))
      (else (call $gs32 (local.get $dst) (local.get $value)))))

  ;; 93: GetWindowRect
  (func $handle_GetWindowRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $allocation i32) (local $stage i32) (local $invalid i32)
    (local $left i32) (local $top i32) (local $right i32) (local $bottom i32)
    ;; GetWindowRect(hwnd, lpRect) — fills RECT with screen coords
    ;; Preserve ordinary validity/error order before consulting a foreign owner.
    (local.set $invalid (i32.or
      (i32.eqz (call $window_handle_valid (local.get $arg0)))
      (call $wnd_lookup_retired (local.get $arg0))))
    (if (i32.and
          (i32.eqz (local.get $invalid))
          (i32.and (i32.ne (local.get $arg0) (i32.const 0x10000))
            (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0))))
      (then (local.set $invalid (call $host_getwindowrect_foreign_retired (local.get $arg0)))))
    ;; A retired row can still have renderer publication during teardown.
    (if (local.get $invalid)
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; The host writes contiguous physical bytes and may reenter Wasm for
    ;; child geometry. Own the staging allocation until its result is saved.
    ;; Aligning 16 bytes within 31 keeps the RECT inside one guest page even
    ;; when the allocator's backing pages are not physically adjacent.
    (local.set $allocation (call $heap_alloc (i32.const 31)))
    (if (i32.eqz (local.get $allocation))
      (then
        (global.set $last_error (i32.const 8)) ;; ERROR_NOT_ENOUGH_MEMORY
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (local.set $stage (call $g2w
      (i32.and (i32.add (local.get $allocation) (i32.const 15)) (i32.const -16))))
    (call $host_get_window_rect (local.get $arg0) (local.get $stage))
    (local.set $left (i32.load (local.get $stage)))
    (local.set $top (i32.load offset=4 (local.get $stage)))
    (local.set $right (i32.load offset=8 (local.get $stage)))
    (local.set $bottom (i32.load offset=12 (local.get $stage)))
    (call $heap_free (local.get $allocation))
    (call $getwindowrect_store_long (local.get $arg1) (local.get $left))
    (call $getwindowrect_store_long (i32.add (local.get $arg1) (i32.const 4)) (local.get $top))
    (call $getwindowrect_store_long (i32.add (local.get $arg1) (i32.const 8)) (local.get $right))
    (call $getwindowrect_store_long (i32.add (local.get $arg1) (i32.const 12)) (local.get $bottom))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 94: GetDlgCtrlID(hwnd) → this live window's full control ID.
  (func $handle_GetDlgCtrlID (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Retirement precedes control-row cleanup. Only a live guest HWND may
    ;; read its ID; destruction callbacks still run before retirement.
    (i32.store offset=0 (global.get $reg_base)
      (if (result i32) (call $wnd_lookup_live (local.get $arg0))
        (then (call $ctrl_table_get_id (local.get $arg0)))
        (else
          (if (result i32) (i32.or (i32.eqz (local.get $arg0))
              (call $wnd_lookup_retired (local.get $arg0)))
            (then (i32.const 0))
            (else (call $host_get_window_info (local.get $arg0) (i32.const 11)))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; 95: GetDlgItemTextA(hDlg, nIDDlgItem, lpString, nMaxCount) → int
  ;; Implemented as GetDlgItem + WM_GETTEXT so the control's own wndproc
  ;; serves the text from its EditState / ButtonState / StaticState — the
  ;; JS _controlText Map that used to cache these strings is gone.
  ;; A dialog item's text as ANSI, into the guest buffer $buf ($max bytes).
  ;; Both spellings of GetDlgItemText ask the control the same question and
  ;; differ only in the encoding they hand back.
  (func $dlg_item_text_ansi (param $hdlg i32) (param $id i32) (param $buf i32) (param $max i32) (result i32)
    (local $ctrl i32)
    (local.set $ctrl (call $ctrl_find_by_id (local.get $hdlg) (local.get $id)))
    (if (local.get $ctrl)
      (then (return (call $wnd_send_message (local.get $ctrl)
              (i32.const 0x000D)              ;; WM_GETTEXT
              (local.get $max)                ;; nMaxCount
              (local.get $buf)))))            ;; lpString (guest ptr)
    ;; Empty string on miss, matching Win32. NOTE: i32.and is BITWISE — for
    ;; a logical "ptr non-null AND len > 0" coerce both sides to 0/1 first,
    ;; otherwise an even-aligned ptr & 1 = 0 and the null-terminator never lands.
    (if (i32.and (i32.ne (local.get $buf) (i32.const 0))
                 (i32.gt_u (local.get $max) (i32.const 0)))
      (then (i32.store8 (call $g2w (local.get $buf)) (i32.const 0))))
    (i32.const 0))

  (func $handle_GetDlgItemTextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ctrl i32) (local $valid i32) (local $wp i32) (local $len i32) (local $guest i32)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
    ;; Preserve the shared Win16 byte helper and its existing adapter route.
    (if (global.get $code16)
      (then
        (i32.store (global.get $reg_base) (call $dlg_item_text_encoded
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (i32.const 0)))
        (return)))
    (i32.store (global.get $reg_base) (i32.const 0))
    (if (i32.or (i32.eqz (local.get $arg2)) (i32.le_s (local.get $arg3) (i32.const 0)))
      (then (return)))
    (call $gs8 (local.get $arg2) (i32.const 0))
    ;; As for the W entry, NULL/retired parents cannot select a child through
    ;; an unrelated top-level row or a renderer publication awaiting teardown.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid)) (then (return)))
    (local.set $ctrl (call $ctrl_find_by_id (local.get $arg0) (local.get $arg1)))
    (if (i32.eqz (call $wnd_lookup_live (local.get $ctrl))) (then (return)))
    (local.set $wp (call $wnd_table_get (local.get $ctrl)))
    ;; Only a current-thread Unicode guest/subclass/native DLL procedure
    ;; receives owned WCHAR scratch. Capacity and bounded ACP conversion are
    ;; shared with SendMessageA; never size output from the child's caption.
    (local.set $guest (i32.and
          (i32.and (i32.ne (local.get $wp) (i32.const 0))
                   (i32.lt_u (local.get $wp) (global.get $WNDPROC_BUILTIN)))
          (i32.and (i32.eqz (global.get $host_shadow))
            (i32.eq (call $wnd_get_thread (local.get $ctrl)) (global.get $current_thread_id)))))
    (if (i32.or
          (i32.and (local.get $guest)
                   (i32.ne (call $wnd_unicode_get (local.get $ctrl)) (i32.const 0)))
          (i32.and (call $is_wndproc_marker (local.get $wp))
            (i32.and (call $stock_settext_is_wide (local.get $ctrl))
              (i32.eq (call $wnd_get_thread (local.get $ctrl)) (global.get $current_thread_id)))))
      (then
        (local.set $len (call $wnd_send_gettext_ansi
          (local.get $ctrl) (local.get $arg3) (local.get $arg2))))
      (else
        (local.set $len (call $dlg_item_text_ansi
          (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
        (if (local.get $guest)
          (then
            (if (i32.eqz (global.get $wnd_send_completed)) (then (unreachable)))
            ;; As in GetWindowTextA, a native ANSI procedure may fill capacity
            ;; and return the truncated count without supplying the NUL.
            (if (i32.lt_s (local.get $len) (i32.const 0))
              (then (local.set $len (i32.const 0))))
            (if (i32.ge_u (local.get $len) (local.get $arg3))
              (then (local.set $len (i32.sub (local.get $arg3) (i32.const 1)))))
            (call $gs8 (i32.add (local.get $arg2) (local.get $len)) (i32.const 0))))))
    (i32.store (global.get $reg_base) (local.get $len))
  )

  ;; 96: GetDlgItem(hDlg, nIDDlgItem) → HWND of child control
  ;; Returns NULL if hDlg is 0 or child not found; otherwise real control HWND
  (func $handle_GetDlgItem (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $result i32)
    ;; A retired parent cannot supply controls while its row is still linked.
    ;; Keep the existing policy for absent/renderer-only parent handles.
    (if (i32.or (i32.eqz (local.get $arg0))
                (call $wnd_lookup_retired (local.get $arg0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; Look up real HWND from the control table. Returning a fabricated HWND
    ;; makes later APIs like SetWindowTextA report success against a non-window,
    ;; which hides missing-template/control bugs from the app.
    (local.set $result (call $ctrl_find_by_id (local.get $arg0) (local.get $arg1)))
    ;; Local parent/ID/duplicate selection remains entirely in the helper.
    ;; A live foreign parent's children belong to another USER table.
    (if (i32.and (i32.eqz (local.get $result))
                 (i32.eqz (call $wnd_lookup_live (local.get $arg0))))
      (then (local.set $result
        (call $host_get_dialog_item (local.get $arg0) (local.get $arg1)))))
    ;; DestroyWindow retires a control before unlinking its ID record. Keep
    ;; the helper's current ID/duplicate ordering, but never return that HWND.
    (if (call $wnd_lookup_retired (local.get $result))
      (then (local.set $result (i32.const 0))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

  ;; A POINT LONG can span independently live shared allocations. Admit its
  ;; four bytes before writing any, retaining scalar atomicity and X-before-Y
  ;; fault order. The starting address selects authority for the whole LONG,
  ;; including a later byte outside the shared pool; gl8 would reclassify it.
  ;; Ordinary, sparse and NULL outputs keep the existing gs32 policy.
  (func $getcursorpos_store_long (param $dst i32) (param $value i32)
    (if (call $shared_heap_address (local.get $dst))
      (then
        (if (i32.atomic.load offset=4 (global.get $WRITER_SESSION))
          (then (drop (call $writer_check))))
        (drop (call $host_shared_heap (i32.const 10) (local.get $dst) (i32.const 1) (i32.const 0) (i32.const 0)))
        (drop (call $host_shared_heap (i32.const 10) (i32.add (local.get $dst) (i32.const 1)) (i32.const 1) (i32.const 0) (i32.const 0)))
        (drop (call $host_shared_heap (i32.const 10) (i32.add (local.get $dst) (i32.const 2)) (i32.const 1) (i32.const 0) (i32.const 0)))
        (drop (call $host_shared_heap (i32.const 10) (i32.add (local.get $dst) (i32.const 3)) (i32.const 1) (i32.const 0) (i32.const 0)))
        (call $gs8 (local.get $dst) (local.get $value))
        (call $gs8 (i32.add (local.get $dst) (i32.const 1)) (i32.shr_u (local.get $value) (i32.const 8)))
        (call $gs8 (i32.add (local.get $dst) (i32.const 2)) (i32.shr_u (local.get $value) (i32.const 16)))
        (call $gs8 (i32.add (local.get $dst) (i32.const 3)) (i32.shr_u (local.get $value) (i32.const 24))))
      (else (call $gs32 (local.get $dst) (local.get $value)))))

  ;; 97: GetCursorPos
  (func $handle_GetCursorPos (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $pos i32)
    (local.set $pos (call $cursor_screen_pos))
    (call $getcursorpos_store_long (local.get $arg0) (i32.extend16_s (local.get $pos)))
    (call $getcursorpos_store_long (i32.add (local.get $arg0) (i32.const 4)) (i32.shr_s (local.get $pos) (i32.const 16)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; The cursor's screen position as USER reports it, packed (y << 16) | x:
  ;; GetCursorPos and the TrackMouseEvent leave/hover checks read the same
  ;; clamped point.
  (func $cursor_screen_pos (result i32)
    (local $pos i32)
    (local $x i32)
    (local $y i32)
    (local $lim i32)
    (local.set $pos (call $host_get_mouse_position))
    (local.set $x (i32.extend16_s (local.get $pos)))
    (local.set $y (i32.shr_s (local.get $pos) (i32.const 16)))
    ;; The Windows cursor never leaves the screen (SM_CXSCREEN x SM_CYSCREEN,
    ;; the DirectDraw mode while one is set) or an active ClipCursor
    ;; rectangle, and games index framebuffers with it unchecked. A browser
    ;; pointer can: Red Alert dragged a selection box past the picture, drew a
    ;; vertical line of length -3 and its pixel loop (0x5a3033) ran down 1.25M
    ;; rows into the shared arena (berrry.wine crash report 2026-11-24).
    (local.set $lim (call $screen_metric_w))
    (if (i32.gt_s (local.get $lim) (i32.const 0)) (then
      (if (i32.ge_s (local.get $x) (local.get $lim))
        (then (local.set $x (i32.sub (local.get $lim) (i32.const 1)))))
      (if (i32.lt_s (local.get $x) (i32.const 0)) (then (local.set $x (i32.const 0))))))
    (local.set $lim (call $screen_metric_h))
    (if (i32.gt_s (local.get $lim) (i32.const 0)) (then
      (if (i32.ge_s (local.get $y) (local.get $lim))
        (then (local.set $y (i32.sub (local.get $lim) (i32.const 1)))))
      (if (i32.lt_s (local.get $y) (i32.const 0)) (then (local.set $y (i32.const 0))))))
    (call $clip_cursor_clamp
      (i32.or (i32.and (local.get $x) (i32.const 0xFFFF))
        (i32.shl (local.get $y) (i32.const 16)))))

  ;; 98: GetLastActivePopup(hWnd) — 1 arg stdcall. USER remembers the last
  ;; active direct owned popup; child/owned windows and empty groups return hWnd.
  ;; The per-owner state and validation are keyed by live window-table slots.
  (func $handle_GetLastActivePopup (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $wnd_get_last_active_popup (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; 99: GetFocus — the calling queue's live focus, or NULL. An idle/shadow
  ;; instance or a retired foreign HWND cannot supply focus for this thread.
  (func $handle_GetFocus (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (select (global.get $focus_hwnd) (i32.const 0)
        (i32.and (call $wnd_lookup_live (global.get $focus_hwnd))
          (i32.eq (call $wnd_get_thread (global.get $focus_hwnd))
            (global.get $current_thread_id)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))))

  ;; 100: ReleaseDC(hwnd, hdc) — release the WAT-owned DC, return 1.
  (func $handle_ReleaseDC (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (drop (call $host_release_dc (local.get $arg1)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 101: SetWindowLongA — STUB: unimplemented
  (func $handle_SetWindowLongA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $wndproc i32) (local $thunk_idx i32) (local $thunk_api i32)
    (local $slot i32) (local $dialog_marked i32) (local $owner_pid i32)
    ;; Teardown retains metadata after retirement. Reject that lifetime before
    ;; any setter; live destruction callbacks and absent-HWND policy still pass.
    (if (call $wnd_lookup_retired (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    ;; SetWindowLongA(hWnd, nIndex, dwNewLong) — nIndex is signed
    ;; GWL_WNDPROC=-4, GWL_USERDATA=-21, GWL_STYLE=-16, GWL_EXSTYLE=-20, GWL_ID=-12
    ;; Also positive indices for dialog extra bytes (DWLP_USER etc.)
    (if (i32.eq (local.get $arg1) (i32.const -21))  ;; GWL_USERDATA
      (then
        (i32.store offset=0 (global.get $reg_base) (call $wnd_set_userdata (local.get $arg0) (local.get $arg2)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (if (i32.eq (local.get $arg1) (i32.const -4))   ;; GWL_WNDPROC — subclass
      (then
        ;; A procedure belongs to this process's address space. A foreign
        ;; desktop HWND must not acquire a local row through wnd_table_set:
        ;; that alias would also shadow every later named-field owner query.
        ;; Other indices retain their own policies; absent host-only targets
        ;; still follow the existing procedure path.
        (if (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0))
          (then
            (local.set $owner_pid
              (call $host_get_window_info (local.get $arg0) (i32.const 3)))
            (if (i32.and (i32.ne (local.get $owner_pid) (i32.const 0))
                  (i32.ne (local.get $owner_pid) (call $current_process_id)))
              (then
                (i32.store offset=0 (global.get $reg_base) (i32.const 0))
                (i32.store offset=16 (global.get $reg_base)
                  (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
                (return)))))
        (i32.store offset=0 (global.get $reg_base)
          (call $wndproc_public (local.get $arg0) (call $wnd_table_get (local.get $arg0))))  ;; return old wndproc
        ;; Top-level placeholders have no previous guest proc. Native controls,
        ;; however, must return the built-in sentinel so subclasses can chain
        ;; stateful messages through CallWindowProc.
        (if (i32.and
              (i32.eq (i32.load offset=0 (global.get $reg_base)) (global.get $WNDPROC_BUILTIN))
              (i32.eqz (call $ctrl_table_get_class (local.get $arg0))))
          (then (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
        ;; If old wndproc is 0 (not in table), fall back to global wndproc for main window
        (if (i32.and (i32.eqz (i32.load offset=0 (global.get $reg_base)))
                     (i32.eq (local.get $arg0) (global.get $main_hwnd)))
          (then (i32.store offset=0 (global.get $reg_base) (global.get $wndproc_addr))))
        ;; WAT-native trackbars already implement the common-control messages
        ;; Funtris uses. Letting the app replace their wndproc routes every
        ;; initialization SendMessage through an x86 subclass chain that never
        ;; reaches browser-idle again, so keep the native wndproc installed.
        (if (i32.eq (call $ctrl_table_get_class (local.get $arg0)) (i32.const 19))
          (then
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
            (return)))
        ;; Putting a native control's GWL_WNDPROC back (an app removing its
        ;; subclass) reinstalls the native proc, and makes an unclassified
        ;; window that control, as installing USER's EDIT proc would on Windows.
        (local.set $wndproc (local.get $arg2))
        (local.set $slot (call $wndproc_ctrl_kind (local.get $arg2)))
        (if (local.get $slot)
          (then
            (local.set $wndproc (global.get $WNDPROC_CTRL_NATIVE))
            (call $wndproc_adopt_ctrl_kind (local.get $arg0) (local.get $slot))))
        (call $wnd_table_set (local.get $arg0) (local.get $wndproc)) ;; set new wndproc
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (if (i32.eq (local.get $arg1) (i32.const -12))  ;; GWL_ID
      (then
        ;; CONTROL_TABLE+4 is the ONLY copy of the notification id, so this one
        ;; store is the whole of GWL_ID. There used to be a second store here
        ;; hand-syncing ButtonState's own copy — a bare (i32.store offset=12)
        ;; against a record declared in another file — because a control whose
        ;; id is reassigned after creation must notify with the NEW id (VCL
        ;; creates TNewButton with hMenu=0 and assigns its id immediately
        ;; afterward; a stale zero made its mouse release notify the form as
        ;; command 0). That sync covered ctrl_class 1 and no other, so combo
        ;; boxes, list boxes, list views and colour grids kept notifying with
        ;; the id they were created with. Deleting the duplicate field fixes
        ;; all five at once and removes the raw offset.
        (i32.store offset=0 (global.get $reg_base) (call $ctrl_table_set_id (local.get $arg0) (local.get $arg2)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (if (i32.eq (local.get $arg1) (i32.const -16))  ;; GWL_STYLE
      (then
        (i32.store offset=0 (global.get $reg_base) (call $wnd_set_style (local.get $arg0) (local.get $arg2)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (if (i32.eq (local.get $arg1) (i32.const -20))  ;; GWL_EXSTYLE
      (then
        (i32.store offset=0 (global.get $reg_base) (call $ctrl_get_ex_style (local.get $arg0)))  ;; old value
        (call $ctrl_set_ex_style (local.get $arg0) (local.get $arg2))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    ;; Dialog and registered-window extra bytes are independent of application
    ;; GWL_USERDATA. WinHelp's toolbar uses multiple positive LONG offsets.
    (if (i32.ge_s (local.get $arg1) (i32.const 0))
      (then
        ;; DWLP_DLGPROC is byte offset 4 on Win32. A raw dialog class can use
        ;; USER32's imported DefDlgProcA/W thunk as its registered WNDPROC,
        ;; then attach the actual DLGPROC with SetWindowLong. Keep that proc in
        ;; the dialog table: treating it as ordinary class-extra data makes
        ;; DefDlgProc silently discard WM_INITDIALOG and every owner-draw call.
        (local.set $wndproc (call $wnd_table_get (local.get $arg0)))
        (local.set $slot (call $wnd_table_find (local.get $arg0)))
        (local.set $dialog_marked (i32.const 0))
        (if (i32.ge_s (local.get $slot) (i32.const 0))
          (then
            (local.set $dialog_marked
              (i32.load offset=8 (call $dialog_state_addr (local.get $slot))))))
        (local.set $thunk_api (i32.const -1))
        (if (thunk-contains (local.get $wndproc))
          (then
            (local.set $thunk_idx
              (i32.div_u
                (i32.sub (local.get $wndproc) (global.get $thunk_guest_base))
                (i32.const 8)))
            (local.set $thunk_api
              (i32.load (i32.add
                (i32.add (global.get $THUNK_BASE)
                  (i32.mul (local.get $thunk_idx) (i32.const 8)))
                (i32.const 4))))))
        (if (i32.and
              (i32.eq (local.get $arg1) (i32.const 4))
              (i32.or
                (i32.eq (local.get $wndproc) (global.get $WNDPROC_DIALOG))
                (i32.or
                  (i32.ne (local.get $dialog_marked) (i32.const 0))
                  (i32.or
                    (call $wnd_class_is_dialog (local.get $arg0))
                    (i32.or
                      (i32.eq (local.get $thunk_api) (i32.const 2649))
                      (i32.eq (local.get $thunk_api) (i32.const 2650)))))))
          (then
            (i32.store offset=0 (global.get $reg_base) (call $dialog_proc_set (local.get $arg0) (local.get $arg2)))
            (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
            (return)))
        (if (call $dialog_proc_get (local.get $arg0))
          (then
            (i32.store offset=0 (global.get $reg_base) (call $dialog_extra_set
              (local.get $arg0) (local.get $arg1) (local.get $arg2))))
          (else
            (i32.store offset=0 (global.get $reg_base) (call $wnd_extra_set
              (local.get $arg0) (local.get $arg1) (local.get $arg2)))))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    ;; Default: return 0 for unhandled indices
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; SetWindowWord(hWnd, nIndex, wNewWord) → WORD (previous value)
  ;;
  ;; Win16's window-word API, still exported by USER32 and still used: Win98's
  ;; System Monitor calls it for View > Hide Title Bar, and with no entry point
  ;; registered that menu item was a hard fail-fast crash.
  ;;
  ;; A negative index names the same field as SetWindowLong -- GWL_WNDPROC -4,
  ;; GWL_ID -12, GWL_STYLE -16 and friends -- so hand those to the 32-bit
  ;; handler and narrow the result, rather than keeping a second copy of that
  ;; logic. Both are stdcall(3), so it pops the frame correctly for us too.
  ;;
  ;; A non-negative index is a byte offset into the window's extra bytes, and
  ;; the whole point of this call is that it touches exactly two of them:
  ;; widening it to a dword store would silently clobber the neighbouring word.
  (func $handle_SetWindowWord (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $slot i32) (local $p i32) (local $old i32)
    (if (i32.lt_s (local.get $arg1) (i32.const 0))
      (then
        (call $handle_SetWindowLongA
          (local.get $arg0) (local.get $arg1)
          (i32.and (local.get $arg2) (i32.const 0xFFFF))
          (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
        (i32.store offset=0 (global.get $reg_base) (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
        (return)))
    (local.set $slot (call $wnd_table_find (local.get $arg0)))
    ;; A word needs both bytes inside this window's allocated extent.
    (if (i32.or (i32.lt_s (local.get $slot) (i32.const 0))
                (i32.or (call $wnd_lookup_retired (local.get $arg0))
                  (i32.eqz (call $wnd_extra_index_ok
                    (local.get $slot) (local.get $arg1) (i32.const 2)))))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (local.set $p (call $wnd_extra_addr (local.get $slot) (local.get $arg1)))
    (local.set $old (i32.load16_u (local.get $p)))
    (i32.store16 (local.get $p) (i32.and (local.get $arg2) (i32.const 0xFFFF)))
    (i32.store offset=0 (global.get $reg_base) (local.get $old))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; GetWindowWord(hWnd, nIndex) → WORD. Positive indices read exactly two
  ;; bytes, including the final word of cbWndExtra. They are never DWLP_*
  ;; LONG slots: a Win16 window's ordinary word at4 is not its DLGPROC.
  (func $handle_GetWindowWord (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $slot i32) (local $value i32)
    (if (i32.lt_s (local.get $arg1) (i32.const 0))
      (then
        (call $handle_GetWindowLongA
          (local.get $arg0) (local.get $arg1) (local.get $arg2)
          (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
        (i32.store offset=0 (global.get $reg_base)
          (i32.and (i32.load offset=0 (global.get $reg_base)) (i32.const 0xFFFF)))
        (return)))
    (local.set $slot (call $wnd_table_find (local.get $arg0)))
    (if (i32.and (i32.eqz (call $wnd_lookup_retired (local.get $arg0)))
          (call $wnd_extra_index_ok (local.get $slot) (local.get $arg1) (i32.const 2)))
      (then (local.set $value
        (i32.load16_u (call $wnd_extra_addr (local.get $slot) (local.get $arg1))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $value))
    (i32.store offset=16 (global.get $reg_base)
      (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 102: SetWindowTextA
  (func $handle_SetWindowTextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $wa i32) (local $len i32) (local $valid i32) (local $wp i32)
    ;; Admit before reading text or publishing a caption. Retired guest rows
    ;; outrank host state; renderer-only windows remain supported targets.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; Same-process custom top-level windows own WM_SETTEXT, including its
    ;; result. Only default forwarding may publish their caption. Keep the
    ;; existing native/control, dialog-marker and Win16 routes below intact.
    (local.set $wp (call $wnd_table_get (local.get $arg0)))
    (if (i32.and
          (i32.and (i32.eqz (call $wnd_get_parent (local.get $arg0)))
                   (i32.eqz (call $ctrl_table_get_class (local.get $arg0))))
          (i32.and
            (i32.and (i32.ne (local.get $wp) (i32.const 0))
                     (i32.lt_u (local.get $wp) (global.get $WNDPROC_BUILTIN)))
            (i32.and (i32.eqz (global.get $code16))
              (i32.eq (call $wnd_get_thread (local.get $arg0))
                      (global.get $current_thread_id)))))
      (then
        (i32.store (global.get $reg_base) (call $wnd_send_settext_ansi
          (local.get $arg0) (i32.const 0) (local.get $arg1)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; ANSI entry must widen only for the stock procedure that consumes WCHARs.
    (if (i32.and (i32.eqz (global.get $code16))
          (i32.and (call $is_wndproc_marker (call $wnd_table_get (local.get $arg0)))
                   (call $stock_settext_is_wide (local.get $arg0))))
      (then
        (i32.store (global.get $reg_base) (call $wnd_send_settext_ansi
          (local.get $arg0) (i32.const 0) (local.get $arg1)))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (local.set $wa (call $g2w (local.get $arg1)))
    (local.set $len (call $guest_strlen (local.get $arg1)))
    ;; Child controls treat SetWindowText as WM_SETTEXT on their own wndproc.
    ;; Top-level dialogs/windows still update the caption title table below.
    (if (i32.and
          (i32.ne (call $ctrl_table_get_class (local.get $arg0)) (i32.const 0))
          (i32.or
            (i32.lt_u (call $ctrl_table_get_class (local.get $arg0)) (i32.const 10))
            (i32.gt_u (call $ctrl_table_get_class (local.get $arg0)) (i32.const 16))))
      (then
        (i32.store offset=0 (global.get $reg_base) (call $control_wndproc_dispatch
          (local.get $arg0) (i32.const 0x000C) (i32.const 0) (local.get $arg1)))
        (call $host_set_window_text (local.get $arg0) (local.get $wa))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; Native child windows such as RichEdit20A are not WAT control-table
    ;; controls, but SetWindowText still maps to WM_SETTEXT for them. Without
    ;; this, WordPad's File->New title reset succeeds while the RichEdit buffer
    ;; keeps the previous document text.
    (if (i32.and
          (i32.ne (call $wnd_get_parent (local.get $arg0)) (i32.const 0))
          (i32.ne (call $wnd_table_get (local.get $arg0)) (i32.const 0)))
      (then
        (call $richedit_format_reset_hwnd (local.get $arg0))
        (call $title_table_set (local.get $arg0) (local.get $wa) (local.get $len))
        (i32.store offset=0 (global.get $reg_base) (call $wnd_send_message
          (local.get $arg0) (i32.const 0x000C) (i32.const 0) (local.get $arg1)))
        (call $host_set_window_text (local.get $arg0) (local.get $wa))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    ;; Store in TITLE_TABLE so DefWindowProc WM_NCPAINT can redraw the
    ;; caption text from WAT-side state. Also post WM_NCPAINT.
    (call $title_table_set (local.get $arg0) (local.get $wa) (local.get $len))
    (call $nc_flags_set (local.get $arg0) (i32.const 1))
    ;; SetWindowText can run inside a synchronous common-dialog hook, where
    ;; the normal deferred NC-paint scan cannot run until after the modal
    ;; frame is already exposed. Paint the new caption immediately as USER does.
    (call $defwndproc_do_ncpaint (local.get $arg0))
    (call $host_set_window_text (local.get $arg0) (local.get $wa))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 103: SetDlgItemTextA — delegate to the control's wndproc via
  ;; WM_SETTEXT so EditState / ButtonState / StaticState own the string.
  (func $handle_SetDlgItemTextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ctrl i32) (local $wa i32) (local $len i32) (local $valid i32) (local $result i32)
    ;; Lookup can still see a retiring row, and NULL/ID zero can match a
    ;; top-level window. Admit the parent and child before any text effects.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (local.get $valid)
      (then (local.set $ctrl (call $ctrl_find_by_id (local.get $arg0) (local.get $arg1)))))
    (if (call $wnd_lookup_live (local.get $ctrl))
      (then
        ;; Preserve builtin title mirrors and the existing Win16 queued-send
        ;; bridge. A synchronous registered procedure owns WM_SETTEXT; only
        ;; its default forwarding may publish a caption, including on refusal.
        (if (i32.or (global.get $code16)
                    (i32.ge_u (call $wnd_table_get (local.get $ctrl)) (global.get $WNDPROC_BUILTIN)))
          (then
            (if (local.get $arg2)
              (then
                (local.set $wa (call $g2w (local.get $arg2)))
                (local.set $len (call $strlen (local.get $wa)))))
            (call $title_table_set (local.get $ctrl) (local.get $wa) (local.get $len))))
        (if (i32.and (i32.eqz (global.get $code16))
                     (call $stock_settext_is_wide (local.get $ctrl)))
          (then
            (local.set $result (call $wnd_send_settext_ansi
              (local.get $ctrl) (i32.const 0) (local.get $arg2))))
          (else
            (local.set $result (call $wnd_send_message (local.get $ctrl)
              (i32.const 0x000C) (i32.const 0) (local.get $arg2)))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)
  )

  ;; 104: SetDlgItemInt(hDlg, nIDDlgItem, uValue, bSigned) — format integer
  ;; into decimal ASCII and delegate to WM_SETTEXT on the child edit.
  (func $handle_SetDlgItemInt (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ctrl i32) (local $buf i32) (local $buf_w i32)
    (local $val i32) (local $neg i32) (local $tmp i32)
    (local $digits i32) (local $i i32) (local $valid i32) (local $result i32)
    ;; Match SetDlgItemText's lifetime admission before lookup or formatting:
    ;; NULL/ID zero can match a root row, and retired rows can remain published.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (local.get $valid)
      (then (local.set $ctrl (call $ctrl_find_by_id (local.get $arg0) (local.get $arg1)))))
    (if (call $wnd_lookup_live (local.get $ctrl))
      (then
        (local.set $val (local.get $arg2))
        (local.set $neg (i32.const 0))
        (if (i32.and (i32.ne (local.get $arg3) (i32.const 0))
                     (i32.lt_s (local.get $val) (i32.const 0)))
          (then
            (local.set $neg (i32.const 1))
            (local.set $val (i32.sub (i32.const 0) (local.get $val)))))
        ;; 16-byte scratch is plenty: max 10 digits + sign + NUL
        (local.set $buf (call $heap_alloc (i32.const 16)))
        (if (local.get $buf)
          (then
            (local.set $buf_w (call $g2w (local.get $buf)))
            ;; Count digits (at least 1 for val==0)
            (local.set $tmp (local.get $val))
            (local.set $digits (i32.const 1))
            (block $cnt_done (loop $cnt
              (local.set $tmp (i32.div_u (local.get $tmp) (i32.const 10)))
              (br_if $cnt_done (i32.eqz (local.get $tmp)))
              (local.set $digits (i32.add (local.get $digits) (i32.const 1)))
              (br $cnt)))
            ;; Write sign if needed
            (if (local.get $neg)
              (then
                (i32.store8 (local.get $buf_w) (i32.const 0x2D))  ;; '-'
                (local.set $buf_w (i32.add (local.get $buf_w) (i32.const 1)))))
            ;; Emit digits right-to-left
            (local.set $i (i32.sub (local.get $digits) (i32.const 1)))
            (local.set $tmp (local.get $val))
            (block $emit_done (loop $emit
              (i32.store8
                (i32.add (local.get $buf_w) (local.get $i))
                (i32.add (i32.const 0x30) (i32.rem_u (local.get $tmp) (i32.const 10))))
              (local.set $tmp (i32.div_u (local.get $tmp) (i32.const 10)))
              (br_if $emit_done (i32.eqz (local.get $i)))
              (local.set $i (i32.sub (local.get $i) (i32.const 1)))
              (br $emit)))
            ;; NUL terminator
            (i32.store8 (i32.add (local.get $buf_w) (local.get $digits)) (i32.const 0))
            ;; The formatter produces ANSI digits; a Unicode child needs the
            ;; established SETTEXT conversion. Its procedure owns the result
            ;; and caption, including refusal or explicit default forwarding.
            ;; If conversion cannot allocate, no send starts; its zero result
            ;; can release this formatter without inheriting an older status.
            (global.set $wnd_send_completed (i32.const 1))
            (local.set $result (call $wnd_send_settext_ansi
              (local.get $ctrl) (i32.const 0) (local.get $buf)))
            ;; A bounded incomplete send is not a return from the procedure.
            ;; Keep its input alive for host-quiescent recovery, as the shared
            ;; conversion helper does for its own temporary input.
            (if (i32.eqz (global.get $wnd_send_completed)) (then (unreachable)))
            (call $heap_free (local.get $buf)))))
      )
    (i32.store offset=0 (global.get $reg_base) (local.get $result))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; stdcall, 4 args
  )

  ;; 105: SetForegroundWindow(hWnd) — 1 arg stdcall
  (func $handle_SetForegroundWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $activate_window_with_host (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; SwitchToThisWindow(hWnd, fAltTab) — activate renderer window
  (func $handle_SwitchToThisWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (drop (call $activate_window_with_host (local.get $arg0)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; CloseWindow(hWnd) — despite the name, Win32 minimizes the window.
  (func $handle_CloseWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $top i32) (local $slot i32) (local $valid i32)
    ;; NULL can find an empty slot, not a window. A retired guest row also
    ;; outranks a lingering host mirror; a live row needs no nonzero WNDPROC.
    ;; Preserve the supported renderer-only fallback before any minimize effect.
    (if (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_retired (local.get $arg0))))
      (then
        (local.set $valid (call $wnd_lookup_live (local.get $arg0)))
        (if (i32.eqz (local.get $valid))
          (then (local.set $valid (call $host_get_window_info
            (local.get $arg0) (i32.const 4)))))))
    (if (i32.eqz (local.get $valid))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (local.set $slot (call $wnd_table_find (local.get $arg0)))
    ;; Use the same browser-side transition as SC_MINIMIZE and retain the
    ;; guest-visible bit queried by IsIconic/GetWindowPlacement.
    (call $host_sys_command (local.get $arg0) (i32.const 0xF020)) ;; SC_MINIMIZE
    (if (i32.ge_s (local.get $slot) (i32.const 0))
      (then
        (call $wnd_apply_show_state (local.get $arg0) (i32.const 6)) ;; SW_MINIMIZE
        (local.set $top (call $wnd_top_level (local.get $arg0)))
        (if (i32.eq (global.get $active_hwnd) (local.get $top))
          (then (drop (call $active_window_transition (i32.const 0)))))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; CascadeWindows(hwndParent, how, lpRect, cKids, lpKids) → arranged count.
  (func $handle_CascadeWindows (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $host_arrange_windows
      (i32.const 0) (local.get $arg1)
      (select (call $g2w (local.get $arg2)) (i32.const 0) (i32.ne (local.get $arg2) (i32.const 0)))
      (local.get $arg3)
      (select (call $g2w (local.get $arg4)) (i32.const 0) (i32.ne (local.get $arg4) (i32.const 0)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))

  ;; TileWindows(hwndParent, how, lpRect, cKids, lpKids) → arranged count.
  (func $handle_TileWindows (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $host_arrange_windows
      (i32.const 1) (local.get $arg1)
      (select (call $g2w (local.get $arg2)) (i32.const 0) (i32.ne (local.get $arg2) (i32.const 0)))
      (local.get $arg3)
      (select (call $g2w (local.get $arg4)) (i32.const 0) (i32.ne (local.get $arg4) (i32.const 0)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))

  ;; ArrangeIconicWindows(hwndParent) → height of one icon row (0 if empty).
  (func $handle_ArrangeIconicWindows (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $host_arrange_windows
      (i32.const 2) (local.get $arg0) (i32.const 0) (i32.const 0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; Per-input-thread cursor state lives in shared memory so the browser's
  ;; host-shadow instance can read the owning Worker's visibility decision.
  ;; +0 handle-initialized, +4 handle (NULL is valid), +8 signed display count.
  (func $cursor_thread_addr (param $tid i32) (result i32)
    ;; Guest thread IDs are 1..16; slot zero is the unowned/desktop fallback.
    (if (i32.gt_u (local.get $tid) (global.get $REGFILE_THREADS))
      (then (unreachable)))
    (i32.add (global.get $CURSOR_THREAD_STATE) (i32.shl (local.get $tid) (i32.const 4))))
  (func $cursor_thread_handle (param $tid i32) (result i32)
    (local $p i32)
    (local.set $p (call $cursor_thread_addr (local.get $tid)))
    (if (result i32) (i32.atomic.load (local.get $p))
      (then (i32.atomic.load offset=4 (local.get $p)))
      (else (i32.const 0x67F00))))
  (func $cursor_thread_count (param $tid i32) (result i32)
    (i32.atomic.load offset=8 (call $cursor_thread_addr (local.get $tid))))
  (func $cursor_thread_reset (param $tid i32)
    (local $p i32)
    (if (i32.and (i32.ne (call $capture_live) (i32.const 0))
          (i32.eq (call $capture_publication_word (i32.const 4)) (local.get $tid)))
      (then (call $capture_store (i32.const 0))))
    (local.set $p (call $cursor_thread_addr (local.get $tid)))
    (i32.atomic.store (local.get $p) (i32.const 0))
    (i32.atomic.store offset=8 (local.get $p) (i32.const 0)))

  ;; Helper: apply a new cursor and return the previous handle. Shared by
  ;; $handle_SetCursor and DefWindowProc's WM_SETCURSOR path.
  (func $set_cursor_internal (param $hcur i32) (result i32)
    (local $prev i32) (local $p i32)
    (local.set $p (call $cursor_thread_addr (global.get $current_thread_id)))
    (local.set $prev (call $cursor_thread_handle (global.get $current_thread_id)))
    (i32.atomic.store offset=4 (local.get $p) (local.get $hcur))
    (i32.atomic.store (local.get $p) (i32.const 1))
    ;; A cursor the guest built from bitmaps carries its own pixels; anything
    ;; else is an IDC_* or a PE resource the host resolves from the handle.
    (if (i32.eqz (call $cursor_push (local.get $hcur)))
      (then (call $host_set_cursor (call $icon_opaque_cursor_source (local.get $hcur)))))
    (local.get $prev))

  ;; 106: SetCursor(hCursor) — 1 arg stdcall, returns previous HCURSOR.
  (func $handle_SetCursor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $set_cursor_internal (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; GetCursor() — return the cursor most recently installed by SetCursor.
  ;; SDL queries this while bringing its DirectDraw window to the foreground.
  (func $handle_GetCursor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $cursor_thread_handle (global.get $current_thread_id)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
  )

  ;; Focus transfer policy is shared by Win32 and the far continuation.
  (global $focus_transition_serial (mut i32) (i32.const 0))
  (func $focus_target_allowed (param $hwnd i32) (result i32)
    (local $h i32) (local $depth i32)
    (if (i32.eqz (local.get $hwnd)) (then (return (i32.const 1))))
    (if (i32.eqz (call $wnd_lookup_live (local.get $hwnd)))
      (then (global.set $last_error (i32.const 1400)) (return (i32.const 0))))
    (if (i32.ne (call $wnd_get_thread (local.get $hwnd)) (global.get $current_thread_id))
      (then (return (i32.const 0))))
    (local.set $h (local.get $hwnd))
    (loop $parents
      (if (i32.or (call $ctrl_style_disabled (call $wnd_get_style (local.get $h)))
            (call $wnd_min_get (local.get $h)))
        (then (global.set $last_error (i32.const 87)) (return (i32.const 0))))
      (if (i32.eqz (i32.and (call $wnd_get_style (local.get $h)) (i32.const 0x40000000)))
        (then (return (i32.const 1))))
      (local.set $h (call $wnd_get_parent (local.get $h)))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (if (i32.or (i32.eqz (call $wnd_lookup_live (local.get $h)))
            (i32.ge_u (local.get $depth) (global.get $MAX_WINDOWS)))
        (then (return (i32.const 0))))
      (br $parents))
    (i32.const 0))

  (func $focus_publish (param $hwnd i32) (result i32)
    (local $old i32)
    (local.set $old (global.get $focus_hwnd))
    (global.set $focus_transition_serial (i32.add (global.get $focus_transition_serial) (i32.const 1)))
    (global.set $focus_hwnd (local.get $hwnd))
    (local.get $old))

  (func $focus_transfer_current (param $hwnd i32) (param $serial i32) (result i32)
    (i32.and
      (i32.eq (global.get $focus_transition_serial) (local.get $serial))
      (i32.and (i32.eq (global.get $focus_hwnd) (local.get $hwnd))
        (i32.or (i32.eqz (local.get $hwnd))
          (call $wnd_lookup_live (local.get $hwnd))))))

  (func $focus_set_core (param $hwnd i32) (result i32)
    (local $top i32) (local $generation i64)
    (if (i32.eqz (call $focus_target_allowed (local.get $hwnd))) (then (return (i32.const 0))))
    (local.set $generation (call $wnd_lookup_generation (local.get $hwnd)))
    (if (i32.eq (global.get $focus_hwnd) (local.get $hwnd))
      (then (return (local.get $hwnd))))
    (if (local.get $hwnd)
      (then
        (local.set $top (call $wnd_top_level (local.get $hwnd)))
        ;; SetFocus activates without activation's own closing focus step
        ;; (Wine SetFocus: set_active_window(top, NULL, FALSE, FALSE)); the
        ;; transfer below is the focus change. The transition consumes the
        ;; flag on entry, so a nested activation inside WM_ACTIVATE keeps it.
        (if (i32.ne (global.get $active_hwnd) (local.get $top))
          (then
            (global.set $activation_skip_focus (i32.const 1))
            (drop (call $activate_window_with_host (local.get $top)))
            (global.set $activation_skip_focus (i32.const 0))))
        ;; Activation enters guest callbacks. The original request never owns
        ;; a replacement generation allocated under the same numeric HWND.
        (if (i64.ne (local.get $generation) (call $wnd_lookup_generation (local.get $hwnd)))
          (then (return (i32.const 0))))
        (if (i32.or (i32.ne (global.get $active_hwnd) (local.get $top))
              (i32.eqz (call $focus_target_allowed (local.get $hwnd))))
          (then (return (i32.const 0))))))
    (call $focus_notify_transfer (local.get $hwnd)))

  ;; Publish before notifications and preserve a callback-selected winner.
  ;; Internal control focus changes share this transaction; API activation
  ;; and ABI-specific far completion remain the caller's responsibility.
  (func $focus_notify_transfer (param $hwnd i32) (result i32)
    (local $old i32) (local $serial i32) (local $generation i64)
    ;; Native Win98 snapshots the return HWND AFTER ancestor activation.
    ;; Do not short-circuit a same-focus value reached during that activation:
    ;; the outer transfer still sends the measured self kill/set pair.
    (local.set $generation (call $wnd_lookup_generation (local.get $hwnd)))
    (local.set $old (call $focus_publish (local.get $hwnd)))
    (local.set $serial (global.get $focus_transition_serial))
    (if (local.get $old)
      (then (drop (call $wnd_send_message (local.get $old) (i32.const 8) (local.get $hwnd) (i32.const 0)))))
    (if (i32.and (i32.ne (local.get $hwnd) (i32.const 0))
          (i32.and (call $focus_transfer_current (local.get $hwnd) (local.get $serial))
            (i64.eq (local.get $generation) (call $wnd_lookup_generation (local.get $hwnd)))))
      (then (drop (call $wnd_send_message (local.get $hwnd) (i32.const 7) (local.get $old) (i32.const 0)))))
    ;; Either notification may retire the target while retaining its USER row.
    ;; Clear only this invocation's invalid publication, never a nested winner.
    (if (i32.and (i32.eq (global.get $focus_transition_serial) (local.get $serial))
          (i32.eq (global.get $focus_hwnd) (local.get $hwnd)))
      (then
        (if (i32.or (i32.eqz (call $focus_transfer_current (local.get $hwnd) (local.get $serial)))
              (i64.ne (local.get $generation) (call $wnd_lookup_generation (local.get $hwnd))))
          (then (drop (call $focus_publish (i32.const 0)))))))
    (local.get $old))

  ;; USER's QF_FOCUSNULLSINCEACTIVE: the application called SetFocus(NULL)
  ;; since the last activation was published. Activation's closing focus step
  ;; ($active_window_transition_reason) leaves such a queue without focus.
  (global $focus_null_since_active (mut i32) (i32.const 0))
  ;; Set by $focus_set_core for the activation it starts; read and cleared at
  ;; the entry of $active_window_transition_reason.
  (global $activation_skip_focus (mut i32) (i32.const 0))

  ;; 107: SetFocus(hwnd) — synchronous USER transaction, not posted messages.
  (func $handle_SetFocus (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (i32.eqz (local.get $arg0))
      (then (global.set $focus_null_since_active (i32.const 1))))
    (i32.store (global.get $reg_base) (call $focus_set_core (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  ;; 110: LoadStringA
  (func $handle_LoadStringA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; RT_STRING walker lives in WAT — see $string_load_a in 10-helpers.wat.
    ;; arg0 = hInstance — may be a satellite DLL (e.g. MCM's lang.dll). Route
    ;; the resource lookup to that module for the duration of the call.
    (call $push_rsrc_ctx (local.get $arg0))
    (i32.store offset=0 (global.get $reg_base) (call $string_load_a
      (local.get $arg1)                ;; string ID
      (call $g2w (local.get $arg2))    ;; buffer (WASM ptr)
      (local.get $arg3)))              ;; max chars
    (call $pop_rsrc_ctx)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 111: LoadAcceleratorsA(hInstance, lpTableName). Each distinct resource
  ;; receives a real repository handle; a miss returns NULL rather than the old
  ;; unconditional fixed handle.
  (func $handle_LoadAcceleratorsA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $data i32)
    (call $push_rsrc_ctx (local.get $arg0))
    (local.set $data (call $rsrc_find_data_wa (i32.const 9) (local.get $arg1)))
    (i32.store offset=0 (global.get $reg_base) (call $accel_table_load_owned
      (local.get $data) (i32.div_u (global.get $rsrc_last_size) (i32.const 8)) (local.get $arg0)))
    (call $pop_rsrc_ctx)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 112: EnableWindow
  ;; EnableWindow(hWnd, bEnable) returns nonzero only when the window was
  ;; previously disabled. COMCTL32's modal PropertySheet loop relies on that
  ;; exact Win32 contract: it remembers the owner only when its own disable
  ;; changed state, then re-enables the owner after destroying the sheet.
  (func $handle_EnableWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $style i32) (local $new_style i32) (local $prev_disabled i32)
    (local $generation i64)
    ;; NULL can match an empty table slot; retired rows are not windows.
    (if (i32.eqz (call $wnd_lookup_live (local.get $arg0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
        (return)))
    (local.set $generation (call $wnd_lookup_generation (local.get $arg0)))
    (local.set $style (call $wnd_get_style (local.get $arg0)))
    (local.set $prev_disabled
      (i32.ne
        (i32.and (local.get $style) (i32.const 0x08000000))
        (i32.const 0)))
    (block $enable_state
      ;; Disabling cancels the target's modal input state before WM_ENABLE.
      ;; MFC's modeless modal loops depend on this to release owner capture;
      ;; otherwise every press remains aimed at the now-disabled owner.
      (if (i32.eqz (local.get $arg1))
        (then
          (drop (call $wnd_send_message
            (local.get $arg0) (i32.const 0x001F) (i32.const 0) (i32.const 0)))))
      ;; Cancellation may destroy/reuse the HWND or change its style. This
      ;; invocation retains its entry return value, but no replacement authority.
      (br_if $enable_state (i32.eqz (call $wnd_lookup_live (local.get $arg0))))
      (br_if $enable_state
        (i64.ne (call $wnd_lookup_generation (local.get $arg0)) (local.get $generation)))
      (local.set $style (call $wnd_get_style (local.get $arg0)))
      (if (local.get $arg1)
        (then
          (local.set $new_style
            (i32.and (local.get $style) (i32.const 0xF7FFFFFF))))
        (else
          (local.set $new_style
            (i32.or (local.get $style) (i32.const 0x08000000)))))
      (if (i32.ne (local.get $new_style) (local.get $style))
        (then
          (drop (call $wnd_set_style (local.get $arg0) (local.get $new_style)))
          ;; WM_ENABLE(wParam=bEnable). Most built-in controls ignore it, but
          ;; owner/subclassed windows may rely on the notification.
          (drop (call $wnd_send_message
            (local.get $arg0) (i32.const 0x000A)
            (select (i32.const 1) (i32.const 0) (local.get $arg1))
            (i32.const 0))))))
    (i32.store offset=0 (global.get $reg_base) (local.get $prev_disabled))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

;; 114: EndDialog(hDlg, nResult) — end modal dialog, set result
  (func $handle_EndDialog (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $deferred i32)
    ;; MFC also calls EndDialog on dialogs created through CreateDialogParamA.
    ;; Those modeless dialogs have no CACA0004 pump, so do not poison the
    ;; global modal-completion flags unless this hwnd is the active modal.
    ;; Both tests read the shared mirrors, not this instance's own
    ;; $dlg_pump_hwnd/$dlg_ended: the pump lives on main, and an NSIS installer
    ;; calls EndDialog from its extraction thread, whose private copies are 0.
    ;;
    ;; First EndDialog wins. Real USER only records the result and lets the
    ;; DialogBox loop destroy the window once the DLGPROC has returned, so the
    ;; WM_DESTROY the app then sees is delivered *after* the result has been
    ;; read. We destroy inline, so a DLGPROC that calls EndDialog again from
    ;; its own WM_DESTROY (Disk Cleanup answers WM_DESTROY with
    ;; EndDialog(hDlg, IDCANCEL)) would otherwise overwrite the IDOK the user
    ;; actually chose, and the caller would take the cancel path and exit.
    (if (i32.and
          (i32.and
            (i32.ne (i32.load (global.get $SHARED_DLG_PUMP_HWND)) (i32.const 0))
            (i32.eq (local.get $arg0) (i32.load (global.get $SHARED_DLG_PUMP_HWND))))
          (i32.eqz (i32.load (global.get $SHARED_DLG_ENDED))))
      (then
        (global.set $dlg_ended (i32.const 1))
        (global.set $dlg_result (local.get $arg1))
        (i32.store (global.get $SHARED_DLG_ENDED) (i32.const 1))
        (i32.store (global.get $SHARED_DLG_RESULT) (local.get $arg1))
        ;; CACA0004 checks dlg_ended to exit Wine Assembly's own modal pump.
        ;; A modeless/native dialog loop must finish its synchronous call stack
        ;; instead; yielding here strands Storm's SDlgDialogBoxParam before it
        ;; can observe SDlg_EndDialog and return the selected class.
        (global.set $yield_flag (i32.const 1))
        ;; This dialog belongs to our own modal pump, and CACA0004 tears it
        ;; down the moment the DLGPROC returns. Leave the window standing
        ;; until then, exactly as USER does: EndDialog only records the
        ;; result. A DLGPROC routinely keeps using its own controls after
        ;; calling EndDialog -- the DirectX SDK's bellhop reads the service
        ;; provider combo's item data back with SendDlgItemMessage(CB_
        ;; GETITEMDATA) in a `while (data != CB_ERR)` free loop right after
        ;; EndDialog(hDlg, 1). Destroying the controls here makes every one
        ;; of those calls answer 0 instead of CB_ERR, so the loop never ends
        ;; and the run dies with the host log buffer eating all of the JS
        ;; heap.
        (local.set $deferred (i32.const 1))))
    ;; Remove the visible frame here, even for DialogBoxParamA. Renderer-side
    ;; WAT dialog routing can call EndDialog synchronously while the guest is
    ;; between modal-pump turns; waiting for the pump leaves the dialog stuck
    ;; on screen. Use the normal recursive destruction path so the dialog and
    ;; its children receive WM_DESTROY/WM_NCDESTROY and dead focus/capture is
    ;; cleared. Storm's SDlgEndDialog relies on that lifecycle to advance from
    ;; Diablo's modeless class picker. The pump cleanup path below is guarded
    ;; for already-removed dialogs.
    (if (i32.and
          (i32.eqz (local.get $deferred))
          (i32.and
            (i32.ne (call $wnd_table_get (local.get $arg0)) (i32.const 0))
            (i32.ne (local.get $arg0) (global.get $dlg_ending_hwnd))))
      (then
        (global.set $dlg_ending_hwnd (local.get $arg0))
        ;; Match DestroyWindow's exposure before the owner/geometry is gone.
        (call $wnd_uncover_parent (local.get $arg0))
        (call $wnd_destroy_recursive (local.get $arg0))
        (global.set $dlg_ending_hwnd (i32.const 0))))
    ;; Don't set quit_flag — that kills the main message loop.
    ;; CACA0004 checks dlg_ended to exit the modal loop.
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

  ;; Add a client rectangle to $hwnd's update region, as InvalidateRect does.
  ;; Both ABIs record bErase for BeginPaint's synchronous callback, never
  ;; as a separately queued erase. FALSE leaves an existing request intact.
  ;; Win16 used to discard TRUE to avoid the old queued-erase shortcut;
  ;; that shortcut is gone and its BeginPaint now owns the far callback.
  (func $invalidate_rect_core (param $hwnd i32)
    (param $l i32) (param $t i32) (param $r i32) (param $b i32) (param $erase i32)
    (if (i32.eqz (call $invalidate_rect_try_core (local.get $hwnd)
          (local.get $l) (local.get $t) (local.get $r) (local.get $b) (local.get $erase)))
      (then (unreachable))))

  (func $invalidate_rect_try_core (param $hwnd i32)
    (param $l i32) (param $t i32) (param $r i32) (param $b i32) (param $erase i32) (result i32)
    (if (i32.eqz (call $update_apply_rect (local.get $hwnd) (local.get $l) (local.get $t)
          (local.get $r) (local.get $b) (i32.const 2)))
      (then (return (i32.const 0))))
    (if (local.get $erase)
      (then
        (call $nc_flags_set (local.get $hwnd) (i32.const 2))
        (call $invalidate_erase_children (local.get $hwnd)
          (local.get $l) (local.get $t) (local.get $r) (local.get $b))))
    (if (i32.eq (local.get $hwnd) (global.get $main_hwnd))
      (then (global.set $paint_pending (i32.const 1)))
      (else (call $paint_flag_set (local.get $hwnd))))
    (call $host_invalidate (local.get $hwnd))
    (i32.const 1))

  ;; 115: InvalidateRect(hwnd, lprc, bErase). lprc=NULL → full client rect.
  (func $handle_InvalidateRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $l i32) (local $t i32) (local $r i32) (local $b i32) (local $wa i32) (local $cs i32)
    (if (i32.eqz (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)))
    (if (local.get $arg1)
      (then
        (local.set $wa (call $g2w (local.get $arg1)))
        (local.set $l (load.field Rect left (local.get $wa)))
        (local.set $t (load.field.memarg Rect top (local.get $wa)))
        (local.set $r (load.field.memarg Rect right (local.get $wa)))
        (local.set $b (load.field.memarg Rect bottom (local.get $wa))))
      (else
        (local.set $cs (call $host_get_window_client_size (local.get $arg0)))
        (local.set $l (i32.const 0)) (local.set $t (i32.const 0))
        (local.set $r (i32.and (local.get $cs) (i32.const 0xFFFF)))
        (local.set $b (i32.shr_u (local.get $cs) (i32.const 16)))))
    (i32.store offset=0 (global.get $reg_base)
      (call $invalidate_rect_try_core (local.get $arg0)
        (local.get $l) (local.get $t) (local.get $r) (local.get $b) (local.get $arg2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)
  )

  ;; 116: FillRect(hdc, lprc, hbr)
  (func $handle_FillRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $desc i32)
    (local.set $desc (global.get $GDI_LINE_DESC))
    (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_fill_rect_desc
        (local.get $arg0) (local.get $desc)
        ;; RECT fields, including unaligned scalars, may cross sparse guest pages.
        (call $gl32 (i32.add (local.get $arg1) (offset-of Rect left)))
        (call $gl32 (i32.add (local.get $arg1) (offset-of Rect top)))
        (call $gl32 (i32.add (local.get $arg1) (offset-of Rect right)))
        (call $gl32 (i32.add (local.get $arg1) (offset-of Rect bottom)))
        (local.get $arg2))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 117: FrameRect(hdc, lprc, hbr) — draw 1px frame using brush
  (func $handle_FrameRect (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $wa i32) (local $desc i32)
    (local.set $wa (call $g2w (local.get $arg1)))
    (local.set $desc (global.get $GDI_LINE_DESC))
    (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_frame_rect_desc
        (local.get $arg0) (local.get $desc)
        (load.field Rect left (local.get $wa)) (load.field.memarg Rect top (local.get $wa))
        (load.field.memarg Rect right (local.get $wa)) (load.field.memarg Rect bottom (local.get $wa))
        (local.get $arg2))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))  ;; stdcall, 3 args
  )

  ;; 118: LoadBitmapA
  (func $handle_LoadBitmapA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_bitmap_load_resource
      (local.get $arg0) (local.get $arg1) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; Restore and activate an iconic window. OpenIcon is not just a spelling of
  ;; ShowWindow(SW_RESTORE): USER first gives the wndproc a synchronous
  ;; WM_QUERYOPEN veto. WAT-native top-levels have no application override, so
  ;; their zero result means "use the default TRUE"; an x86 wndproc's zero is
  ;; an intentional veto unless it is a dialog that declined the message.
  (func $wnd_query_open_allowed (param $hwnd i32) (result i32)
    (local $wp i32) (local $query i32)
    (local.set $wp (call $wnd_table_get (local.get $hwnd)))
    (local.set $query
      (call $wnd_send_message
        (local.get $hwnd) (i32.const 0x0013) ;; WM_QUERYOPEN
        (i32.const 0) (i32.const 0)))
    (if (i32.and
          (i32.eqz (local.get $query))
          (i32.or
            (i32.and (i32.lt_u (local.get $wp) (i32.const 0xFFFF0000))
              (i32.ne (local.get $wp) (global.get $WNDPROC_BUILTIN)))
            (i32.and
              (i32.eq (local.get $wp) (global.get $WNDPROC_DIALOG))
              (global.get $dialog_last_proc_handled))))
      (then (return (i32.const 0))))
    ;; TRUE is not proof that application code left its target alive.
    (i32.ge_s (call $wnd_table_find (local.get $hwnd)) (i32.const 0)))

  (func $open_icon_core (param $hwnd i32) (result i32)
    (if (i32.lt_s (call $wnd_table_find (local.get $hwnd)) (i32.const 0))
      (then
        (global.set $last_error (i32.const 1400)) ;; ERROR_INVALID_WINDOW_HANDLE
        (return (i32.const 0))))
    (if (i32.eqz (call $wnd_min_get (local.get $hwnd)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $wnd_query_open_allowed (local.get $hwnd)))
      (then (return (i32.const 0))))

    (call $window_system_show_commit (local.get $hwnd) (i32.const 0xF120))
    (call $paint_flag_set_inv (local.get $hwnd))
    (call $nc_flags_set (local.get $hwnd) (i32.const 4))
    (drop (call $activate_window_with_host (local.get $hwnd)))
    (i32.const 1))

  ;; 119: OpenIcon(hwnd) — restores a minimized window; return nonzero.
  (func $handle_OpenIcon (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $open_icon_core (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; Pack an HWND's current window origin. Child coordinates are parent-client
  ;; relative; top-level coordinates come from the renderer-owned window rect.
  (func $window_xy_packed (param $hwnd i32) (result i32)
    (if (i32.ne
          (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x40000000))
          (i32.const 0))
      (then (return (call $ctrl_get_xy_packed (local.get $hwnd)))))
    (call $host_get_window_rect (local.get $hwnd) (global.get $WINDOW_RECT_SCRATCH))
    (i32.or
      (i32.and (i32.load (global.get $WINDOW_RECT_SCRATCH)) (i32.const 0xFFFF))
      (i32.shl
        (i32.and (i32.load offset=4 (global.get $WINDOW_RECT_SCRATCH)) (i32.const 0xFFFF))
        (i32.const 16))))

  ;; 120: MoveWindow — hwnd(arg0), x(arg1), y(arg2), w(arg3), h(arg4), bRepaint=[esp+24]
  ;; MoveWindow is SetWindowPos without z-order/activation changes. A false
  ;; bRepaint maps to SWP_NOREDRAW and suppresses update-region creation.
  ;; A same-size MoveWindow is marked SWP_NOSIZE before WM_WINDOWPOSCHANGED, so
  ;; DefWindowProc does not send another WM_SIZE. Some applications enforce an
  ;; aspect ratio from WM_SIZE by calling MoveWindow with the dimensions they
  ;; already have; repeating the message would recurse forever.
  (func $handle_MoveWindow (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $flags i32)
    (local.set $flags (select (i32.const 0x14) (i32.const 0x1c)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))
    (i32.store offset=0 (global.get $reg_base)
      (call $move_window_core (local.get $arg0) (i32.const 0)
        (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
        (local.get $flags) (i32.const 0))))

  ;; External result ownership has the same contract as set_window_pos_core:
  ;; the far caller owns CHANGING/CHANGED and invokes finish after CHANGED.
  (func $move_window_core
    (param $arg0 i32) (param $insert_after i32)
    (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32)
    (param $flags i32) (param $result_pos i32) (result i32)
    (local $cx i32) (local $cy i32) (local $cs i32) (local $old_cs i32)
    (local $x i32) (local $y i32) (local $old_xy i32) (local $new_xy i32)
    (local $original_flags i32) (local $windowpos i32) (local $old_wh i32)
    (if (i32.or (i32.eqz (local.get $arg0))
          (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0)))
      (then (global.set $last_error (i32.const 1400)) (return (i32.const 0))))
    (local.set $x (local.get $arg1))
    (local.set $y (local.get $arg2))
    (local.set $cx (local.get $arg3))
    (local.set $cy (local.get $arg4))
    (local.set $original_flags (local.get $flags))
    (local.set $windowpos (local.get $result_pos))
    (if (i32.eqz (local.get $result_pos))
      (then (local.set $windowpos (call $windowpos_message_begin
        (local.get $arg0) (local.get $insert_after)
        (local.get $x) (local.get $y) (local.get $cx) (local.get $cy)
        (local.get $flags)))))
    (if (i32.and (i32.ne (local.get $windowpos) (i32.const 0)) (i32.eqz (local.get $result_pos)))
      (then
        (local.set $insert_after
          (call $gl32 (i32.add (local.get $windowpos) (i32.const 4))))
        (local.set $x
          (call $gl32 (i32.add (local.get $windowpos) (i32.const 8))))
        (local.set $y
          (call $gl32 (i32.add (local.get $windowpos) (i32.const 12))))
        (local.set $cx
          (call $gl32 (i32.add (local.get $windowpos) (i32.const 16))))
        (local.set $cy
          (call $gl32 (i32.add (local.get $windowpos) (i32.const 20))))
        (local.set $flags
          (i32.or
            (i32.and
              (call $gl32 (i32.add (local.get $windowpos) (i32.const 24)))
              (i32.const 0xFFFFFDEF))
            (i32.and (local.get $original_flags) (i32.const 0x00000210))))
        (if (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0))
          (then
            (call $windowpos_message_cancel (local.get $windowpos))
            (global.set $last_error (i32.const 1400))
            (return (i32.const 0))))))
    (local.set $old_cs (call $host_get_window_client_size (local.get $arg0)))
    (local.set $old_xy (call $window_xy_packed (local.get $arg0)))
    (local.set $old_wh (call $ctrl_get_wh_packed (local.get $arg0)))
    (call $host_move_window (local.get $arg0) (local.get $x) (local.get $y)
      (local.get $cx) (local.get $cy) (local.get $flags))
    (if (i32.and (i32.eqz (i32.and (local.get $flags) (i32.const 4)))
          (i32.eqz (i32.and (call $wnd_get_style (local.get $arg0)) (i32.const 0x40000000))))
      (then (call $host_set_window_zorder (local.get $arg0) (local.get $insert_after))))
    (call $ctrl_geom_sync (local.get $arg0) (local.get $x) (local.get $y)
      (local.get $cx) (local.get $cy) (local.get $flags))
    (call $windowpos_expose_vacated (local.get $arg0) (local.get $old_xy) (local.get $old_wh) (local.get $flags))
    (call $defwndproc_do_nccalcsize (local.get $arg0))
    (call $host_sync_window_client
      (local.get $arg0)
      (call $wnd_client_screen_x (local.get $arg0))
      (call $wnd_client_screen_y (local.get $arg0))
      (i32.sub (call $client_rect_get_r (local.get $arg0)) (call $client_rect_get_l (local.get $arg0)))
      (i32.sub (call $client_rect_get_b (local.get $arg0)) (call $client_rect_get_t (local.get $arg0))))
    ;; A window DC may outlive the geometry it was acquired under. Visual
    ;; Basic picture boxes retain a DC while the control grows from its 1x1
    ;; creation fallback to its authored size, so rebuild USER-visible clips
    ;; after a real client-size or position transition. SWP_NOREDRAW controls
    ;; repaint, not coherence of retained sibling/ancestor visible regions.
    (local.set $cs (call $host_get_window_client_size (local.get $arg0)))
    (local.set $new_xy (call $window_xy_packed (local.get $arg0)))
    (if (i32.eq (local.get $old_xy) (local.get $new_xy))
      (then (local.set $flags (i32.or (local.get $flags) (i32.const 2)))))
    (if (i32.eq (local.get $old_cs) (local.get $cs))
      (then (local.set $flags (i32.or (local.get $flags) (i32.const 1)))))
    (if (i32.or (i32.ne (local.get $cs) (local.get $old_cs))
                (i32.ne (local.get $new_xy) (local.get $old_xy)))
      (then (call $gdi_refresh_window_dc_system_clips)))
    (call $windowpos_message_update
      (local.get $windowpos) (local.get $arg0) (local.get $insert_after)
      (local.get $x) (local.get $y) (local.get $cx) (local.get $cy)
      (local.get $flags))
    (if (i32.eqz (local.get $result_pos))
      (then
        (call $windowpos_message_end (local.get $windowpos) (local.get $arg0))
        (call $move_window_finish (local.get $arg0) (local.get $flags))
        (if (i32.eqz (i32.and (local.get $flags) (i32.const 8)))
          (then (call $update_window_now (local.get $arg0))))))
    (i32.const 1))

  (func $move_window_finish (param $arg0 i32) (param $flags i32)
    (local $repaint i32) (local $cs i32)
    (if (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0)) (then (return)))
    (local.set $repaint (i32.eqz (i32.and (local.get $flags) (i32.const 8))))
    (local.set $cs (call $host_get_window_client_size (local.get $arg0)))
    (call $windowpos_queue_ncpaint (local.get $arg0) (local.get $flags))
    ;; UpdateWindow below dispatches the owner's paint/erase handling. Do not
    ;; overwrite an application-painted #32770 dialog with BTNFACE first.
    ;; If the main window is moved/resized before its first ShowWindow, refresh
    ;; the pending WM_SIZE that was seeded during CreateWindowExA. EmPipe does
    ;; exactly this; using the stale 0x0 create size moves its controls offscreen.
    (if (i32.eq (local.get $arg0) (global.get $main_hwnd))
    (then
	      (if (i32.eqz (i32.and (local.get $flags) (i32.const 1)))
	        (then
	          (global.set $pending_wm_size (local.get $cs))
	          (if (local.get $repaint)
	            (then (call $invalidate_hwnd (local.get $arg0)))))))
	    (else
	      (if (i32.eqz (i32.and (local.get $flags) (i32.const 1)))
	        (then
	          (if (local.get $repaint)
	            (then (call $invalidate_hwnd (local.get $arg0))))
              ;; A child that grew covers parent pixels it has never erased. It
              ;; owns no surface of its own, so whatever the parent left there
              ;; stays until something fills it -- Solitaire's score bar is
              ;; WHITE_BRUSH-classed and draws its text opaquely, so after the
              ;; main window widened, the widened part of the bar stayed the
              ;; grey the reallocated back-canvas came with. Queue the erase the
              ;; way USER's invalidate-on-resize does.
              (if (local.get $repaint)
                (then (call $nc_flags_set (local.get $arg0) (i32.const 2))))))))
    ;; The ABI caller performs UpdateWindow after this preparation: Win16
    ;; must enter a far callback instead of the Win32 synchronous sender.
  )

 123: CheckRadioButton(hDlg, firstId, lastId, checkId) — clear all in
  ;; [firstId,lastId] and set checkId. Pure WAT path now that ButtonState
  ;; bit 1 is the source of truth.
  (func $handle_CheckRadioButton (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $id i32) (local $ctrl i32)
    (local.set $id (local.get $arg1))
    (block $done (loop $scan
      (br_if $done (i32.gt_u (local.get $id) (local.get $arg2)))
      (local.set $ctrl (call $ctrl_find_by_id (local.get $arg0) (local.get $id)))
      (if (local.get $ctrl)
        (then
          ;; Drive the real BUTTON message path so ButtonState.flags,
          ;; CONTROL_TABLE fallback state, invalidation, and immediate repaint
          ;; stay in sync. Calc relies on CheckRadioButton after BN_CLICKED.
          (drop (call $wnd_send_message
            (local.get $ctrl)
            (i32.const 0x00F1) ;; BM_SETCHECK
            (select (i32.const 1) (i32.const 0)
              (i32.eq (local.get $id) (local.get $arg3)))
            (i32.const 0)))))
      (local.set $id (i32.add (local.get $id) (i32.const 1)))
      (br $scan)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 124: CheckDlgButton — WAT-only; the _checkStates Map in host-imports
  ;; is gone, ButtonState.flags bit 1 is the source of truth.
  (func $handle_CheckDlgButton (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ctrl_hwnd i32)
    (local.set $ctrl_hwnd (call $ctrl_find_by_id (local.get $arg0) (local.get $arg1)))
    (if (local.get $ctrl_hwnd)
      (then (call $ctrl_set_check_state (local.get $ctrl_hwnd) (local.get $arg2))
            (call $host_invalidate (local.get $ctrl_hwnd))))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)
  )

  ;; 125: CharNextA
  ;; CharNext{A,W}(lpsz) — advance one character, stopping on the terminator.
  ;; One character is one UTF-16 code unit wide; in ANSI it is one byte, or
  ;; two in a DBCS process code page ($char_next_a_cp).
  (func $char_next (param $p i32) (param $wide i32) (result i32)
    (if (i32.eqz (local.get $wide))
      (then (return (call $char_next_a_cp (local.get $p) (i32.const 0)))))
    (select
      (local.get $p)
      (i32.add (local.get $p) (select (i32.const 2) (i32.const 1) (local.get $wide)))
      (i32.eqz (call $gl_char (local.get $p) (local.get $wide)))))

  ;; CharPrev{A,W}(lpszStart, lpszCurrent) — step back one character, never
  ;; before the start of the string. ANSI goes through $char_prev_a_cp in
  ;; the process code page.
  (func $char_prev (param $start i32) (param $cur i32) (param $wide i32) (result i32)
    (if (i32.eqz (local.get $wide))
      (then (return (call $char_prev_a_cp (local.get $start) (local.get $cur) (i32.const 0)))))
    (select
      (local.get $start)
      (i32.sub (local.get $cur) (select (i32.const 2) (i32.const 1) (local.get $wide)))
      (i32.le_u (local.get $cur) (local.get $start))))

  ;; CharNextA / CharNextExA in code page $cp (0 = CP_ACP): a lead byte
  ;; ($is_dbcs_lead_byte_for_cp, the one lead-byte truth) followed by a
  ;; non-NUL byte is one two-byte character; the terminator stands still.
  ;; In an SBCS page this is exactly $char_next's one byte.
  (func $char_next_a_cp (param $p i32) (param $cp i32) (result i32)
    (local $ch i32)
    (local.set $ch (call $gl8 (local.get $p)))
    (if (i32.eqz (local.get $ch)) (then (return (local.get $p))))
    (if (i32.and (call $is_dbcs_lead_byte_for_cp (local.get $cp) (local.get $ch))
          (i32.ne (call $gl8 (i32.add (local.get $p) (i32.const 1))) (i32.const 0)))
      (then (return (i32.add (local.get $p) (i32.const 2)))))
    (i32.add (local.get $p) (i32.const 1)))

  ;; CharPrevA / CharPrevExA in code page $cp. A DBCS string cannot be
  ;; walked backwards (a trail byte can look like a lead), so in a DBCS
  ;; page walk forward from $start to the last character boundary before
  ;; $cur, as Windows does; an SBCS page steps one byte back.
  (func $char_prev_a_cp (param $start i32) (param $cur i32) (param $cp i32) (result i32)
    (local $next i32)
    (if (i32.eqz (call $is_dbcs_code_page (local.get $cp)))
      (then (return (select
        (local.get $start)
        (i32.sub (local.get $cur) (i32.const 1))
        (i32.le_u (local.get $cur) (local.get $start))))))
    (block $done (loop $walk
      (br_if $done (i32.ge_u (local.get $start) (local.get $cur)))
      (br_if $done (i32.eqz (call $gl8 (local.get $start))))
      (local.set $next (call $char_next_a_cp (local.get $start) (local.get $cp)))
      (br_if $done (i32.ge_u (local.get $next) (local.get $cur)))
      (local.set $start (local.get $next))
      (br $walk)))
    (local.get $start))

  (func $handle_CharNextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $char_next (local.get $arg0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; 126: CharPrevA
  (func $handle_CharPrevA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $char_prev (local.get $arg0) (local.get $arg1) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; CharNextExA(CodePage, lpCurrentChar, dwFlags): CharNextA in an explicit
  ;; page (0 = CP_ACP); dwFlags is reserved.
  (func $handle_CharNextExA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (call $char_next_a_cp (local.get $arg1) (i32.and (local.get $arg0) (i32.const 0xFFFF))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))) (return)
  )

  ;; CharPrevExA(CodePage, lpStart, lpCurrentChar, dwFlags).
  (func $handle_CharPrevExA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base)
      (call $char_prev_a_cp (local.get $arg1) (local.get $arg2) (i32.and (local.get $arg0) (i32.const 0xFFFF))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 127: IsDialogMessageA(hDlg, lpMsg)
  ;;
  ;; The keyboard half of a dialog lives here, not in the control: a plain
  ;; edit control ignores VK_RETURN, and USER is what turns that keystroke
  ;; into the default command. Diablo's name-entry dialog is exactly that
  ;; shape -- DIABLOEDIT's WM_KEYDOWN handles only VK_LEFT, the OK button is
  ;; WS_DISABLED and ownerdrawn so it is not a default pushbutton either, and
  ;; the dialog procedure advances the game from WM_COMMAND id IDOK. Storm
  ;; calls IsDialogMessageA on every pump iteration; while this answered 0
  ;; unconditionally, Enter simply fell through to the edit and vanished.
  ;;
  ;; Selection keys share their policy with DialogBox's native input loop.
  ;; Other messages remain with the caller's TranslateMessage/DispatchMessage.
  (func $handle_IsDialogMessageA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $handled i32)
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
    (local.set $handled (call $dialog_process_message (local.get $arg0) (local.get $arg1)))
    (i32.store (global.get $reg_base) (local.get $handled)))

  (func $dialog_process_message (param $arg0 i32) (param $arg1 i32) (result i32)
    (local $handled i32)
    (local $target i32) (local $msg i32) (local $vk i32)
    (local $walk i32) (local $depth i32) (local $inside i32)
    (local $code i32) (local $def i32) (local $id i32) (local $btn i32)
    (local $dialog_generation i64) (local $target_generation i64)
    (if (i32.or (i32.eqz (local.get $arg0)) (i32.eqz (local.get $arg1)))
      (then (return (local.get $handled))))
    (local.set $target (call $gl32 (local.get $arg1)))
    (local.set $msg (call $gl32 (i32.add (local.get $arg1) (i32.const 4))))
    (local.set $vk (call $gl32 (i32.add (local.get $arg1) (i32.const 8))))
    ;; WM_KEYDOWN only, and only the keys USER itself claims: the two command
    ;; keys, Tab, and the four arrows. Everything else still falls through.
    (if (i32.ne (local.get $msg) (i32.const 0x0100)) (then (return (local.get $handled))))
    (if (i32.eqz (i32.or
          (i32.or
            (i32.eq (local.get $vk) (i32.const 0x0D))
            (i32.eq (local.get $vk) (i32.const 0x1B)))
          (i32.or
            (i32.eq (local.get $vk) (i32.const 0x09))
            (i32.and (i32.ge_u (local.get $vk) (i32.const 0x25))
                     (i32.le_u (local.get $vk) (i32.const 0x28))))))
      (then (return (local.get $handled))))
    ;; The message must belong to this dialog or one of its descendants.
    (local.set $inside (i32.eq (local.get $target) (local.get $arg0)))
    (local.set $walk (local.get $target))
    (local.set $depth (i32.const 0))
    (block $done_walk (loop $up
      (br_if $done_walk (local.get $inside))
      (local.set $walk (call $wnd_get_parent (local.get $walk)))
      (br_if $done_walk (i32.eqz (local.get $walk)))
      (local.set $inside (i32.eq (local.get $walk) (local.get $arg0)))
      (local.set $depth (i32.add (local.get $depth) (i32.const 1)))
      (br_if $done_walk (i32.ge_u (local.get $depth) (i32.const 32)))
      (br $up)))
    (if (i32.eqz (local.get $inside)) (then (return (local.get $handled))))
    (local.set $dialog_generation (call $wnd_lookup_generation (local.get $arg0)))
    (local.set $target_generation (call $wnd_lookup_generation (local.get $target)))
    ;; A control that asks for every key keeps it (DLGC_WANTALLKEYS/MESSAGE).
    (local.set $code (call $wnd_send_message
      (local.get $target) (i32.const 0x0087)
      (local.get $vk) (local.get $arg1)))
    ;; WM_GETDLGCODE is application code and can retire either window.
    (if (i32.or
          (i64.ne (local.get $dialog_generation) (call $wnd_lookup_generation (local.get $arg0)))
          (i64.ne (local.get $target_generation) (call $wnd_lookup_generation (local.get $target))))
      (then (return (i32.const 1))))
    (if (i32.and (local.get $code) (i32.const 0x0004)) (then (return (local.get $handled))))
    ;; Tab and the arrows move the focus, and a control that asked for them
    ;; (DLGC_WANTTAB / DLGC_WANTARROWS -- an edit or a listbox) keeps them.
    (if (i32.eq (local.get $vk) (i32.const 0x09))
      (then
        (if (i32.and (local.get $code) (i32.const 0x0002)) (then (return (local.get $handled))))
        (local.set $btn (call $dialog_next_tabstop
          (local.get $arg0) (local.get $target)
          (select (i32.const -1) (i32.const 1)
            (i32.and (call $host_get_key_down_state (i32.const 0x10))
                     (i32.const 0x8000)))))
        (if (local.get $btn) (then (call $set_focus (local.get $btn))))
        (local.set $handled (i32.const 1))
        (return (local.get $handled))))
    (if (i32.and (i32.ge_u (local.get $vk) (i32.const 0x25))
                 (i32.le_u (local.get $vk) (i32.const 0x28)))
      (then
        (if (i32.and (local.get $code) (i32.const 0x0001)) (then (return (local.get $handled))))
        ;; VK_LEFT (0x25) and VK_UP (0x26) go back; VK_RIGHT/VK_DOWN forward.
        (local.set $btn (call $dialog_next_group_item
          (local.get $arg0) (local.get $target)
          (select (i32.const -1) (i32.const 1)
            (i32.le_u (local.get $vk) (i32.const 0x26)))))
        (if (i32.and
              (i32.ne (local.get $btn) (i32.const 0))
              (i32.ne (local.get $btn) (local.get $target)))
          (then (call $set_focus (local.get $btn))))
        (local.set $handled (i32.const 1))
        (return (local.get $handled))))
    (if (i32.eq (local.get $vk) (i32.const 0x1B))
      (then
        (call $dialog_key_command
          (local.get $arg0) (i32.const 2)
          (call $ctrl_find_by_id (local.get $arg0) (i32.const 2)))
        (local.set $handled (i32.const 1))
        (return (local.get $handled))))
    ;; VK_RETURN on a focused pushbutton fires that button, not the dialog's
    ;; default -- USER makes the focused button the default for as long as it
    ;; holds the focus. Diablo's menus are exactly this shape: five ownerdrawn
    ;; Buttons and no default id, so without this the arrow keys moved the
    ;; highlight and Enter still launched the first item.
    (if (i32.and
          (i32.ne (local.get $target) (local.get $arg0))
          (i32.eq (call $ctrl_table_get_class (local.get $target)) (i32.const 1)))
      (then
        (if (i32.eqz (i32.and (call $wnd_get_style (local.get $target))
                              (i32.const 0x08000000)))  ;; !WS_DISABLED
          (then
            (call $dialog_key_command
              (local.get $arg0)
              (call $ctrl_table_get_id (local.get $target)) (local.get $target))
            (local.set $handled (i32.const 1))
            (return (local.get $handled))))))
    ;; VK_RETURN: the dialog's own default id when it claims one, IDOK when
    ;; it does not. A default button that exists but is disabled swallows the
    ;; key rather than firing -- an absent one does not.
    (local.set $def (call $wnd_send_message
      (local.get $arg0) (i32.const 0x0400) (i32.const 0) (i32.const 0)))  ;; DM_GETDEFID
    (if (i64.ne (local.get $dialog_generation) (call $wnd_lookup_generation (local.get $arg0)))
      (then (return (i32.const 1))))
    (if (i32.eq (i32.shr_u (local.get $def) (i32.const 16)) (i32.const 0x554B))
      (then
        (local.set $id (i32.and (local.get $def) (i32.const 0xFFFF)))
        (local.set $btn (call $ctrl_find_by_id (local.get $arg0) (local.get $id)))
        (local.set $handled (i32.const 1))
        (if (i32.eqz (local.get $btn)) (then (return (local.get $handled))))
        (if (i32.and (call $wnd_get_style (local.get $btn)) (i32.const 0x08000000))
          (then (return (local.get $handled))))
        (call $dialog_key_command
          (local.get $arg0) (local.get $id) (local.get $btn))
        (return (local.get $handled))))
    (call $dialog_key_command
      (local.get $arg0) (i32.const 1)
      (call $ctrl_find_by_id (local.get $arg0) (i32.const 1)))
    (local.set $handled (i32.const 1))
    (local.get $handled)
  )

  ;; 128: IsIconic(hwnd) → BOOL — is the window minimized?
  ;; This answered 0 unconditionally while ShowWindow(SW_MINIMIZE) and
  ;; SC_MINIMIZE were both plainly reaching the renderer, so an app that
  ;; minimizes itself and then asks — the ordinary shape of a WM_SIZE or
  ;; WM_PAINT guard, and of "restore me before showing a dialog" — was told no.
  (func $handle_IsIconic (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Local lifetime wins over foreign authority; retired show bits stay hidden.
    (i32.store offset=0 (global.get $reg_base)
      (if (result i32) (call $wnd_lookup_live (local.get $arg0))
        (then (call $wnd_min_get (local.get $arg0)))
        (else
          (if (result i32) (i32.or (i32.eqz (local.get $arg0))
                (call $wnd_lookup_retired (local.get $arg0)))
            (then (i32.const 0))
            (else (call $host_get_window_info (local.get $arg0) (i32.const 7)))))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 129: ChildWindowFromPoint(hWndParent, POINT). POINT is passed by value.
  ;; The shared USER query core searches immediate children in Z order and,
  ;; unlike the input router, includes hidden, disabled, and transparent ones.
  (func $handle_ChildWindowFromPoint (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $wnd_child_from_point_immediate
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; ChildWindowFromPointEx(hWndParent, POINT, flags). POINT consumes two stack
  ;; dwords in the 32-bit ABI; flags is the fourth argument dword.
  (func $handle_ChildWindowFromPointEx (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $wnd_child_from_point_immediate
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 130: ScreenToClient
  (func $handle_ScreenToClient (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ox i32) (local $oy i32)
    (local.set $ox (i32.add (call $wnd_client_screen_x (local.get $arg0))
      (call $client_screen_foreign_nc (local.get $arg0) (i32.const 0))))
    (local.set $oy (i32.add (call $wnd_client_screen_y (local.get $arg0))
      (call $client_screen_foreign_nc (local.get $arg0) (i32.const 1))))
    ;; Caller POINT bytes may cross separately backed pages or use shared heap.
    (call $gs32 (local.get $arg1)
      (i32.sub (call $gl32 (local.get $arg1)) (local.get $ox)))
    (call $gs32 (i32.add (local.get $arg1) (i32.const 4))
      (i32.sub (call $gl32 (i32.add (local.get $arg1) (i32.const 4))) (local.get $oy)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; Both public spellings share pending return and stdcall completion.
  (func $dispatch_winhelp_finish (param $accepted i32) (param $command i32)
    (if (i32.eq (local.get $accepted) (i32.const -2))
      (then
        ;; A document read retains this API frame, without installing a
        ;; callback. Retry the same thunk after JS fills its exact VFS read.
        (call $io_block (i32.const 0))
        (return)))
    (if (i32.eq (local.get $accepted) (i32.const -1))
      (then
        ;; The callback CPU/stack is still installed. JS services its real
        ;; yield; its typed continuation completes this stdcall exactly once.
        (global.set $handler_set_eip (i32.const 1))
        (return)))
    (call $help_present_dispatch (local.get $accepted) (local.get $command))
    (i32.store (global.get $reg_base) (local.get $accepted))
    (i32.store offset=16 (global.get $reg_base)
      (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

;; 132: WinHelpA(hwnd, lpszHelp, uCommand, dwData) — unified WAT dispatcher
  (func $handle_WinHelpA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $accepted i32)
    (local $old_public i32)
    (local.set $old_public (global.get $help_macro_public_entry))
    (global.set $help_macro_public_entry (i32.const 1))
    (local.set $accepted (call $help_dispatch_api_a
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)))
    (global.set $help_macro_public_entry (local.get $old_public))
    (call $dispatch_winhelp_finish (local.get $accepted) (local.get $arg2))
  )

  ;; 133: IsChild
  (func $handle_IsChild (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $answer i32)
    ;; Retired rows retain hierarchy for internal callback/filter walks.
    ;; Public queries keep those endpoint guards, NULL and self exclusion.
    (if (i32.and
          (i32.and (i32.ne (local.get $arg0) (i32.const 0))
                   (i32.ne (local.get $arg1) (i32.const 0)))
          (i32.and (i32.ne (local.get $arg0) (local.get $arg1))
                   (i32.eqz (i32.or
                     (call $wnd_lookup_retired (local.get $arg0))
                     (call $wnd_lookup_retired (local.get $arg1))))))
      (then
        (local.set $answer (call $wnd_is_child (local.get $arg0) (local.get $arg1)))
        ;; Missing local endpoints may be live in another desktop process.
        ;; Keep the shared helper and all wholly local walks unchanged.
        (if (i32.and (i32.eqz (local.get $answer))
              (i32.eqz (i32.and (call $wnd_lookup_live (local.get $arg0))
                               (call $wnd_lookup_live (local.get $arg1)))))
          (then (local.set $answer
            (call $host_is_child (local.get $arg0) (local.get $arg1)))))))
    (i32.store (global.get $reg_base) (local.get $answer))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))) (return)
  )

  ;; 134: GetSysColorBrush(nIndex) — 1 arg stdcall
  (func $handle_GetSysColorBrush (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $gdi_system_brush (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 135: GetSysColor
  (func $handle_GetSysColor (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $win98_sys_color (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))) (return)
  )

  ;; SetSysColors(cElements, lpaElements, lpaRgbValues) — take the caller's
  ;; palette for the rest of the session. Both arrays are cElements long: the
  ;; first holds COLOR_ indices, the second the COLORREF for each. The write is
  ;; what matters, because the program that does this is about to paint its own
  ;; chrome and then read the values straight back out of GetSysColor.
  ;;
  ;; Commit the complete input pair before entering any window procedure.
  ;; Each setter releases its palette/brush lock before notification begins.
  (func $handle_SetSysColors (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $i i32)
    (if (i32.and (i32.ne (local.get $arg1) (i32.const 0))
                 (i32.ne (local.get $arg2) (i32.const 0)))
      (then
        (block $done
          (loop $each
            (br_if $done (i32.ge_s (local.get $i) (local.get $arg0)))
            (call $win98_set_sys_color
              (call $gl32 (i32.add (local.get $arg1) (i32.shl (local.get $i) (i32.const 2))))
              (call $gl32 (i32.add (local.get $arg2) (i32.shl (local.get $i) (i32.const 2)))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $each)))))
    (call $syscolor_notify)
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; Same-process WM_SYSCOLORCHANGE. The general SendNotify broadcast tests
  ;; parent==0, which misses owned popups. Snapshot top-level identities like
  ;; the WM_FONTCHANGE callback broadcast instead: hidden/disabled and owned
  ;; windows qualify, WS_CHILD and message-only windows do not. This allocation
  ;; and all loop state belong to this invocation, including during reentry.
  (func $syscolor_notify
    (local $snapshot i32) (local $i i32) (local $n i32)
    (local $p i32) (local $h i32) (local $size i32)
    (local.set $snapshot (call $heap_alloc
      (i32.mul (global.get $MAX_WINDOWS) (i32.const 16))))
    ;; Never silently succeed without notification on allocation failure.
    (if (i32.eqz (local.get $snapshot)) (then (unreachable)))
    (block $collected (loop $collect
      (br_if $collected (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $h (call $wnd_slot_hwnd (local.get $i)))
      (if (i32.and
            (i32.and (i32.ne (local.get $h) (i32.const 0))
              (i32.eqz (call $wnd_lookup_retired (local.get $h))))
            (i32.and
              (i32.eqz (i32.and (call $wnd_get_style (local.get $h)) (i32.const 0x40000000)))
              (i32.ne (call $wnd_get_parent (local.get $h)) (i32.const -3))))
        (then
          (local.set $p (call $g2w (i32.add (local.get $snapshot)
            (i32.mul (local.get $n) (i32.const 16)))))
          (i32.store (local.get $p) (local.get $h))
          (i64.store offset=8 (local.get $p) (call $wnd_lookup_generation (local.get $h)))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $collect)))
    (local.set $i (i32.const 0))
    (block $sent (loop $send
      (br_if $sent (i32.ge_u (local.get $i) (local.get $n)))
      (local.set $p (call $g2w (i32.add (local.get $snapshot)
        (i32.mul (local.get $i) (i32.const 16)))))
      (local.set $h (i32.load (local.get $p)))
      (if (i32.and
            (i32.and (i64.ne (i64.load offset=8 (local.get $p)) (i64.const 0))
              (i32.eqz (call $wnd_lookup_retired (local.get $h))))
            (i64.eq (i64.load offset=8 (local.get $p))
              (call $wnd_lookup_generation (local.get $h))))
        (then
          ;; Reuse existing damage/erase propagation and deferred NC painting.
          ;; No registry or palette lock is held across imports or callbacks.
          (if (call $wnd_is_effectively_visible (local.get $h))
            (then
              (local.set $size (call $host_get_window_client_size (local.get $h)))
              (call $invalidate_rect_core (local.get $h) (i32.const 0) (i32.const 0)
                (i32.and (local.get $size) (i32.const 0xFFFF))
                (i32.shr_u (local.get $size) (i32.const 16)) (i32.const 1))
              (call $nc_flags_set (local.get $h) (i32.const 4))
              (call $host_invalidate_frame (local.get $h))))
          (if (i32.ne (call $wnd_get_thread (local.get $h)) (global.get $current_thread_id))
            (then
              ;; Retain existing owner-thread queued delivery; do not enter a
              ;; different thread's procedure on this invocation's CPU/stack.
              (if (i32.eqz (call $shared_post_queue_enqueue
                    (local.get $h) (i32.const 0x15) (i32.const 0) (i32.const 0)))
                (then (unreachable))))
            (else
              ;; A mixed PE/NE process can retain a far procedure while the
              ;; current caller is 32-bit. Keep that recipient on its Pascal
              ;; pump route, never decode selector:offset as a near address.
              (if (call $win16_is_far_proc (call $wnd_table_get (local.get $h)))
                (then
                  (if (i32.eqz (call $post_queue_push
                        (local.get $h) (i32.const 0x15) (i32.const 0) (i32.const 0)))
                    (then (unreachable))))
                (else
                  (drop (call $wnd_send_message
                    (local.get $h) (i32.const 0x15) (i32.const 0) (i32.const 0)))
                  ;; Host-shadow delivery stays queued by the existing sender.
                  ;; An incomplete x86 callback is not a successful return.
                  (if (i32.and (i32.eqz (global.get $wnd_send_completed))
                        (i32.and (i32.eqz (global.get $code16)) (i32.eqz (global.get $host_shadow))))
                    (then (unreachable)))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $send)))
    (call $heap_free (local.get $snapshot)))

  ;; 136: DialogBoxParamA(hInstance, lpTemplate, hWndParent, lpDialogFunc, dwInitParam)
  ;; DialogBoxParamA(hInstance, lpTemplateName, hWndParent, lpDialogFunc, dwInitParam)
  ;; Creates modal dialog, sends WM_INITDIALOG, enters message loop, returns EndDialog result
  ;; Make a modal dialog visible: the WS_VISIBLE bit and the host window.
  (func $dlg_show_now (param $hwnd i32)
    (local $was_visible i32)
    (global.set $dlg_show_pending (i32.const 0))
    (if (i32.eqz (call $wnd_table_get (local.get $hwnd))) (then (return)))
    (local.set $was_visible (i32.ne (i32.const 0)
      (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x10000000))))
    (drop (call $wnd_set_style (local.get $hwnd)
      (i32.or (call $wnd_get_style (local.get $hwnd)) (i32.const 0x10000000))))
    (drop (call $host_show_window (local.get $hwnd) (i32.const 1)))
    ;; USER's ShowWindow(SW_SHOWNORMAL) here also activates the dialog. Since
    ;; aba07804c the caption painter reads accepted foreground, not z-order,
    ;; so a dialog shown without this stayed inactive (grey title bar).
    (call $show_window_activate_top_level (local.get $hwnd) (i32.const 1))
    ;; Appearing exposes the whole client area at its size NOW. The update
    ;; region still held the template's: SimCity 2000's newspaper grows to
    ;; 640x400 in WM_INITDIALOG and painted only the part that fitted before.
    (if (i32.eqz (local.get $was_visible))
      (then
        (call $nc_flags_set (local.get $hwnd) (i32.const 2))
        (call $paint_flag_set_inv (local.get $hwnd)))))

  (func $handle_DialogBoxParamA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hwnd i32) (local $init_param i32)
    (local $dlg_rec i32) (local $ctrl_count i32) (local $i i32) (local $ctrl_hwnd i32)
    (local $tmpl_visible i32)
    ;; arg0=hInstance, arg1=lpTemplateName (resource ID), arg2=hWndParent
    ;; arg3=lpDialogFunc, arg4=dwInitParam. Five stdcall args live at
    ;; [esp+4]..[esp+20]; [esp+24] is already the caller's own frame, so
    ;; reading it handed WM_INITDIALOG a garbage lParam (usually 0).
    ;; HyperTerminal's "Connect To" DlgProc stores that lParam in its
    ;; per-dialog block and then asserts it non-NULL — a 0 there took the
    ;; app straight to ExitProcess(1).
    (local.set $init_param (local.get $arg4))
    ;; Keep the previous modal pump in this call's consumed argument frame.
    ;; The initial DLGPROC frame is placed below it, and CACA0004 restores
    ;; these words when this DialogBox returns. Nested modal dialogs therefore
    ;; compose on the guest stack instead of overwriting one global pump.
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))
      (global.get $dlg_pump_hwnd))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))
      (global.get $dlg_proc))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12))
      (global.get $dlg_ret_addr))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))
      (global.get $dlg_callback_yield_pending))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))
      (global.get $dlg_init_focus_hwnd))
    ;; Allocate HWND
    (local.set $hwnd (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    ;; Set as dialog hwnd (and dedicated modal-pump hwnd so nested
    ;; CreateDialogParamA can't hijack the pump's hwnd-less fallback)
    (global.set $dlg_hwnd (local.get $hwnd))
    (global.set $dlg_pump_hwnd (local.get $hwnd))
    (i32.store (global.get $SHARED_DLG_PUMP_HWND) (local.get $hwnd))
    (global.set $dlg_ended (i32.const 0))
    (global.set $dlg_result (i32.const 0))
    (i32.store (global.get $SHARED_DLG_ENDED) (i32.const 0))
    (i32.store (global.get $SHARED_DLG_RESULT) (i32.const 0))
    (global.set $dlg_proc (local.get $arg3))
    ;; USER keeps the DLGPROC separate from the dialog window's DefDlgProc
    ;; WNDPROC. This is observable when a framework subclasses the dialog and
    ;; chains to the saved previous procedure.
    (call $wnd_table_set (local.get $hwnd) (global.get $WNDPROC_DIALOG))
    (drop (call $dialog_proc_set (local.get $hwnd) (local.get $arg3)))
    ;; Parse the RT_DIALOG template fully in WAT — allocates child hwnds,
    ;; fills CONTROL_TABLE + CONTROL_GEOM, sends WM_CREATE, stores header
    ;; state in WND_DLG_RECORDS[slot]. Handles int IDs and guest string
    ;; pointers (named entries) via $find_resource. Route resource lookup
    ;; through hInstance so templates in a satellite DLL resolve.
    (call $push_rsrc_ctx (local.get $arg0))
    (drop (call $dlg_load (local.get $hwnd) (local.get $arg1)))
    (call $pop_rsrc_ctx)
    ;; DialogBoxParam creates a top-level owned dialog, hidden: USER strips
    ;; WS_VISIBLE from a modal template and shows the window only once
    ;; WM_INITDIALOG has returned (see $dlg_show_pending in CACA0004). An init
    ;; that does real work would otherwise sit on screen half-built -- SimCity
    ;; 2000's Select Power Plant box showed as an empty grey frame at (0,0)
    ;; for ~1,900 batches while it built its eight plant pictures.
    (call $wnd_set_parent (local.get $hwnd) (i32.const 0))
    (call $wnd_set_owner (local.get $hwnd) (local.get $arg2))
    ;; Seal this invocation before any guest callback. Class/owner/DWL_DLGPROC
    ;; alone also exist on ordinary and modeless windows and confer no trust.
    (call $native_dialogbox_begin (local.get $hwnd) (local.get $arg3)
      (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    (local.set $tmpl_visible
      (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0x10000000)))
    (drop (call $wnd_set_style (local.get $hwnd)
      (i32.and (call $wnd_get_style (local.get $hwnd)) (i32.const 0xEFFFFFFF)))) (call $wnd_note_active_popup (local.get $hwnd))
    ;; Tell the renderer the dialog has been loaded; JS reads geom /
    ;; style / controls from the dlg_* / ctrl_* exports.
    (call $host_dialog_loaded (local.get $hwnd) (local.get $arg2))
    ;; The renderer takes the mirror's visibility from the template, which for
    ;; a modal dialog is the one bit USER does not honour yet.
    (if (local.get $tmpl_visible)
      (then (drop (call $host_show_window (local.get $hwnd) (i32.const 0)))))
    ;; USER's dialog manager places the frame relative to the owner's client
    ;; area (DS_ABSALIGN opts out) and centres a DS_CENTER template. The host
    ;; has mirrored the window by now, so this measures both rects and moves.
    (call $dlg_place_owner_relative (local.get $hwnd))
    ;; Populate WAT CLIENT_RECT from the same frame metrics the renderer
    ;; uses so ScreenToClient/MapWindowPoints subtract the real client origin.
    (call $defwndproc_do_nccalcsize (local.get $hwnd))
    ;; Fill dialog client area with COLOR_BTNFACE — template DlgProcs
    ;; typically don't handle WM_PAINT, expecting DefDlgProc to erase,
    ;; but our modal pump doesn't fall through to DefWindowProc on a
    ;; FALSE return from WM_PAINT. Without this, the back-canvas stays
    ;; transparent/teal between control bodies.
    (call $dlg_fill_bkgnd (local.get $hwnd))
    ;; Seed WM_NCPAINT so the modal pump delivers chrome paint to the
    ;; dialog's wndproc → DefDlgProc/DefWindowProc → back-canvas chrome.
    ;; Without this, modal dialogs stay chrome-less in the PNG.
    (call $nc_flags_set (local.get $hwnd) (i32.const 1))
    ;; Enqueue WM_PAINT for each child control. Mirrors CreateDialogParamA;
    ;; otherwise buttons/edits/statics never get their first WM_PAINT while
    ;; the modal pump runs. Walk via $wnd_next_child_slot rather than
    ;; assuming contiguous hwnd allocation — combobox WM_CREATE may
    ;; allocate auxiliary windows (inner listbox, WS_POPUP shell) that
    ;; punch holes in the dlg_hwnd+1..dlg_hwnd+ctrl_count range.
    (local.set $i (i32.const 0))
    (block $done (loop $push_loop
      (local.set $i (call $wnd_next_child_slot (local.get $hwnd) (local.get $i)))
      (br_if $done (i32.eq (local.get $i) (i32.const -1)))
      (local.set $ctrl_hwnd (call $wnd_slot_hwnd (local.get $i)))
      (if (i32.and (call $wnd_get_style (local.get $ctrl_hwnd)) (i32.const 0x10000000))
        (then (call $paint_flag_set_inv (local.get $ctrl_hwnd))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $push_loop)))
    ;; The dialog's own client area needs a WM_PAINT too. A template DlgProc
    ;; that ignores it costs nothing — $dlg_fill_bkgnd already painted the
    ;; COLOR_BTNFACE and the pump's take clears the flag, so there is no
    ;; repaint loop — but an app that draws its client itself never sees a
    ;; single paint otherwise. Welcome to Windows 98 is exactly that shape:
    ;; every visible element (banner bitmap, the seven menu rows, the body
    ;; text) is drawn by its DLGPROC over invisible SS_SUNKEN statics that
    ;; exist only as geometry anchors, so the dialog rendered as an empty
    ;; grey box with nothing but the Close button.
    (call $paint_flag_set_inv (local.get $hwnd))
    ;; Do not synchronously paint children during DialogBoxParamA creation.
    ;; The modal pump below drains seeded WAT-native paints after the dialog
    ;; is visible and its USER-style visible region is stable.
    ;; Shown after WM_INITDIALOG. A dialog opened from another's init takes
    ;; the slot; show the outer one now rather than leave it hidden for good.
    (if (global.get $dlg_show_pending)
      (then (call $dlg_show_now (global.get $dlg_show_pending))))
    (global.set $dlg_show_pending (local.get $hwnd))
    ;; Save return address — we'll restore it when EndDialog is called
    (global.set $dlg_ret_addr (call $gl32 (i32.load offset=16 (global.get $reg_base))))
    ;; Apply the five-argument stdcall cleanup explicitly. The callback frame
    ;; below reaches back across these 24 bytes so the consumed API frame stays
    ;; beneath it as nested-pump storage.
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
    ;; Determine the control USER passes in WM_INITDIALOG.wParam before the
    ;; callback runs. A TRUE callback return applies this default afterward;
    ;; FALSE means the application assigned focus itself.
    (local.set $ctrl_hwnd (call $dialog_first_init_tabstop (local.get $hwnd)))
    ;; Set up call to dialog proc: DlgProc(hwnd, WM_INITDIALOG, ctrl, init).
    ;; Return to dialog loop thunk which pumps messages until EndDialog. Keep
    ;; this API frame in place until then: its consumed args hold the previous
    ;; pump state, and CACA0004 pops all 24 bytes after restoring them.
    (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 48)))  ;; API frame + sentinel + 4 args + ret
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)) (i32.const 0xDCBAABCD))
    (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $dlg_loop_thunk))  ;; ret → dialog message loop
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)) (local.get $hwnd))          ;; hDlg
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)) (i32.const 0x0110))         ;; WM_INITDIALOG
    (global.set $dlg_init_focus_hwnd (local.get $ctrl_hwnd))
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)) (global.get $dlg_init_focus_hwnd)) ;; wParam (focus hwnd)
    (call $gs32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)) (local.get $init_param))   ;; lParam
    ;; Fire WH_CBT/HCBT_CREATEWND before WM_INITDIALOG, exactly as the modeless
    ;; $handle_CreateDialogParamA path does. MFC's modal creation installs a CBT
    ;; hook and attaches the freshly created HWND to the CDialog object from it,
    ;; so a modal dialog that never sees the hook leaves CWnd::FromHandlePermanent
    ;; returning NULL. AfxDlgProc does not check: it calls pWnd->WindowProc
    ;; through the object's vtable, which is a call through address 0. SimCity
    ;; 2000's demo died on its first DialogBoxParamA that way.
    ;;
    ;; The WM_INITDIALOG frame built above stays where it is; the hook frame goes
    ;; on top of it, and CACA0028's "CBTM" branch pops the three private words
    ;; and jumps to the DLGPROC with that frame already in place.
    (if (global.get $cbt_hook_proc)
      (then
        (local.set $dlg_rec (call $dlg_record_for_hwnd (local.get $hwnd)))
        ;; CREATESTRUCT at wnd_scratch+0x00, CBT_CREATEWND at wnd_scratch+0x40.
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x00)) (local.get $init_param)) ;; lpCreateParams
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x04)) (local.get $arg0))      ;; hInstance
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x08)) (i32.const 0))          ;; hMenu
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x0c)) (local.get $arg2))      ;; hwndParent
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x10))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 18))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x14))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 16))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x18))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 14))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x1c))
          (select (i32.load16_s (i32.add (local.get $dlg_rec) (i32.const 12))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x20)) (call $wnd_get_style (local.get $hwnd)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x24))
          (select (i32.load (i32.add (local.get $dlg_rec) (i32.const 20))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x28)) (i32.const 0))          ;; lpszClass
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x2c))
          (select (i32.load (i32.add (local.get $dlg_rec) (i32.const 8))) (i32.const 0) (local.get $dlg_rec)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x40)) (i32.add (call $wnd_scratch) (i32.const 0x00)))
        (call $gs32 (i32.add (call $wnd_scratch) (i32.const 0x44)) (i32.const 0))
        ;; Private words under the hook's own stdcall frame: the DLGPROC to
        ;; resume into, the outer hook-dispatch node, and the marker that tells
        ;; CACA0028 this was the modal path. Keeping the DLGPROC on the stack
        ;; instead of in a global is what makes a dialog created from inside
        ;; another dialog's hook safe.
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $arg3))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $hook_active_node))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 0x4D544243)) ;; "CBTM"
        ;; CBTProc(nCode=HCBT_CREATEWND, wParam=hwnd, lParam=&CBT_CREATEWND)
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.add (call $wnd_scratch) (i32.const 0x40)))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (local.get $hwnd))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (i32.const 3))
        (i32.store offset=16 (global.get $reg_base) (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))
        (call $gs32 (i32.load offset=16 (global.get $reg_base)) (global.get $dialog_cbt_ret_thunk))
        (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
        (global.set $eip (call $hook_dispatch_enter (i32.const 5)))
        (global.set $dlg_callback_yield_pending (i32.const 1))
        (global.set $yield_flag (i32.const 1))
        (global.set $steps (i32.const 0))
        (return)))
    ;; Set EIP to dialog proc and signal redirection (don't let caller override EIP)
    (global.set $eip (local.get $arg3))
    ;; Let the host observe/show the modal shell before WM_INITDIALOG starts,
    ;; then yield once more when that guest callback returns to CACA0004.
    (global.set $dlg_callback_yield_pending (i32.const 1))
    (global.set $yield_flag (i32.const 1))
    (global.set $steps (i32.const 0))
  )

  ;; DialogBoxParamW — same as A. Template names, if strings, are UTF-16,
  ;; but $find_resource only matches integer IDs and ASCII strings, so
  ;; UTF-16 string templates fall to the int branch either way (like
  ;; CreateDialogParamW). Winmine's Custom dialog uses int IDs (0x5A).
  (func $handle_DialogBoxParamW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hwnd i32)
    (local.set $hwnd (global.get $next_hwnd))
    (call $handle_DialogBoxParamA (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
    (call $wnd_unicode_set (local.get $hwnd) (i32.const 1))
  )

  ;; DialogBoxIndirectParamA uses the same modal creation/pump as
  ;; DialogBoxParamA, but arg1 already points at a DLGTEMPLATE rather than an
  ;; RT_DIALOG resource name. $dlg_load consumes and clears this one-shot.
  (func $handle_DialogBoxIndirectParamA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (global.set $dlg_indirect_template_ptr (local.get $arg1))
    (call $handle_DialogBoxParamA
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr))
  )

;; 142: DrawTextA(hdc, lpString, nCount, lpRect, uFormat)
  (func $handle_DrawTextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $draw_text_ex
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (i32.const 0) (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))  ;; stdcall, 5 args
  )

  ;; DrawTextEx applies DRAWTEXTPARAMS around the common DrawText backend.
  ;; Margins are logical rectangle units; the tab length is an average-cell
  ;; count consumed directly by the WAT bitmap layout without overlapping the
  ;; legacy DrawText DT_TABSTOP bits.
  (func $draw_text_ex (param $hdc i32) (param $text_guest i32) (param $count i32)
        (param $rect_guest i32) (param $format i32) (param $params_guest i32)
        (param $wide i32) (result i32)
    (local $text i32) (local $rect i32) (local $params i32) (local $valid i32)
    (local $left i32) (local $top i32) (local $right i32) (local $bottom i32)
    (local $left_margin i32) (local $right_margin i32) (local $tab_chars i32)
    (local $result i32) (local $drawn i32) (local $calculated_right i32)
    (local $text_bytes i32) (local $text_copy i32) (local $i i32)
    ;; Resolve -1 through guest loads before handing a contiguous buffer to
    ;; the physical backend. Counts remain ANSI bytes or UTF-16 code units.
    (if (local.get $text_guest)
      (then (local.set $text (call $g2w (local.get $text_guest)))))
    (if (i32.and (i32.ne (local.get $text_guest) (i32.const 0))
          (i32.eq (local.get $count) (i32.const -1)))
      (then
        (local.set $count (i32.const 0))
        (block $length_done (loop $length
          (br_if $length_done (i32.ge_u (local.get $count) (i32.const 65536)))
          (br_if $length_done (i32.eqz
            (if (result i32) (local.get $wide)
              (then (call $gl16 (i32.add (local.get $text_guest)
                (i32.shl (local.get $count) (i32.const 1)))))
              (else (call $gl8 (i32.add (local.get $text_guest) (local.get $count)))))))
          (local.set $count (i32.add (local.get $count) (i32.const 1)))
          (br $length)))))
    (if (i32.and (i32.ne (local.get $text_guest) (i32.const 0))
          (i32.le_u (local.get $count) (i32.const 65536)))
      (then
        (local.set $text_bytes (local.get $count))
        ;; DT_MODIFYSTRING permits four extra characters, including NUL.
        (if (i32.and (local.get $format) (i32.const 0x10000))
          (then (local.set $text_bytes (i32.add (local.get $text_bytes) (i32.const 4)))))
        (local.set $text_bytes (i32.shl (local.get $text_bytes) (local.get $wide)))
        (if (local.get $text_bytes) (then
          (local.set $text (call $g2w_affine_span (local.get $text_guest) (local.get $text_bytes)))
          (if (i32.eq (local.get $text) (global.get $NULL_SENTINEL)) (then
            ;; Leave room for RECT/params leases. Long or nested calls use a
            ;; private heap copy rather than overflowing the fixed span arena.
            (if (i32.le_u (i32.add (local.get $text_bytes) (i32.const 36))
                  (i32.sub (global.get $GUEST_SPAN_SCRATCH_SIZE) (global.get $guest_span_cursor)))
              (then (local.set $text (call $guest_span_in (local.get $text_guest) (local.get $text_bytes))))
              (else
                (local.set $text_copy (call $heap_alloc (local.get $text_bytes)))
                (if (i32.eqz (local.get $text_copy)) (then (return (i32.const 0))))
                (local.set $text (call $g2w (local.get $text_copy)))
                (loop $copy_text
                  (i32.store8 (i32.add (local.get $text) (local.get $i))
                    (call $gl8 (i32.add (local.get $text_guest) (local.get $i))))
                  (local.set $i (i32.add (local.get $i) (i32.const 1)))
                  (br_if $copy_text (i32.lt_u (local.get $i) (local.get $text_bytes))))))))))))
    (local.set $rect (call $guest_span_in (local.get $rect_guest) (size-of Rect)))
    (if (local.get $params_guest)
      (then
        (local.set $valid (i32.ge_u (call $gl32 (local.get $params_guest)) (i32.const 20)))
        (if (local.get $valid) (then
          (local.set $params (call $guest_span_in (local.get $params_guest) (i32.const 20)))))))
    (if (i32.and (local.get $valid) (i32.ne (local.get $rect_guest) (i32.const 0)))
      (then
        (local.set $left (load.field Rect left (local.get $rect)))
        (local.set $top (load.field.memarg Rect top (local.get $rect)))
        (local.set $right (load.field.memarg Rect right (local.get $rect)))
        (local.set $bottom (load.field.memarg Rect bottom (local.get $rect)))
        (local.set $left_margin (i32.load offset=8 (local.get $params)))
        (local.set $right_margin (i32.load offset=12 (local.get $params)))
        (store.field Rect left (local.get $rect) (i32.add (local.get $left) (local.get $left_margin)))
        (store.field.memarg Rect right (local.get $rect)
          (i32.sub (local.get $right) (local.get $right_margin)))))
    (if (i32.and (local.get $valid)
          (i32.ne (i32.and (local.get $format) (i32.const 0x40)) (i32.const 0)))
      (then
        (local.set $tab_chars (i32.load offset=4 (local.get $params)))
        (if (i32.lt_s (local.get $tab_chars) (i32.const 0))
          (then (local.set $tab_chars (i32.const 0))))
        (if (i32.gt_s (local.get $tab_chars) (i32.const 255))
          (then (local.set $tab_chars (i32.const 255))))))
    (global.set $gdi_bitmap_draw_text_tab_chars (local.get $tab_chars))
    (local.set $result (call $gdi_native_draw_text
      (local.get $hdc) (local.get $text) (local.get $count) (local.get $rect)
      (local.get $format) (local.get $wide)))
    (global.set $gdi_bitmap_draw_text_tab_chars (i32.const 0))
    (if (local.get $valid)
      (then
        (local.set $drawn (local.get $count))
        (if (i32.eq (local.get $drawn) (i32.const -1))
          (then (local.set $drawn
            (if (result i32) (local.get $wide)
              (then (call $strlen_w (local.get $text)))
              (else (call $strlen_a (local.get $text)))))))
        (if (i32.lt_s (local.get $drawn) (i32.const 0))
          (then (local.set $drawn (i32.const 0))))
        (i32.store offset=16 (local.get $params) (local.get $drawn))))
    (if (i32.and (local.get $valid) (i32.ne (local.get $rect_guest) (i32.const 0)))
      (then
        (if (i32.ne (i32.and (local.get $format) (i32.const 0x400)) (i32.const 0))
          (then
            (local.set $calculated_right (load.field.memarg Rect right (local.get $rect)))
            (store.field Rect left (local.get $rect) (local.get $left))
            (store.field.memarg Rect top (local.get $rect) (local.get $top))
            (store.field.memarg Rect right (local.get $rect)
              (i32.add (local.get $calculated_right) (local.get $right_margin))))
          (else
            (store.field Rect left (local.get $rect) (local.get $left))
            (store.field.memarg Rect top (local.get $rect) (local.get $top))
            (store.field.memarg Rect right (local.get $rect) (local.get $right))
            (store.field.memarg Rect bottom (local.get $rect) (local.get $bottom))))))
    (if (local.get $valid)
      (then (call $guest_span_writeback (local.get $params_guest) (local.get $params) (i32.const 20))))
    (if (i32.and (local.get $format) (i32.const 0x400))
      (then (call $guest_span_writeback (local.get $rect_guest) (local.get $rect) (size-of Rect)))
      (else (call $guest_span_release (local.get $rect) (size-of Rect))))
    (if (local.get $text_copy)
      (then
        (if (i32.and (local.get $format) (i32.const 0x10000)) (then
          (local.set $i (i32.const 0))
          (loop $write_text
            (call $gs8 (i32.add (local.get $text_guest) (local.get $i))
              (i32.load8_u (i32.add (local.get $text) (local.get $i))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br_if $write_text (i32.lt_u (local.get $i) (local.get $text_bytes))))))
        (call $heap_free (local.get $text_copy)))
      (else
        (if (i32.and (local.get $format) (i32.const 0x10000))
          (then (call $guest_span_writeback (local.get $text_guest) (local.get $text) (local.get $text_bytes)))
          (else (call $guest_span_release (local.get $text) (local.get $text_bytes))))))
    (local.get $result))

  ;; DrawTextExA(hdc, lpString, nCount, lpRect, uFormat, lpDTParams)
  (func $handle_DrawTextExA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $draw_text_ex
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))  ;; stdcall, 6 args
  )

  ;; DrawEdge(hdc, qrc, edge, grfFlags) — 4 args stdcall
  (func $handle_DrawEdge (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $rc i32) (local $desc i32)
    ;; The helper reads and optionally adjusts one packed RECT. Adjacent guest
    ;; pages can have separate backing, including a split inside an i32 field.
    (local.set $rc (call $guest_span_in (local.get $arg1) (size-of Rect)))
    (local.set $desc (global.get $GDI_LINE_DESC))
    (if (call $gdi_surface_descriptor (local.get $arg0) (local.get $desc))
      (then (i32.store offset=0 (global.get $reg_base) (call $gdi_draw_edge_desc
        (local.get $arg0) (local.get $desc)
        (load.field Rect left (local.get $rc)) (load.field.memarg Rect top (local.get $rc))
        (load.field.memarg Rect right (local.get $rc)) (load.field.memarg Rect bottom (local.get $rc))
        (local.get $arg2) (local.get $arg3) (local.get $rc))))
      (else (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (if (i32.and (local.get $arg3) (i32.const 0x2000))
      (then (call $guest_span_writeback (local.get $arg1) (local.get $rc) (size-of Rect)))
      (else (call $guest_span_release (local.get $rc) (size-of Rect))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 144: GetClipboardData(uFormat) → HANDLE
  ;; CF_TEXT/CF_OEMTEXT plus registered non-OLE Rich Text Format clipboard
  ;; data. Handles are direct heap pointers, matching the emulator's GlobalLock
  ;; identity behavior.
  (func $handle_GetClipboardData (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (drop (local.get $arg1))
    (drop (local.get $arg2))
    (drop (local.get $arg3))
    (drop (local.get $arg4))
    (drop (local.get $name_ptr))
    (if (i32.eqz (global.get $clipboard_open))
      (then
        (global.set $last_error (i32.const 1418)) ;; ERROR_CLIPBOARD_NOT_OPEN
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (i32.store offset=0 (global.get $reg_base) (call $clipboard_get_data_handle (local.get $arg0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )


  ;; 187: KillTimer(hwnd, nIDEvent) — clear the timer
  (func $handle_KillTimer (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $timer_kill (local.get $arg0) (local.get $arg1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; 188: SetTimer
  (func $timer_next_auto_id (result i32)
    (local $id i32)
    (loop $next
      (local.set $id (i32.add (i32.const 0x1001)
        (i32.atomic.rmw.add offset=4 (global.get $TIMER_SHARED) (i32.const 1))))
      ;; Zero denotes an empty NULL-hwnd slot, even when the counter wraps.
      (br_if $next (i32.eqz (local.get $id))))
    (local.get $id))

  (func $handle_SetTimer (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $tid i32) (local $creator i32)
    (block $done
      ;; A window timer requires a live local HWND belonging to this caller.
      ;; Check before the helper samples time or changes any timer/ID state.
      ;; Zero creator metadata is unavailable, not proof of another thread;
      ;; retain the helper's existing caller fallback for that legacy case.
      (if (local.get $arg0)
        (then
          (br_if $done (i32.lt_s (call $wnd_table_find (local.get $arg0)) (i32.const 0)))
          (local.set $creator (call $wnd_get_thread (local.get $arg0)))
          (br_if $done (i32.and (i32.ne (local.get $creator) (i32.const 0))
            (i32.ne (local.get $creator) (global.get $current_thread_id))))))
      ;; Only thread timers need an auto-generated ID. A window timer retains
      ;; the caller's ID verbatim, including zero, because WM_TIMER and
      ;; KillTimer identify it with that same value.
      ;; Resolve automatic IDs under the same lock as table insertion.
      (local.set $tid (call $timer_set_id (local.get $arg0) (local.get $arg1)
        (local.get $arg2) (local.get $arg3))))
    ;; The helper distinguishes allocation failure from window ID-zero
    ;; success while holding the table lock. Propagate that result verbatim.
    (i32.store offset=0 (global.get $reg_base) (local.get $tid))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))) (return)
  )

  ;; 189: FindWindowA(lpClassName, lpWindowName). USER searches only top-level
  ;; windows and compares both optional filters case-insensitively.
  (func $handle_FindWindowA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $find_window_core
      (i32.const 0) (i32.const 0) (local.get $arg0) (local.get $arg1)
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))  ;; stdcall, 2 args
  )

  ;; 915: SearchPathA(lpPath, lpFileName, lpExtension, nBufLen, lpBuffer, lpFilePart) — 6 args stdcall
  ;; SearchPath{A,W}(lpPath, lpFileName, lpExtension, nBufLen, lpBuffer, lpFilePart).
  ;; The host walks the VFS the same way for both spellings; $wide only decides
  ;; how it reads the three input strings and writes the result back.
  (func $search_path_input_bytes (param $ga i32) (param $wide i32) (result i32)
    (local $chars i32) (local $ch i32) (local $unit i32)
    (if (i32.eqz (local.get $ga)) (then (return (i32.const 0))))
    ;; Match readStr's MAX_PATH bound, including NUL when it is present.
    (local.set $unit (select (i32.const 2) (i32.const 1) (local.get $wide)))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $chars) (i32.const 260)))
      (local.set $ch (call $gl_char
        (i32.add (local.get $ga) (i32.mul (local.get $chars) (local.get $unit))) (local.get $wide)))
      (local.set $chars (i32.add (local.get $chars) (i32.const 1)))
      (br_if $done (i32.eqz (local.get $ch)))
      (br $scan)))
    (i32.mul (local.get $chars) (local.get $unit)))

  (func $search_path (param $path_g i32) (param $file_g i32) (param $ext_g i32)
                     (param $buflen i32) (param $buf_g i32) (param $part_g i32)
                     (param $wide i32) (result i32)
    (local $path_n i32) (local $file_n i32) (local $ext_n i32)
    (local $path_w i32) (local $file_w i32) (local $ext_w i32) (local $result i32)
    (local.set $path_n (call $search_path_input_bytes (local.get $path_g) (local.get $wide)))
    (local.set $file_n (call $search_path_input_bytes (local.get $file_g) (local.get $wide)))
    (local.set $ext_n (call $search_path_input_bytes (local.get $ext_g) (local.get $wide)))
    ;; Gather each whole input before the host can write an overlapping output.
    (local.set $path_w (call $guest_span_in (local.get $path_g) (local.get $path_n)))
    (local.set $file_w (call $guest_span_in (local.get $file_g) (local.get $file_n)))
    (local.set $ext_w (call $guest_span_in (local.get $ext_g) (local.get $ext_n)))
    (local.set $result (call $host_fs_search_path
      (local.get $path_w) (local.get $file_w) (local.get $ext_w)
      (local.get $buflen)
      (local.get $buf_g)       ;; guest addr, host g2w's
      (local.get $part_g)      ;; filePartPtrGA
      (local.get $wide)))
    (call $guest_span_release (local.get $ext_w) (local.get $ext_n))
    (call $guest_span_release (local.get $file_w) (local.get $file_n))
    (call $guest_span_release (local.get $path_w) (local.get $path_n))
    (local.get $result))

  (func $handle_SearchPathA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; 6th arg (lpFilePart) lives at esp+24 (skip ret addr + 5 visible args)
    (i32.store offset=0 (global.get $reg_base) (call $search_path
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3) (local.get $arg4)
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))  ;; stdcall, 6 args
  )

  ;; DllUnregisterServer is implemented by each self-registering server: only
  ;; that module knows which registry entries it owns. A generic success would
  ;; claim those persistent side effects happened when none did. Delegate the
  ;; shared absence to the canonical self-registration failure path.
  (func $handle_DllUnregisterServer (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $handle_DllRegisterServer
      (local.get $arg0) (local.get $arg1) (local.get $arg2)
      (local.get $arg3) (local.get $arg4) (local.get $name_ptr)))

  ;; DllRegisterServer: no generic registration implementation. A native DLL's
  ;; own export must perform its registration; never fabricate that success.
  (func $handle_DllRegisterServer (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $crash_unimplemented (local.get $name_ptr))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4))))

  ;; One candidate against FindWindowEx's two filters. Either guest pointer
  ;; may be 0, which means "any". A class is matched through the class table
  ;; rather than by string, so the MAKEINTATOM form of a class key selects the
  ;; same record its name does; a title is compared case-insensitively against
  ;; the window's stored text, the way USER's own comparison does.
  (func $find_window_matches (param $hwnd i32) (param $class_g i32)
                             (param $title_g i32) (param $wide i32) (result i32)
    (local $slot i32) (local $title_wa i32)
    (if (local.get $class_g)
      (then
        (local.set $slot (call $class_find_slot
          (if (result i32) (local.get $wide)
            (then (call $class_wide_name_key (local.get $class_g)))
            (else (call $class_name_key (local.get $class_g))))))
        (if (i32.lt_s (local.get $slot) (i32.const 0)) (then (return (i32.const 0))))
        (if (i32.ne (local.get $slot) (call $wnd_get_class_slot (local.get $hwnd)))
          (then (return (i32.const 0))))))
    (if (local.get $title_g)
      (then
        (local.set $title_wa (call $title_table_get_ptr (local.get $hwnd)))
        (if (i32.eqz (local.get $title_wa)) (then (return (i32.const 0))))
        (if (i32.eqz
              (if (result i32) (local.get $wide)
                (then (call $wide_ascii_eq
                  (call $g2w (local.get $title_g)) (local.get $title_wa)))
                (else (call $guest_ansi_eq_wasm_ci
                  (local.get $title_g) (local.get $title_wa)))))
          (then (return (i32.const 0))))))
    (i32.const 1))

  ;; Only the calling host may pass its translated query pointers here. No
  ;; foreign memory address crosses this interface. Class/title encoding bits
  ;; are independent because an atom's registration can differ from the query.
  (func $find_window_local_match (export "find_window_local_match")
      (param $hwnd i32) (param $class_wa i32) (param $title_wa i32)
      (param $encoding i32) (result i32)
    (local $key i32) (local $slot i32) (local $title i32)
    (if (i32.eqz (call $wnd_lookup_live (local.get $hwnd)))
      (then (return (i32.const 0))))
    (if (local.get $class_wa)
      (then
        (local.set $key (local.get $class_wa))
        (if (i32.and (i32.ge_u (local.get $key) (i32.const 0x10000))
                     (i32.ne (i32.and (local.get $encoding) (i32.const 2)) (i32.const 0)))
          (then (local.set $key (call $class_wide_name_key (call $w2g (local.get $key))))))
        (local.set $slot (call $wnd_get_class_slot (local.get $hwnd)))
        (if (i32.ge_s (local.get $slot) (i32.const 0))
          (then
            (if (i32.ne (call $class_find_slot (local.get $key)) (local.get $slot))
              (then (return (i32.const 0)))))
          (else
            (if (i32.or (i32.eqz (call $builtin_ctrl_class_id_key (local.get $key)))
                  (i32.ne (call $builtin_ctrl_class_id_key (local.get $key))
                    (call $ctrl_table_get_class (local.get $hwnd))))
              (then (return (i32.const 0))))))))
    (if (local.get $title_wa)
      (then
        (local.set $title (call $title_table_get_ptr (local.get $hwnd)))
        (if (i32.eqz (local.get $title)) (then (return (i32.const 0))))
        (if (i32.eqz
          (if (result i32) (i32.and (local.get $encoding) (i32.const 1))
            (then (call $wide_ascii_eq (local.get $title_wa) (local.get $title)))
            (else (call $guest_ansi_eq_wasm_ci (call $w2g (local.get $title_wa)) (local.get $title)))))
          (then (return (i32.const 0))))))
    (i32.const 1))

  ;; Highest sibling in USER's WAT-owned Z order. parent=0 selects top-level
  ;; records, the WAT equivalent of treating the desktop as their parent.
  (func $find_window_z_first (param $parent i32) (result i32)
    (local $i i32) (local $hwnd i32) (local $rank i32)
    (local $best i32) (local $best_rank i32)
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $hwnd (call $wnd_slot_hwnd (local.get $i)))
      (if (i32.and
            (i32.ne (local.get $hwnd) (i32.const 0))
            (i32.eq (call $wnd_get_parent (local.get $hwnd)) (local.get $parent)))
        (then
          (local.set $rank (call $wnd_z_get (local.get $hwnd)))
          (if (i32.or
                (i32.eqz (local.get $best))
                (i32.gt_s (local.get $rank) (local.get $best_rank)))
            (then
              (local.set $best (local.get $hwnd))
              (local.set $best_rank (local.get $rank))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $best))

  ;; Highest sibling below hwndChildAfter. SetWindowPos owns the rank updates,
  ;; so this follows live Z-order mutations instead of window allocation slots.
  (func $find_window_z_next (param $parent i32) (param $after i32) (result i32)
    (local $i i32) (local $hwnd i32) (local $rank i32)
    (local $after_rank i32) (local $best i32) (local $best_rank i32)
    (local.set $after_rank (call $wnd_z_get (local.get $after)))
    (local.set $i (i32.const 0))
    (block $done (loop $scan
      (br_if $done (i32.ge_u (local.get $i) (global.get $MAX_WINDOWS)))
      (local.set $hwnd (call $wnd_slot_hwnd (local.get $i)))
      (if (i32.and
            (i32.ne (local.get $hwnd) (i32.const 0))
            (i32.eq (call $wnd_get_parent (local.get $hwnd)) (local.get $parent)))
        (then
          (local.set $rank (call $wnd_z_get (local.get $hwnd)))
          (if (i32.and
                (i32.lt_s (local.get $rank) (local.get $after_rank))
                (i32.or
                  (i32.eqz (local.get $best))
                  (i32.gt_s (local.get $rank) (local.get $best_rank))))
            (then
              (local.set $best (local.get $hwnd))
              (local.set $best_rank (local.get $rank))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $scan)))
    (local.get $best))

  ;; Shared FindWindow/FindWindowEx walk. A non-null hwndChildAfter must be a
  ;; live direct child of the requested parent; accepting an unrelated window
  ;; would silently continue in the wrong tree. Candidates are visited from
  ;; top to bottom in the same sibling Z order SetWindowPos mutates.
  (func $find_window_core (param $parent i32) (param $after i32)
                          (param $class_g i32) (param $title_g i32)
                          (param $wide i32) (result i32)
    (local $class_span i32) (local $class_bytes i32)
    (local $title_span i32) (local $title_bytes i32) (local $result i32)
    ;; Wide filters can live in the shared heap or across nonadjacent pages.
    ;; Lend the existing search/conversion code contiguous read-only inputs;
    ;; NULL and class atoms remain untouched. No encoding conversion here.
    (if (local.get $wide)
      (then
        (if (i32.ge_u (local.get $class_g) (i32.const 0x10000))
          (then
            (local.set $class_bytes (i32.shl
              (i32.add (call $lstr_len (local.get $class_g) (i32.const 1)) (i32.const 1)) (i32.const 1)))
            (local.set $class_span (call $guest_span_in (local.get $class_g) (local.get $class_bytes)))
            (local.set $class_g (call $w2g (local.get $class_span)))))
        (if (local.get $title_g)
          (then
            (local.set $title_bytes (i32.shl
              (i32.add (call $lstr_len (local.get $title_g) (i32.const 1)) (i32.const 1)) (i32.const 1)))
            (local.set $title_span (call $guest_span_in (local.get $title_g) (local.get $title_bytes)))
            (local.set $title_g (call $w2g (local.get $title_span)))))))
    (local.set $result (call $find_window_search
      (local.get $parent) (local.get $after) (local.get $class_g) (local.get $title_g) (local.get $wide)))
    (call $guest_span_release (local.get $title_span) (local.get $title_bytes))
    (call $guest_span_release (local.get $class_span) (local.get $class_bytes))
    (local.get $result))

  (func $find_window_search (param $parent i32) (param $after i32)
                          (param $class_g i32) (param $title_g i32)
                          (param $wide i32) (result i32)
    (local $cur i32) (local $class_wa i32) (local $encoding i32)
    (local $slot i32) (local $name i32)
    (if (i32.eq (local.get $parent) (i32.const 0x10000))
      (then (local.set $parent (i32.const 0))))
    ;; Host lookup reconciles renderer publication with live caller WND rows.
    ;; Keep atom values out of g2w. Registered application atoms resolve
    ;; through the caller's WNDCLASS name; built-in USER atoms are stable.
    (local.set $encoding (i32.mul (local.get $wide) (i32.const 3)))
    (local.set $class_wa (local.get $class_g))
    (if (i32.ge_u (local.get $class_g) (i32.const 0x10000))
      (then (local.set $class_wa (call $g2w (local.get $class_g))))
      (else (if (i32.and (i32.ne (local.get $class_g) (i32.const 0))
                   (i32.or (i32.lt_u (local.get $class_g) (i32.const 0x80))
                           (i32.gt_u (local.get $class_g) (i32.const 0x85))))
        (then
          (local.set $class_wa (i32.const -1))
          (local.set $slot (call $class_find_slot (local.get $class_g)))
          (if (i32.ge_s (local.get $slot) (i32.const 0))
            (then
              (local.set $name (i32.load offset=44 (call $class_record_addr (local.get $slot))))
              (if (i32.ge_u (local.get $name) (i32.const 0x10000))
                (then
                  (local.set $class_wa (call $g2w (local.get $name)))
                  (local.set $encoding (i32.or (local.get $wide)
                    (i32.shl (call $class_name_is_wide (local.get $slot)) (i32.const 1))))))))))))
    (if (i32.ne (local.get $class_wa) (i32.const -1))
      (then
        (local.set $cur (call $host_find_window
          (local.get $parent) (local.get $after)
          (local.get $class_wa)
          (if (result i32) (local.get $title_g)
            (then (call $g2w (local.get $title_g))) (else (i32.const 0)))
          (local.get $encoding)))
        ;; A reconciled desktop is authoritative, including no match (0).
        ;; Only the unavailable-desktop sentinel permits a local scan.
        (if (i32.ne (local.get $cur) (i32.const -1))
          (then (return (local.get $cur))))))
    (if (i32.and (i32.ne (local.get $parent) (i32.const 0))
                 (i32.eqz (call $wnd_lookup_live (local.get $parent))))
      (then (return (i32.const 0))))
    (if (local.get $after)
      (then
        (if (i32.or
              (i32.eqz (call $wnd_lookup_live (local.get $after)))
              (i32.ne (call $wnd_get_parent (local.get $after)) (local.get $parent)))
          (then (return (i32.const 0))))
        (local.set $cur
          (call $find_window_z_next (local.get $parent) (local.get $after))))
      (else
        (local.set $cur (call $find_window_z_first (local.get $parent)))))
    (block $done (loop $scan
      (br_if $done (i32.eqz (local.get $cur)))
      (if (i32.and (call $wnd_lookup_live (local.get $cur)) (call $find_window_matches
            (local.get $cur) (local.get $class_g) (local.get $title_g)
            (local.get $wide)))
        (then (return (local.get $cur))))
      (local.set $cur
        (call $find_window_z_next (local.get $parent) (local.get $cur)))
      (br $scan)))
    (i32.const 0))

  ;; 913: FindWindowExA(hwndParent, hwndChildAfter, lpszClass, lpszWindow)
  ;; Walks hwndParent's direct children in Z order, resuming after
  ;; hwndChildAfter when one is given. Winamp's "Winamp Gen" frame locates the
  ;; embedded plug-in window it has to size with exactly this call --
  ;; FindWindowEx(parent, 0, 0, 0) from its WM_SIZE/WM_SHOWWINDOW arm -- so
  ;; while this answered NULL every embedded plug-in kept the 100x100 box it
  ;; was created with instead of being fitted to the frame's client area. AVS
  ;; was the visible case: its visualisation drew as a small square over the
  ;; window's titlebar.
  ;;
  (func $handle_FindWindowExA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $find_window_core
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; stdcall, 4 args
  )

  ;; FindWindowExW uses the maintained search core with UTF-16 filters.
  (func $handle_FindWindowExW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $find_window_core
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (i32.const 1)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; stdcall, 4 args
  )

  ;; 190: BringWindowToTop(hWnd) — 1 arg stdcall
  ;; Raise the HWND among siblings, then activate its associated top-level window.
  (func $handle_BringWindowToTop (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $top i32)
    ;; Preserve desktop/host-only policy, but reject before rank or activation
    ;; effects when the target is absent or its published row is retired.
    (if (i32.or
          (i32.eqz (call $window_handle_valid (local.get $arg0)))
          (call $wnd_lookup_retired (local.get $arg0)))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
        (return)))
    (local.set $top (call $wnd_top_level (local.get $arg0)))
    ;; GDI visible regions and sibling traversal use the native rank. Commit
    ;; it before publishing the raise: changing only the renderer leaves a
    ;; raised WS_CLIPSIBLINGS child clipped behind its former upper siblings.
    (call $wnd_z_set_after (local.get $arg0) (i32.const 0))
    (call $host_set_window_zorder (local.get $arg0) (i32.const 0)) (i32.store offset=0 (global.get $reg_base) (call $host_activate_window (local.get $arg0))) ;; HWND_TOP then activate
    (if (i32.and
          (i32.ge_s (call $wnd_table_find (local.get $top)) (i32.const 0))
          (i32.eq (call $wnd_get_thread (local.get $top)) (global.get $current_thread_id)))
      (then (drop (call $active_window_transition (local.get $top)))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; 191: GetPrivateProfileIntA(lpAppName, lpKeyName, nDefault, lpFileName)
  (func $handle_GetPrivateProfileIntA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (call $ini_private_integer_result (local.get $arg0) (local.get $arg1) (local.get $arg2)
          (local.get $arg3) (i32.const 0))
      (then (return)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20))))

  ;; 192: WritePrivateProfileStringA(appName, keyName, string, fileName) — 4 args stdcall
  (func $handle_WritePrivateProfileStringA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    ;; Mode 2 retains guest pointers for bounded byte-authority string reads.
    (i32.store offset=0 (global.get $reg_base) (call $host_ini_write_string
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (i32.const 2)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  (func $write_private_profile_section (param $app i32) (param $strings i32) (param $file i32) (param $wide i32)
    (local $error i32)
    (local.set $error (call $host_ini_write_section
      (if (result i32) (local.get $app) (then (call $g2w (local.get $app))) (else (i32.const 0)))
      (if (result i32) (local.get $strings) (then (call $g2w (local.get $strings))) (else (i32.const 0)))
      (if (result i32) (local.get $file) (then (call $g2w (local.get $file))) (else (i32.const 0)))
      (local.get $wide)))
    (if (local.get $error) (then (global.set $last_error (local.get $error))))
    (i32.store offset=0 (global.get $reg_base) (i32.eqz (local.get $error))))

  (func $handle_WritePrivateProfileSectionA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $write_private_profile_section (local.get $arg0) (local.get $arg1) (local.get $arg2) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  (func $handle_WritePrivateProfileSectionW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (call $write_private_profile_section (local.get $arg0) (local.get $arg1) (local.get $arg2) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16))))

  ;; 193: ShellExecuteA(hwnd, lpOperation, lpFile, lpParameters, lpDirectory, nShowCmd)
  (func $handle_ShellExecuteA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $host_shell_execute
      (local.get $arg0)
      (if (result i32) (local.get $arg1) (then (call $g2w (local.get $arg1))) (else (i32.const 0)))
      (if (result i32) (local.get $arg2) (then (call $g2w (local.get $arg2))) (else (i32.const 0)))
      (if (result i32) (local.get $arg3) (then (call $g2w (local.get $arg3))) (else (i32.const 0)))
      (if (result i32) (local.get $arg4) (then (call $g2w (local.get $arg4))) (else (i32.const 0)))
      (call $gl32 (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24))))) ;; nShowCmd
    (drop (local.get $name_ptr))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 28)))  ;; 6 args + ret
  )

  ;; 194: ShellAboutA(hwnd, szApp, szOtherStuff, hIcon) — show About dialog
  ;; ShellAbout's strings come straight from the guest call. No PE
  ;; version-resource parsing needed; WAT can build the dialog entirely
  ;; from the args. The host_shell_about import only logs (so the
  ;; existing [ShellAbout] log gate keeps firing); all rendering state
  ;; comes from $create_about_dialog → $host_register_dialog_frame +
  ;; $ctrl_create_child.
  (func $handle_ShellAboutA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dlg i32)
    (local.set $dlg (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (drop (call $host_shell_about
      (local.get $dlg) (local.get $arg0) (call $g2w (local.get $arg1))))
    (call $create_about_dialog
      (local.get $dlg) (local.get $arg0)
      (local.get $arg1) (local.get $arg2))
    (i32.store offset=0 (global.get $reg_base) (i32.const 1))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; 195: SHGetSpecialFolderPathA(hwnd, pszPath, csidl, fCreate) -> BOOL.
  ;; Use SHGetFolderPathW's canonical CSIDL table, then narrow its result. This
  ;; keeps the ANSI legacy export aligned with the Win2k shfolder forwarder.
  (func $handle_SHGetSpecialFolderPathA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $saved_esp i32) (local $wide i32) (local $hr i32) (local $folder i32)
    (local.set $saved_esp (i32.load offset=16 (global.get $reg_base)))
    (if (i32.eqz (local.get $arg1))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (local.set $wide (call $heap_alloc (i32.const 520)))
    (if (i32.eqz (local.get $wide))
      (then
        (call $gs8 (local.get $arg1) (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
        (return)))
    (local.set $folder (local.get $arg2))
    (if (local.get $arg3)
      (then (local.set $folder (i32.or (local.get $folder) (i32.const 0x8000)))))
    (call $handle_SHGetFolderPathW
      (local.get $arg0) (local.get $folder) (i32.const 0) (i32.const 0)
      (local.get $wide) (local.get $name_ptr))
    (local.set $hr (i32.load offset=0 (global.get $reg_base)))
    (i32.store offset=16 (global.get $reg_base) (local.get $saved_esp))
    (if (i32.eqz (local.get $hr))
      (then
        (drop (call $wide_to_ansi (local.get $wide) (local.get $arg1) (i32.const 260)))
        (i32.store offset=0 (global.get $reg_base) (i32.const 1)))
      (else
        (call $gs8 (local.get $arg1) (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0))))
    (call $heap_free (local.get $wide))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))
  )

  ;; CSIDL_FLAG_CREATE asks the shell path API to create the returned folder.
  ;; The host VFS accepts the UTF-16 path we just wrote and creates its parent
  ;; entry as well; an already-present path is still a successful lookup.
  (func $sh_folder_maybe_create (param $nFolder i32) (param $dst i32)
    (if (i32.and (local.get $nFolder) (i32.const 0x8000))
      (then (drop (call $host_fs_create_directory
        (local.get $dst) (i32.const 1))))))

  ;; The file-system CSIDLs of a single-user Win98 box (profiles off), with
  ;; the IE4 desktop update's All Users tree and the paths shfolder.dll's own
  ;; Win9x emulation hands out for the folders shell32 predates (LOCAL_APPDATA,
  ;; MYPICTURES, ADMINTOOLS...). Returns the ANSI path, or 0 for a virtual
  ;; folder (CONTROLS, PRINTERS, BITBUCKET, DRIVES, NETWORK) or an unknown id.
  ;; Windows Installer resolves every one of these while it costs a package;
  ;; one failure is "Internal Error 2103" (Arcanum's installer, CSIDL 0x30).
  (func $csidl_win98_path (param $folder i32) (result i32)
    (if (i32.eq (local.get $folder) (i32.const 0x00)) (then (return "C:\\WINDOWS\\Desktop"))) ;; DESKTOP
    (if (i32.eq (local.get $folder) (i32.const 0x02)) (then (return "C:\\WINDOWS\\Start Menu\\Programs"))) ;; PROGRAMS
    (if (i32.eq (local.get $folder) (i32.const 0x05)) (then (return "C:\\My Documents"))) ;; PERSONAL
    (if (i32.eq (local.get $folder) (i32.const 0x06)) (then (return "C:\\WINDOWS\\Favorites"))) ;; FAVORITES
    (if (i32.eq (local.get $folder) (i32.const 0x07)) (then (return "C:\\WINDOWS\\Start Menu\\Programs\\StartUp"))) ;; STARTUP
    (if (i32.eq (local.get $folder) (i32.const 0x08)) (then (return "C:\\WINDOWS\\Recent"))) ;; RECENT
    (if (i32.eq (local.get $folder) (i32.const 0x09)) (then (return "C:\\WINDOWS\\SendTo"))) ;; SENDTO
    (if (i32.eq (local.get $folder) (i32.const 0x0b)) (then (return "C:\\WINDOWS\\Start Menu"))) ;; STARTMENU
    (if (i32.eq (local.get $folder) (i32.const 0x10)) (then (return "C:\\WINDOWS\\Desktop"))) ;; DESKTOPDIRECTORY
    (if (i32.eq (local.get $folder) (i32.const 0x13)) (then (return "C:\\WINDOWS\\NetHood"))) ;; NETHOOD
    (if (i32.eq (local.get $folder) (i32.const 0x14)) (then (return "C:\\WINDOWS\\Fonts"))) ;; FONTS
    (if (i32.eq (local.get $folder) (i32.const 0x15)) (then (return "C:\\WINDOWS\\ShellNew"))) ;; TEMPLATES
    (if (i32.eq (local.get $folder) (i32.const 0x16)) (then (return "C:\\WINDOWS\\All Users\\Start Menu"))) ;; COMMON_STARTMENU
    (if (i32.eq (local.get $folder) (i32.const 0x17)) (then (return "C:\\WINDOWS\\All Users\\Start Menu\\Programs"))) ;; COMMON_PROGRAMS
    (if (i32.eq (local.get $folder) (i32.const 0x18)) (then (return "C:\\WINDOWS\\All Users\\Start Menu\\Programs\\StartUp"))) ;; COMMON_STARTUP
    (if (i32.eq (local.get $folder) (i32.const 0x19)) (then (return "C:\\WINDOWS\\All Users\\Desktop"))) ;; COMMON_DESKTOPDIRECTORY
    (if (i32.eq (local.get $folder) (i32.const 0x1a)) (then (return "C:\\WINDOWS\\Application Data"))) ;; APPDATA
    (if (i32.eq (local.get $folder) (i32.const 0x1b)) (then (return "C:\\WINDOWS\\PrintHood"))) ;; PRINTHOOD
    (if (i32.eq (local.get $folder) (i32.const 0x1c)) (then (return "C:\\WINDOWS\\Local Settings\\Application Data"))) ;; LOCAL_APPDATA
    (if (i32.eq (local.get $folder) (i32.const 0x1f)) (then (return "C:\\WINDOWS\\All Users\\Favorites"))) ;; COMMON_FAVORITES
    (if (i32.eq (local.get $folder) (i32.const 0x20)) (then (return "C:\\WINDOWS\\Temporary Internet Files"))) ;; INTERNET_CACHE
    (if (i32.eq (local.get $folder) (i32.const 0x21)) (then (return "C:\\WINDOWS\\Cookies"))) ;; COOKIES
    (if (i32.eq (local.get $folder) (i32.const 0x22)) (then (return "C:\\WINDOWS\\History"))) ;; HISTORY
    (if (i32.eq (local.get $folder) (i32.const 0x23)) (then (return "C:\\WINDOWS\\All Users\\Application Data"))) ;; COMMON_APPDATA
    (if (i32.eq (local.get $folder) (i32.const 0x24)) (then (return "C:\\WINDOWS"))) ;; WINDOWS
    (if (i32.eq (local.get $folder) (i32.const 0x25)) (then (return "C:\\WINDOWS\\SYSTEM"))) ;; SYSTEM
    (if (i32.eq (local.get $folder) (i32.const 0x26)) (then (return "C:\\Program Files"))) ;; PROGRAM_FILES
    (if (i32.eq (local.get $folder) (i32.const 0x27)) (then (return "C:\\My Documents\\My Pictures"))) ;; MYPICTURES
    (if (i32.eq (local.get $folder) (i32.const 0x29)) (then (return "C:\\WINDOWS\\SYSTEM"))) ;; SYSTEMX86
    (if (i32.eq (local.get $folder) (i32.const 0x2a)) (then (return "C:\\Program Files"))) ;; PROGRAM_FILESX86
    (if (i32.eq (local.get $folder) (i32.const 0x2b)) (then (return "C:\\Program Files\\Common Files"))) ;; PROGRAM_FILES_COMMON
    (if (i32.eq (local.get $folder) (i32.const 0x2c)) (then (return "C:\\Program Files\\Common Files"))) ;; PROGRAM_FILES_COMMONX86
    (if (i32.eq (local.get $folder) (i32.const 0x2d)) (then (return "C:\\WINDOWS\\All Users\\Templates"))) ;; COMMON_TEMPLATES
    (if (i32.eq (local.get $folder) (i32.const 0x2e)) (then (return "C:\\WINDOWS\\All Users\\Documents"))) ;; COMMON_DOCUMENTS
    (if (i32.eq (local.get $folder) (i32.const 0x2f)) (then (return "C:\\WINDOWS\\All Users\\Start Menu\\Programs\\Administrative Tools"))) ;; COMMON_ADMINTOOLS
    (if (i32.eq (local.get $folder) (i32.const 0x30)) (then (return "C:\\WINDOWS\\Start Menu\\Programs\\Administrative Tools"))) ;; ADMINTOOLS
    (i32.const 0))

  ;; SHGetFolderPathW(hwndOwner, nFolder, hToken, dwFlags, pszPath) -> HRESULT.
  ;; The Win2k shfolder forwarder resolves this dynamically before trying its
  ;; legacy shell32 ordinal. pszPath is always MAX_PATH.
  (func $handle_SHGetFolderPathW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $src i32) (local $i i32) (local $ch i32)
    (drop (local.get $arg0)) (drop (local.get $arg2))
    (drop (local.get $arg3)) (drop (local.get $name_ptr))
    (if (i32.eqz (local.get $arg4))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0x80004003)) ;; E_POINTER
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    ;; Mask CSIDL_FLAG_* from the high bits before selecting the folder.
    (local.set $src (call $csidl_win98_path (i32.and (local.get $arg1) (i32.const 0x00ff))))
    (if (i32.eqz (local.get $src))
      (then
        (call $gs16 (local.get $arg4) (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0x80070002)) ;; HRESULT_FROM_WIN32(ERROR_FILE_NOT_FOUND)
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    ;; pszPath is MAX_PATH wide chars and may straddle a guest page: widen
    ;; through $gs16, not through one g2w of the start.
    (block $done (loop $widen
      (local.set $ch (i32.load8_u (i32.add (local.get $src) (local.get $i))))
      (call $gs16 (i32.add (local.get $arg4) (i32.shl (local.get $i) (i32.const 1))) (local.get $ch))
      (br_if $done (i32.eqz (local.get $ch)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $widen)))
    (call $sh_folder_maybe_create (local.get $arg1) (call $g2w (local.get $arg4)))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; SHGetFolderPathA(hwndOwner, nFolder, hToken, dwFlags, pszPath) -> HRESULT.
  ;; ANSI forwarder for setup engines that dynamically resolve the A spelling.
  (func $handle_SHGetFolderPathA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $saved_esp i32) (local $wide i32) (local $hr i32)
    (local.set $saved_esp (i32.load offset=16 (global.get $reg_base)))
    (if (i32.eqz (local.get $arg4))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const 0x80004003)) ;; E_POINTER
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    (local.set $wide (call $heap_alloc (i32.const 520)))
    (if (i32.eqz (local.get $wide))
      (then
        (call $gs8 (local.get $arg4) (i32.const 0))
        (i32.store offset=0 (global.get $reg_base) (i32.const 0x8007000e)) ;; E_OUTOFMEMORY
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
        (return)))
    (call $handle_SHGetFolderPathW
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (local.get $wide) (local.get $name_ptr))
    (local.set $hr (i32.load offset=0 (global.get $reg_base)))
    (i32.store offset=16 (global.get $reg_base) (local.get $saved_esp))
    (if (i32.eqz (local.get $hr))
      (then
        (drop (call $wide_to_ansi (local.get $wide) (local.get $arg4) (i32.const 260))))
      (else
        (call $gs8 (local.get $arg4) (i32.const 0))))
    (call $heap_free (local.get $wide))
    (i32.store offset=0 (global.get $reg_base) (local.get $hr))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 24)))
  )

  ;; 196: DragAcceptFiles(hwnd, fAccept). Win9x records this as the
  ;; WS_EX_ACCEPTFILES bit on the destination window; the browser shell reads
  ;; the same WAT-owned style through $drop_target_at before constructing an
  ;; HDROP and posting WM_DROPFILES.
  (func $handle_DragAcceptFiles (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $ex i32)
    (local.set $ex (call $ctrl_get_ex_style (local.get $arg0)))
    (if (local.get $arg1)
      (then (local.set $ex (i32.or (local.get $ex) (i32.const 0x10))))
      (else (local.set $ex (i32.and (local.get $ex) (i32.const -17)))))
    (call $ctrl_set_ex_style (local.get $arg0) (local.get $ex))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 12)))
  )

  ;; Query one path in the DROPFILES payload. The format describes the source
  ;; encoding independently of whether the caller selected DragQueryFileA or
  ;; DragQueryFileW, so this helper converts in either direction. Return value
  ;; excludes the terminator, and iFile=-1 asks for the number of paths.
  (func $drop_read_char (param $src i32) (param $wide i32) (result i32)
    (if (result i32) (local.get $wide)
      (then (call $gl16 (local.get $src)))
      (else (call $gl8 (local.get $src)))))

  (func $drop_query_file (param $hdrop i32) (param $index i32)
        (param $dst i32) (param $cch i32) (param $dst_wide i32) (result i32)
    (local $src i32) (local $source_wide i32) (local $source_step i32)
    (local $file i32) (local $length i32) (local $copied i32) (local $ch i32)
    (if (i32.eqz (local.get $hdrop)) (then (return (i32.const 0))))
    (local.set $src (i32.add (local.get $hdrop) (call $gl32 (local.get $hdrop))))
    (local.set $source_wide
      (i32.ne (call $gl32 (i32.add (local.get $hdrop) (i32.const 16))) (i32.const 0)))
    (local.set $source_step
      (select (i32.const 2) (i32.const 1) (local.get $source_wide)))

    ;; Locate the requested string, or count every string for index=-1.
    (block $located (loop $files
      (local.set $ch (call $drop_read_char
        (local.get $src) (local.get $source_wide)))
      (if (i32.eqz (local.get $ch))
        (then
          (if (i32.eq (local.get $index) (i32.const -1))
            (then (return (local.get $file))))
          (return (i32.const 0))))
      (if (i32.eq (local.get $file) (local.get $index))
        (then (br $located)))
      (block $name_done (loop $skip_name
        (local.set $ch (call $drop_read_char
          (local.get $src) (local.get $source_wide)))
        (local.set $src (i32.add (local.get $src) (local.get $source_step)))
        (br_if $name_done (i32.eqz (local.get $ch)))
        (br $skip_name)))
      (local.set $file (i32.add (local.get $file) (i32.const 1)))
      (br $files)))

    ;; Measure in source characters. Our browser-created paths are 7-bit ANSI,
    ;; but accepting either DROPFILES spelling also keeps app-created HDROPs
    ;; coherent with the documented structure.
    (block $length_done (loop $measure
      (local.set $ch (call $drop_read_char
        (i32.add (local.get $src)
          (i32.mul (local.get $length) (local.get $source_step)))
        (local.get $source_wide)))
      (br_if $length_done (i32.eqz (local.get $ch)))
      (local.set $length (i32.add (local.get $length) (i32.const 1)))
      (br $measure)))
    (if (i32.eqz (local.get $dst)) (then (return (local.get $length))))
    (if (i32.eqz (local.get $cch)) (then (return (i32.const 0))))

    (local.set $copied
      (select (local.get $length) (i32.sub (local.get $cch) (i32.const 1))
        (i32.lt_u (local.get $length) (local.get $cch))))
    (local.set $file (i32.const 0))
    (block $copy_done (loop $copy
      (br_if $copy_done (i32.ge_u (local.get $file) (local.get $copied)))
      (local.set $ch (call $drop_read_char
        (i32.add (local.get $src)
          (i32.mul (local.get $file) (local.get $source_step)))
        (local.get $source_wide)))
      (if (local.get $dst_wide)
        (then (call $gs16
          (i32.add (local.get $dst) (i32.mul (local.get $file) (i32.const 2)))
          (local.get $ch)))
        (else (call $gs8 (i32.add (local.get $dst) (local.get $file))
          (select (local.get $ch) (i32.const 63)
            (i32.le_u (local.get $ch) (i32.const 255))))))
      (local.set $file (i32.add (local.get $file) (i32.const 1)))
      (br $copy)))
    (if (local.get $dst_wide)
      (then (call $gs16
        (i32.add (local.get $dst) (i32.mul (local.get $copied) (i32.const 2)))
        (i32.const 0)))
      (else (call $gs8 (i32.add (local.get $dst) (local.get $copied)) (i32.const 0))))
    (local.get $copied))

  ;; 197: DragQueryFileA(hDrop, iFile, lpszFile, cch)
  (func $handle_DragQueryFileA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $drop_query_file
      (local.get $arg0) (local.get $arg1) (local.get $arg2) (local.get $arg3)
      (i32.const 0)))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 20)))  ;; stdcall, 4 args
  )

  ;; 198: DragFinish(hDrop) — release the heap block supplied with
  ;; WM_DROPFILES. It is legal to pass the handle to several DragQueryFile
  ;; calls before this one final release.
  (func $handle_DragFinish (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (if (local.get $arg0) (then (call $heap_free (local.get $arg0))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; Validate a caller-owned common-dialog structure without touching it. A
  ;; readable but wrong lStructSize is CDERR_STRUCTSIZE; a NULL, unmapped, or
  ;; truncated structure is the runtime's safe CDERR_INITIALIZATION failure.
  ;; $alternate_size is zero when the structure has only one accepted Win98
  ;; layout. OPENFILENAME also accepts the later 88-byte layout because the
  ;; existing A/W handlers already expose that compatible front door.
  (func $common_dialog_validate_struct
      (param $ptr i32) (param $win98_size i32) (param $alternate_size i32)
      (result i32)
    (local $header i32) (local $size i32)
    (if (i32.eqz (local.get $ptr))
      (then (return (i32.const 2)))) ;; CDERR_INITIALIZATION
    (local.set $header (call $g2w_affine_span (local.get $ptr) (i32.const 4)))
    (if (i32.eq (local.get $header) (global.get $NULL_SENTINEL))
      (then (return (i32.const 2)))) ;; CDERR_INITIALIZATION
    (local.set $size (i32.load (local.get $header)))
    (if (i32.eqz
          (i32.or
            (i32.eq (local.get $size) (local.get $win98_size))
            (i32.and
              (i32.ne (local.get $alternate_size) (i32.const 0))
              (i32.eq (local.get $size) (local.get $alternate_size)))))
      (then (return (i32.const 1)))) ;; CDERR_STRUCTSIZE
    (if (i32.eq
          (call $g2w_affine_span (local.get $ptr) (local.get $size))
          (global.get $NULL_SENTINEL))
      (then (return (i32.const 2)))) ;; CDERR_INITIALIZATION
    (i32.const 0))

  (func $common_dialog_fail (param $error i32)
    (global.set $common_dialog_error (local.get $error))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8))))

  (func $common_dialog_extended_error (result i32)
    (global.get $common_dialog_error))

  ;; 199: GetOpenFileNameA(lpOFN) — show modal Open dialog
  ;;
  ;; Builds a WAT-driven Open dialog (class 12), parks EIP at the
  ;; CACA0006 modal pump thunk via $modal_begin, and yields to JS.
  ;; The dialog's wndproc writes the chosen filename back into
  ;; OFN.lpstrFile and calls $modal_done(1/0) on OK/Cancel. The pump
  ;; restores eax/eip/esp on the next interpreter pass after that.
  (func $handle_GetOpenFileNameA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dlg i32) (local $owner i32) (local $error i32)
    (global.set $common_dialog_error (i32.const 0))
    (local.set $error (call $common_dialog_validate_struct
      (local.get $arg0) (i32.const 76) (i32.const 88)))
    (if (local.get $error)
      (then (call $common_dialog_fail (local.get $error)) (return)))
    (call $modal_capture_nonvolatile)
    (global.set $opendlg_wide (i32.const 0))
    (local.set $dlg (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    ;; OPENFILENAME.hwndOwner at +4
    (local.set $owner (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
    (call $create_open_dialog (local.get $dlg) (local.get $owner) (i32.const 0) (local.get $arg0))
    ;; 1-arg stdcall: ret addr (4) + arg (4) = 8 bytes to pop on return.
    (call $modal_begin (local.get $dlg) (i32.const 8))
  )

  ;; GetOpenFileNameW(lpOFN) — the dialog UI uses the same byte-oriented WAT
  ;; controls, while filter parsing and the selected output buffer honor the
  ;; Unicode OPENFILENAME contract.
  (func $handle_GetOpenFileNameW (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dlg i32) (local $owner i32) (local $error i32)
    (global.set $common_dialog_error (i32.const 0))
    (local.set $error (call $common_dialog_validate_struct
      (local.get $arg0) (i32.const 76) (i32.const 88)))
    (if (local.get $error)
      (then (call $common_dialog_fail (local.get $error)) (return)))
    (call $modal_capture_nonvolatile)
    (global.set $opendlg_wide (i32.const 1))
    (local.set $dlg (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (local.set $owner (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
    (call $create_open_dialog (local.get $dlg) (local.get $owner) (i32.const 0) (local.get $arg0))
    (call $modal_begin (local.get $dlg) (i32.const 8))
  )

  ;; 200: GetFileTitleA(lpszFile, lpszTitle, cbBuf)
  ;; Return the display title portion of a path. Success returns 0; if the
  ;; destination buffer is too small, return the required char count including
  ;; the NUL terminator. Good enough for Notepad's File->Open title update.
  (func $handle_GetFileTitleA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $p i32) (local $base i32) (local $ch i32) (local $len i32)
    (if (i32.eqz (local.get $arg0))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.const -1))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (local.set $p (local.get $arg0))
    (local.set $base (local.get $arg0))
    (block $done (loop $scan
      (local.set $ch (call $gl8 (local.get $p)))
      (br_if $done (i32.eqz (local.get $ch)))
      (if (i32.or
            (i32.or (i32.eq (local.get $ch) (i32.const 0x5C)) ;; '\'
                    (i32.eq (local.get $ch) (i32.const 0x2F))) ;; '/'
            (i32.eq (local.get $ch) (i32.const 0x3A)))         ;; ':'
        (then (local.set $base (i32.add (local.get $p) (i32.const 1)))))
      (local.set $p (i32.add (local.get $p) (i32.const 1)))
      (br $scan)))
    (local.set $len (call $guest_strlen (local.get $base)))
    (if (i32.or (i32.eqz (local.get $arg1))
                (i32.lt_u (local.get $arg2) (i32.add (local.get $len) (i32.const 1))))
      (then
        (i32.store offset=0 (global.get $reg_base) (i32.add (local.get $len) (i32.const 1)))
        (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
        (return)))
    (call $guest_strcpy (local.get $arg1) (local.get $base))
    (i32.store offset=0 (global.get $reg_base) (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 16)))
  )

  ;; 201: ChooseFontA(lpCF) — show the WAT-driven Font picker with face/
  ;; style/size listboxes. On OK, writes chosen size back to LOGFONT.lfHeight.
  (func $handle_ChooseFontA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dlg i32) (local $owner i32) (local $error i32)
    (global.set $common_dialog_error (i32.const 0))
    (local.set $error (call $common_dialog_validate_struct
      (local.get $arg0) (i32.const 60) (i32.const 0)))
    (if (local.get $error)
      (then (call $common_dialog_fail (local.get $error)) (return)))
    ;; CF_LIMITSIZE: the maximum point size must not precede the minimum.
    (if (i32.and
          (i32.ne (i32.and (call $gl32 (i32.add (local.get $arg0) (i32.const 20)))
                            (i32.const 0x00002000)) (i32.const 0))
          (i32.lt_s (call $gl32 (i32.add (local.get $arg0) (i32.const 56)))
                    (call $gl32 (i32.add (local.get $arg0) (i32.const 52)))))
      (then (call $common_dialog_fail (i32.const 0x2002)) (return)))
    (call $modal_capture_nonvolatile)
    (local.set $dlg (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (local.set $owner (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
    (call $create_font_dialog (local.get $dlg) (local.get $owner) (local.get $arg0))
    (call $modal_begin (local.get $dlg) (i32.const 8)))

  ;; 202: FindTextA(lpFR) — create modeless Find dialog, return HWND
  (func $handle_FindTextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hwnd i32) (local $owner i32) (local $error i32)
    (global.set $common_dialog_error (i32.const 0))
    (local.set $error (call $common_dialog_validate_struct
      (local.get $arg0) (i32.const 40) (i32.const 0)))
    (if (local.get $error)
      (then (call $common_dialog_fail (local.get $error)) (return)))
    (if (i32.or
          (i32.eqz (call $gl16 (i32.add (local.get $arg0) (i32.const 24))))
          (i32.eq (call $g2w_affine_span
            (call $gl32 (i32.add (local.get $arg0) (i32.const 16)))
            (call $gl16 (i32.add (local.get $arg0) (i32.const 24))))
            (global.get $NULL_SENTINEL)))
      (then (call $common_dialog_fail (i32.const 0x4001)) (return)))
    (local.set $hwnd (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    ;; Read hwndOwner from FINDREPLACE struct at offset +4
    (local.set $owner (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
    ;; Bare host log line for the [FindTextA] gate. All renderer state is
    ;; created from inside $create_findreplace_dialog via host_register_dialog_frame.
    (drop (call $host_show_find_dialog (local.get $hwnd) (local.get $owner) (local.get $arg0)))
    (call $create_findreplace_dialog (local.get $hwnd) (local.get $owner) (local.get $arg0) (i32.const 0))
    (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))  ;; stdcall, 1 arg
  )

  ;; ReplaceTextA(lpFR) — create modeless Replace dialog, return HWND.
  ;; This is commonly resolved dynamically by MFC, so it must participate in
  ;; the normal API hash/GetProcAddress path even when no PE imports it.
  (func $handle_ReplaceTextA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $hwnd i32) (local $owner i32) (local $error i32)
    (global.set $common_dialog_error (i32.const 0))
    (local.set $error (call $common_dialog_validate_struct
      (local.get $arg0) (i32.const 40) (i32.const 0)))
    (if (local.get $error)
      (then (call $common_dialog_fail (local.get $error)) (return)))
    (if (i32.or
          (i32.or
            (i32.eqz (call $gl16 (i32.add (local.get $arg0) (i32.const 24))))
            (i32.eq (call $g2w_affine_span
              (call $gl32 (i32.add (local.get $arg0) (i32.const 16)))
              (call $gl16 (i32.add (local.get $arg0) (i32.const 24))))
              (global.get $NULL_SENTINEL)))
          (i32.or
            (i32.eqz (call $gl16 (i32.add (local.get $arg0) (i32.const 26))))
            (i32.eq (call $g2w_affine_span
              (call $gl32 (i32.add (local.get $arg0) (i32.const 20)))
              (call $gl16 (i32.add (local.get $arg0) (i32.const 26))))
              (global.get $NULL_SENTINEL))))
      (then (call $common_dialog_fail (i32.const 0x4001)) (return)))
    (local.set $hwnd (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (local.set $owner (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
    (call $create_findreplace_dialog (local.get $hwnd) (local.get $owner) (local.get $arg0) (i32.const 1))
    (i32.store offset=0 (global.get $reg_base) (local.get $hwnd))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 8)))
  )

  ;; 203: PageSetupDlgA(lpPS) — show placeholder modal dialog
  (func $handle_PageSetupDlgA (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (local $dlg i32) (local $owner i32) (local $flags i32) (local $error i32)
    (global.set $common_dialog_error (i32.const 0))
    (local.set $error (call $common_dialog_validate_struct
      (local.get $arg0) (i32.const 84) (i32.const 0)))
    (if (local.get $error)
      (then (call $common_dialog_fail (local.get $error)) (return)))
    (call $modal_capture_nonvolatile)
    (local.set $flags (call $gl32 (i32.add (local.get $arg0) (i32.const 16))))
    ;; PAGESETUPDLG ptPaperSize + rtMinMargin + rtMargin. WordPad requests
    ;; thousandths of an inch; also honor hundredths-of-mm callers.
    (if (i32.and (local.get $flags) (i32.const 8)) ;; PSD_INHUNDREDTHSOFMILLIMETERS
      (then
        (call $gs32 (i32.add (local.get $arg0) (i32.const 20)) (i32.const 21590))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 24)) (i32.const 27940))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 28)) (i32.const 635))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 32)) (i32.const 635))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 36)) (i32.const 635))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 40)) (i32.const 635))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 44)) (i32.const 2540))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 48)) (i32.const 2540))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 52)) (i32.const 2540))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 56)) (i32.const 2540)))
      (else
        (call $gs32 (i32.add (local.get $arg0) (i32.const 20)) (i32.const 8500))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 24)) (i32.const 11000))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 28)) (i32.const 250))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 32)) (i32.const 250))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 36)) (i32.const 250))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 40)) (i32.const 250))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 44)) (i32.const 1000))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 48)) (i32.const 1000))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 52)) (i32.const 1000))
        (call $gs32 (i32.add (local.get $arg0) (i32.const 56)) (i32.const 1000))))
    (local.set $dlg (global.get $next_hwnd))
    (global.set $next_hwnd (i32.add (global.get $next_hwnd) (i32.const 1)))
    (local.set $owner (call $gl32 (i32.add (local.get $arg0) (i32.const 4))))
    (global.set $common_dialog_kind (i32.const 1))
    (global.set $common_dialog_struct (local.get $arg0))
    (call $create_page_setup_dialog (local.get $dlg) (local.get $owner))
    (call $modal_begin (local.get $dlg) (i32.const 8)))

  ;; 204: CommDlgExtendedError() — report the latest common-dialog failure.
  ;; Reading the value does not consume it. Cancel paths leave zero.
  (func $handle_CommDlgExtendedError (param $arg0 i32) (param $arg1 i32) (param $arg2 i32) (param $arg3 i32) (param $arg4 i32) (param $name_ptr i32)
    (i32.store offset=0 (global.get $reg_base) (call $common_dialog_extended_error))
    (i32.store offset=16 (global.get $reg_base) (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.const 4)))  ;; stdcall, 0 args
  )
