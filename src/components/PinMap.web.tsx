import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { ANN_ARBOR } from '../lib/geo';
import { colors, radius } from '../theme';
import type { PinMapProps } from './PinMap';

// A brick map pin, drawn inline so it doesn't depend on Leaflet's image files.
const pinIcon = L.divIcon({
  className: '',
  iconSize: [32, 44],
  iconAnchor: [16, 44],
  html: `<svg width="32" height="44" viewBox="0 0 32 44"><path d="M16 0C7.2 0 0 7.1 0 15.9 0 27.8 16 44 16 44s16-16.2 16-28.1C32 7.1 24.8 0 16 0z" fill="${colors.brick}"/><circle cx="16" cy="16" r="6" fill="${colors.cream}"/></svg>`,
});

/** Web map: OpenStreetMap through Leaflet. Same props as the phone version (PinMap.tsx). */
export function PinMap({ pin, onChange, height = 220 }: PinMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const changed = useRef(onChange);
  const editable = !!onChange;
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const start = pin ?? ANN_ARBOR;
    const m = L.map(el.current, { zoomControl: editable, dragging: editable, scrollWheelZoom: false, doubleClickZoom: editable, touchZoom: editable, keyboard: editable });
    m.setView([start.lat, start.lng], pin ? 16 : 12);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(m);
    if (editable) m.on('click', (e: L.LeafletMouseEvent) => changed.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    map.current = m;
    // The container may get its size after the first paint.
    const t = setTimeout(() => m.invalidateSize(), 0);
    return () => {
      clearTimeout(t);
      m.remove();
      map.current = null;
      marker.current = null;
    };
  }, [editable]); // eslint-disable-line react-hooks/exhaustive-deps

  // Move or place the pin.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!pin) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      const mk = L.marker([pin.lat, pin.lng], { icon: pinIcon, draggable: editable, keyboard: false }).addTo(m);
      mk.on('dragend', () => {
        const p = mk.getLatLng();
        changed.current?.({ lat: p.lat, lng: p.lng });
      });
      marker.current = mk;
    } else {
      marker.current.setLatLng([pin.lat, pin.lng]);
    }
    m.setView([pin.lat, pin.lng], Math.max(m.getZoom(), 16));
  }, [pin?.lat, pin?.lng, editable]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={el}
      role="application"
      aria-label={editable ? 'Map. Click to drop a pin, or drag the pin.' : 'Map showing the car’s location'}
      style={{ height, width: '100%', borderRadius: radius.md, overflow: 'hidden', background: colors.surface, zIndex: 0 }}
    />
  );
}
