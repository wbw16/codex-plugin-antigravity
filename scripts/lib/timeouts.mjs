// Node clamps larger timer delays to 1 ms. Invalid overrides use the safe default.
function timeout(name, fallback) {
  const ms = Number(process.env[name]);
  return Number.isSafeInteger(ms) && ms > 0 && ms <= 2_147_483_647 ? ms : fallback;
}

export const RPC_TIMEOUT_MS = timeout("CODEX_COMPANION_RPC_TIMEOUT_MS", 60_000);
export const IDLE_TIMEOUT_MS = timeout("CODEX_COMPANION_IDLE_TIMEOUT_MS", 30 * 60_000);
