/**
 * Centralized runtime switch for demo/judge showcase shortcuts.
 * Set QBITX_DEMO_MODE=false in production to disable 1-click demo login,
 * pre-filled demo credentials, dev email link hints, and free demo upgrades.
 */
export function isDemoModeEnabled(): boolean {
  const raw = process.env.QBITX_DEMO_MODE ?? process.env.DEMO_MODE;
  if (raw !== undefined && raw.trim() !== "") {
    const normalized = raw.trim().toLowerCase();
    if (normalized === "false" || normalized === "0" || normalized === "off") {
      return false;
    }
    if (normalized === "true" || normalized === "1" || normalized === "on") {
      return true;
    }
  }
  return true;
}
