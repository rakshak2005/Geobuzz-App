/**
 * Developer-only surfaces (the Live Simulation Lab) are hidden in production
 * unless explicitly enabled with `?lab=1` or localStorage `geobuzz.devLab=1`.
 */
export function isDevLabEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  try {
    if (new URLSearchParams(window.location.search).get('lab') === '1') return true;
    if (window.localStorage.getItem('geobuzz.devLab') === '1') return true;
  } catch {
    // Storage can be unavailable; stay developer-hidden.
  }
  return false;
}
