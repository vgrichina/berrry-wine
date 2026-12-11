# EnumWindows across the emulated desktop

EnumWindows now enumerates the current desktop's live top-level USER identities, including windows owned by another guest process, hidden windows and owned popups. WS_CHILD windows remain excluded. Mode 1 thread enumeration and mode 2 child enumeration keep their existing paths.

Mode 0 uses an invocation-owned heap list with full window generations. Callback completion and early FALSE free that list before restoring the outer guest-stack frame. Nested enumeration restores the outer list, cursor and continuation. A destroyed/reused numeric HWND is excluded from an in-flight snapshot. A refused snapshot retains the existing local fallback. No guest media or input hooks changed.

Evidence: scratch/runs/coordinator-game-resteer-20261211T3484/. The original worker proved missing foreign membership and preserved its interrupted run separately. Coordinator integration passes 1,013 public two-client x86 callback assertions, the maintained EnumChildWindows test, callback contract and EnumThreadWindows creator tests. The Node 24 locked build passes after the explicit callback-lifetime review. Earlier coordinator invocation of native-supervise used relative deadlines and was refused before any guest started; the fresh epoch-deadline scope passed and closed without leaks.

The owner redirected the fleet to game compatibility. This finishes the retained EnumWindows build blocker; unrelated GetClassLong count changes remain uncommitted and are excluded from this publication.
