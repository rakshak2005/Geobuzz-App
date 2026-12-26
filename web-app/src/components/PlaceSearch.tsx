import { parsePastedLocation } from '../lib/pastedLocation';
import { useEffect, useRef, useState } from 'react';
import { Button, Field } from './ui';

export interface SearchPlace { name: string; address: string; lat: number; lng: number }
const cache = new Map<string, SearchPlace[]>();
export function PlaceSearch({ onSelect }: { onSelect: (place: SearchPlace) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchPlace[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  function applyPastedLocation(text: string) {
    const parsed = parsePastedLocation(text);
    if (!parsed) return false;
    request.current?.abort(); request.current = null; setBusy(false); setResults([]);
    setQuery(text);
    if (typeof parsed === 'string') { setNote(parsed); return true; }
    onSelect({ ...parsed, address: parsed.lat + ', ' + parsed.lng });
    setNote('Destination selected. Check the pin before saving.');
    return true;
  }
  async function search() {
    if (applyPastedLocation(query.trim())) return;
    const text = query.trim();
    if (text.length < 3) { setNote('Enter at least 3 characters. Add the city for better results.'); return; }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setNote(''); setResults([]);
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      let places = cache.get(text.toLowerCase());
      if (!places) {
        const url = new URL(import.meta.env.VITE_PHOTON_URL || 'https://photon.komoot.io/api/');
        url.searchParams.set('q', text);
        url.searchParams.set('limit', '6');
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Search unavailable');
        const data = await response.json();
        if (!Array.isArray(data.features)) throw new Error('Invalid search response');
        places = data.features.flatMap((feature: { geometry?: { coordinates?: number[] }; properties?: Record<string, string> }) => {
          const [lng, lat] = feature.geometry?.coordinates ?? [];
          const p = feature.properties ?? {};
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return [];
          const address = [...new Set([p.name, p.street, p.city, p.district, p.state, p.country].filter(Boolean))].join(', ');
          return [{ name: p.name || p.street || p.city || 'Selected place', address, lat, lng }];
        });
        if (cache.size >= 50) cache.clear();
        cache.set(text.toLowerCase(), places!);
      }
      if (request.current !== controller) return;
      setResults(places!);
      if (!places!.length) setNote('No places found. Try a station name with its city, or select it on the map.');
    } catch {
      if (request.current === controller) setNote('Search is unavailable right now. Try again or choose a place on the map.');
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) { setBusy(false); request.current = null; }
    }
  }
  return <section className="place-search" aria-label="Find a destination">
    <div className="place-search__input">
      <Field label="Search for a destination" placeholder="Place name, Google Maps link or latitude, longitude"
        onPaste={(event) => {
          const text = event.clipboardData.getData('text').trim();
          if (parsePastedLocation(text)) { event.preventDefault(); applyPastedLocation(text); }
        }}
        value={query} onChange={(e) => {
          request.current?.abort(); request.current = null; setBusy(false);
          setQuery(e.target.value); setResults([]); setNote('');
        }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search(); } }} />
      <Button type="button" loading={busy} onClick={() => void search()}>Search</Button>
    </div>
    <small>Paste coordinates or a full Google Maps place link to set the pin. Names and addresses use Photon search.</small>
    <div role="status" aria-live="polite">{busy ? 'Searching places...' : note}</div>
    {results.length > 0 ? <ul className="place-search__results" aria-label="Search results">
      {results.map((place, i) => <li key={i}><button type="button" onClick={() => {
        onSelect(place); setResults([]); setQuery(place.name); setNote('Destination selected. You can adjust the pin on the map.');
      }}><strong>{place.name}</strong><span>{place.address}</span></button></li>)}
    </ul> : null}
    <small>Search by Photon ? <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small>
  </section>;
}
