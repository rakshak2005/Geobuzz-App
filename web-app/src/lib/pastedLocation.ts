
export function parsePastedLocation(text: string): { lat: number; lng: number; name: string } | string | null {
  function point(value: string, name = 'Pinned destination') {
    const parts = value.trim().split(',');
    if (parts.length !== 2 || parts.some(p => !p.trim())) return null;
    const [lat, lng] = parts.map(Number);
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng, name } : null;
  }
  const direct = point(text);
  if (direct) return direct;
  if (!text.startsWith('https://') && !text.startsWith('http://')) return null;
  let url: URL;
  try { url = new URL(text.trim()); } catch { return 'Invalid link. Paste a place link or coordinates.'; }
  if (url.hostname === 'maps.app.goo.gl' || url.hostname === 'goo.gl') return 'Open this short link in your browser, then paste the full Google Maps URL or destination coordinates.';
  if (!/^(?:(?:www|maps)[.])?google[.](?:com|[a-z]{2}|co[.][a-z]{2}|com[.][a-z]{2})$/.test(url.hostname)) return 'Paste a Google Maps place link or coordinates.';
  const destination = url.searchParams.get('destination') || url.searchParams.get('daddr');
  if (destination) return point(destination) || 'This route uses a destination name. Search that name and select the matching result.';
  let decoded: string;
  try { decoded = decodeURIComponent(url.pathname + url.search); } catch { return 'Invalid link encoding.'; }
  const pins = [...decoded.matchAll(/!3d(-?[0-9]+(?:[.][0-9]+)?)!4d(-?[0-9]+(?:[.][0-9]+)?)/g)];
  if (pins.length > 1) return 'This link has multiple stops. Copy the destination place link.';
  const name = decoded.split('/place/')[1]?.split('/')[0]?.replaceAll('+', ' ') || 'Pinned destination';
  if (pins.length === 1) return point(pins[0][1] + ',' + pins[0][2], name) || 'Invalid coordinates.';
  const query = url.searchParams.get('query') || url.searchParams.get('q');
  if (query) return point(query, name) || 'This link contains a place name. Search that name to choose the destination.';
  return 'No destination coordinates in this link. Copy the place coordinates from Google Maps, or search its name here.';
}
