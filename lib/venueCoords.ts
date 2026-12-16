import type { Venue } from '@/lib/data';

export type LatLng = { lat: number; lng: number };

export const BANGKOK_DEFAULT: LatLng = { lat: 13.7563, lng: 100.5018 };

const AREA_COORDS: Record<string, LatLng> = {
  ari: { lat: 13.7796, lng: 100.5447 },
  'phaya thai': { lat: 13.7567, lng: 100.5335 },
  siam: { lat: 13.7465, lng: 100.5347 },
  sukhumvit: { lat: 13.7367, lng: 100.5603 },
  'thong lo': { lat: 13.7314, lng: 100.5819 },
  'bang na': { lat: 13.6682, lng: 100.6043 },
  'rama 9': { lat: 13.758, lng: 100.5653 },
  chatuchak: { lat: 13.8021, lng: 100.5536 },
  silom: { lat: 13.7262, lng: 100.5234 },
  salaya: { lat: 13.7946, lng: 100.3218 },
  bangkok: { lat: 13.7563, lng: 100.5018 },
};

const coordsCache = new Map<string, LatLng>();
const inflightRequests = new Map<string, Promise<LatLng | null>>();

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Extracts exact coordinates from any Google Maps URL format:
 * - ...!3d13.7945!4d100.3215
 * - .../@13.7945,100.3215,17z
 * - ...?q=13.7945,100.3215 or ?query= / ?ll= / ?center=
 */
export function extractCoordsFromGoogleMapsUrl(url?: string | null): LatLng | null {
  if (!url) return null;

  const bangMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    const lat = parseFloat(bangMatch[1]);
    const lng = parseFloat(bangMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  const paramMatch = url.match(
    /[?&](?:q|query|ll|center)=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i
  );
  if (paramMatch) {
    const lat = parseFloat(paramMatch[1]);
    const lng = parseFloat(paramMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

/**
 * Synchronous best-effort coordinates (DB lat/lng -> Google Maps URL -> district fallback)
 * so pins render immediately while async resolution runs in the background.
 */
export function getImmediateVenueCoords(venue: any, index = 0): LatLng {
  const key = String(venue?.id ?? `${venue?.name}-${index}`);
  const cached = coordsCache.get(key);
  if (cached) return cached;

  const dbLat = Number(venue?.latitude ?? venue?.lat);
  const dbLng = Number(venue?.longitude ?? venue?.lng);
  if (isValidLatLng(dbLat, dbLng)) {
    const exact = { lat: dbLat, lng: dbLng };
    coordsCache.set(key, exact);
    return exact;
  }

  const parsedFromUrl = extractCoordsFromGoogleMapsUrl(venue?.google_maps_url);
  if (parsedFromUrl) {
    coordsCache.set(key, parsedFromUrl);
    return parsedFromUrl;
  }

  const areaKey = String(venue?.area || '').trim().toLowerCase();
  const matched = Object.entries(AREA_COORDS).find(([k]) => areaKey.includes(k));
  const base = matched ? matched[1] : BANGKOK_DEFAULT;

  const seed = String(venue?.id || index)
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), index * 17);

  return {
    lat: base.lat + ((seed % 9) - 4) * 0.0042,
    lng: base.lng + (((seed * 7) % 9) - 4) * 0.0048,
  };
}

export function getCachedVenueCoords(venueId?: string | number | null): LatLng | null {
  if (venueId === undefined || venueId === null) return null;
  return coordsCache.get(String(venueId)) ?? null;
}

/**
 * Full 4-step exact coordinate resolver shared by page.tsx and VenueModal.tsx:
 * 1. DB lat/lng -> 2. Google Maps URL -> 3. /api/resolve-map -> 4. Nominatim geocoding
 */
export async function resolveVenueCoords(venue: Partial<Venue> & Record<string, any>): Promise<LatLng | null> {
  if (!venue) return null;
  const cacheKey = String(venue.id ?? venue.name ?? '');
  if (cacheKey && coordsCache.has(cacheKey)) {
    return coordsCache.get(cacheKey)!;
  }

  const dbLat = Number(venue.latitude ?? venue.lat);
  const dbLng = Number(venue.longitude ?? venue.lng);
  if (isValidLatLng(dbLat, dbLng)) {
    const coords = { lat: dbLat, lng: dbLng };
    if (cacheKey) coordsCache.set(cacheKey, coords);
    return coords;
  }

  const mapsUrl: string = venue.google_maps_url || '';
  const parsedFromUrl = extractCoordsFromGoogleMapsUrl(mapsUrl);
  if (parsedFromUrl) {
    if (cacheKey) coordsCache.set(cacheKey, parsedFromUrl);
    return parsedFromUrl;
  }

  if (cacheKey && inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey)!;
  }

  const promise = (async (): Promise<LatLng | null> => {
    // 3. Expand shortened Google Maps link via /api/resolve-map
    if (mapsUrl && /maps\.app\.goo\.gl|goo\.gl\/maps/i.test(mapsUrl)) {
      try {
        const res = await fetch(`/api/resolve-map?url=${encodeURIComponent(mapsUrl)}`);
        if (res.ok) {
          const data = await res.json();
          const lat = Number(data.lat);
          const lng = Number(data.lng);
          if (isValidLatLng(lat, lng)) {
            const coords = { lat, lng };
            if (cacheKey) coordsCache.set(cacheKey, coords);
            return coords;
          }
        }
      } catch {
        // fall through to Nominatim
      }
    }

    // 4. Smart Nominatim geocoding fallback
    const candidates = [
      venue.name ? `${venue.name}, ${venue.area || 'Bangkok'}, Thailand` : null,
      venue.address
        ? `${venue.name || ''}, ${String(venue.address).replace(/หมู่\s*\d+/g, '').trim()}`
        : null,
      venue.address || null,
    ].filter(Boolean) as string[];

    for (const candidate of candidates) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=th&q=${encodeURIComponent(
            candidate
          )}`
        );
        const results = await res.json();
        if (Array.isArray(results) && results.length > 0) {
          const lat = parseFloat(results[0].lat);
          const lng = parseFloat(results[0].lon);
          if (isValidLatLng(lat, lng)) {
            const coords = { lat, lng };
            if (cacheKey) coordsCache.set(cacheKey, coords);
            return coords;
          }
        }
      } catch {
        // try next candidate
      }
    }

    return null;
  })();

  if (cacheKey) {
    inflightRequests.set(cacheKey, promise);
    promise.finally(() => inflightRequests.delete(cacheKey));
  }

  return promise;
}

/**
 * Loads Leaflet CSS & JS once from unpkg and returns window.L.
 */
export function ensureLeaflet(): Promise<any> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if ((window as any).L) return Promise.resolve((window as any).L);

  return new Promise((resolve, reject) => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existing = document.getElementById('leaflet-js') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve((window as any).L));
      existing.addEventListener('error', () => reject(new Error('Failed to load Leaflet')));
      return;
    }

    const script = document.createElement('script');
    script.id = 'leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => resolve((window as any).L);
    script.onerror = () => reject(new Error('Failed to load Leaflet'));
    document.body.appendChild(script);
  });
}