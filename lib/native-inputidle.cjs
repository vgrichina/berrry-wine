'use strict';
// Native child-emulator IPC only. INPUT_IDLE_STATE is written solely by the
// guest queue implementation. A host turn or WinExec readiness is never idle.
function publisher(getMemory, offset, send) {
  let last = -1; // derived message suppression; a fresh/restored child republishes
  return () => {
    const state = Atomics.load(new Int32Array(getMemory(), offset, 1), 0) & 3;
    if (state === last) return;
    last = state;
    send({ t: 'process-input-idle', state });
  };
}
function receive(object, message) {
  // The caller binds this record to one existing child channel, never a PID
  // supplied by the payload. A late message cannot revive a closed process.
  if (object.exited || message?.t !== 'process-input-idle' ||
      !Number.isInteger(message.state) || ![0, 1, 3].includes(message.state)) return;
  object.inputIdleState |= message.state;
}
function status(object) {
  if (object.inputIdleConsole || (object.inputIdleState & 2)) return 0;
  // Absence of a GUI queue publication is not proof of first-idle. In
  // particular, a fork, child-ready and window creation must never succeed.
  // Keep the existing explicit unsupported outcome for exit before first-idle.
  return object.exited ? -50 : 0x102;
}
module.exports = { publisher, receive, status };
