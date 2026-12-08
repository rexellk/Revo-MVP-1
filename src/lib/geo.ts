import { Platform } from 'react-native';

// Address search and pin lookup with Photon (photon.komoot.io): free OpenStreetMap geocoding, no key.
// Results are limited to the Ann Arbor area, where REVO runs.

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Place extends LatLng {
  /** "315 Detroit Street, Ann Arbor" */
  address: string;
  /** Neighborhood for the job board: "Kerrytown, Ann Arbor" */
  area: string;
}

export const ANN_ARBOR: LatLng = { lat: 42.2808, lng: -83.743 };
const BBOX = '-84.05,42.15,-83.5,42.42';
const API = 'https://photon.komoot.io';

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
};

function toPlace(f: Feature): Place {
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  const town = p.city ?? p.town ?? p.village ?? 'Ann Arbor';
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  const hood = p.district ?? p.locality ?? p.suburb;
  const first = street || p.name || 'Pinned spot';
  // A named place on a street reads best as "Name, 123 Street".
  const address = p.name && street && p.name !== street ? `${p.name}, ${street}, ${town}` : `${first}, ${town}`;
  return { lat, lng, address, area: hood ? `${hood}, ${town}` : town };
}

async function get(path: string, signal?: AbortSignal): Promise<Feature[]> {
  const res = await fetch(`${API}${path}`, { signal });
  if (!res.ok) throw new Error('Address search is unavailable right now.');
  return ((await res.json()) as { features?: Feature[] }).features ?? [];
}

/** Up to 5 matches near Ann Arbor. */
export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q, lat: String(ANN_ARBOR.lat), lon: String(ANN_ARBOR.lng), limit: '6', bbox: BBOX, lang: 'en' });
  const seen = new Set<string>();
  return (await get(`/api/?${params}`, signal))
    .map(toPlace)
    .filter((x) => !seen.has(x.address) && seen.add(x.address))
    .slice(0, 5);
}

/** The address at a dropped or dragged pin. Falls back to "Pinned spot" if the lookup fails. */
export async function placeAt(at: LatLng): Promise<Place> {
  try {
    const [f] = await get(`/reverse?lat=${at.lat}&lon=${at.lng}&lang=en`);
    if (f) return { ...toPlace(f), lat: at.lat, lng: at.lng };
  } catch {
    // keep the pin even when the address can't be looked up
  }
  return { ...at, address: 'Pinned spot', area: 'Ann Arbor' };
}

/** Straight-line miles between two points. */
export function milesBetween(a: LatLng, b: LatLng) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

/** Directions link: Apple Maps on iPhone, Google Maps elsewhere. */
export const mapsUrl = (at: LatLng) =>
  Platform.OS === 'ios' ? `http://maps.apple.com/?daddr=${at.lat},${at.lng}` : `https://www.google.com/maps/dir/?api=1&destination=${at.lat},${at.lng}`;
