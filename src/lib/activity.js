'use strict';
// Diz se o Claude esta trabalhando, a partir dos hooks e do que voce digita.
const BY_EVENT = { UserPromptSubmit: 'working', PostToolUse: 'working', PermissionRequest: 'waiting', Stop: 'idle', StopFailure: 'idle' };
const HOOK_EVENTS = Object.keys(BY_EVENT);

const fromEvent = (event, current) => BY_EVENT[event] || current;

// Interromper (Esc ou Ctrl+C) e responder a um pedido de permissao nao disparam hook nenhum.
function fromInput(data, current) {
  if ((data === '\x1b' || data === '\x03') && current !== 'idle') return 'idle';
  if (current === 'waiting' && (data === '\r' || /^[1-9]$/.test(data))) return 'working';
  return current;
}

module.exports = { HOOK_EVENTS, fromEvent, fromInput };
