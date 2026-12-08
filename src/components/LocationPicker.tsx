import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { errText } from '../lib/notify';
import { placeAt, searchPlaces, type LatLng, type Place } from '../lib/geo';
import { colors, fonts, radius, space } from '../theme';
import { PinMap } from './PinMap';
import { Field, Icon, Row } from './ui';

const DEBOUNCE_MS = 350;

/** Search an address, then fine-tune with the pin. */
export function LocationPicker({ value, onChange }: { value: Place | null; onChange: (p: Place | null) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const lookup = useRef(0);

  // Search as the driver types, after a short pause.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3 || q === value?.address) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const found = await searchPlaces(q, ctrl.signal);
        setResults(found);
        setError(found.length ? null : 'No matches near Ann Arbor. Try a street name, or tap the map.');
      } catch (e) {
        if (!ctrl.signal.aborted) setError(errText(e, 'Search isn’t working right now. Tap the map to drop a pin.'));
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, value?.address]);

  const pick = (p: Place) => {
    onChange(p);
    setQuery(p.address);
    setResults([]);
    setError(null);
  };

  // Dropped or dragged pin: keep it right away, then fill in the address.
  const moved = async (at: LatLng) => {
    const id = ++lookup.current;
    onChange({ ...at, address: value?.address ?? 'Pinned spot', area: value?.area ?? 'Ann Arbor' });
    setResults([]);
    setLocating(true);
    const p = await placeAt(at);
    if (id !== lookup.current) return; // a newer pin won
    setLocating(false);
    onChange(p);
    setQuery(p.address);
  };

  return (
    <View style={{ gap: 10 }}>
      <Field
        placeholder="Search an address"
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          if (t.trim().length < 3) setResults([]);
        }}
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search an address"
      />
      {searching ? <ActivityIndicator color={colors.brick} accessibilityLabel="Searching" /> : null}
      {results.length ? (
        <View style={styles.results}>
          {results.map((r, i) => (
            <Pressable
              key={`${r.address}-${i}`}
              onPress={() => pick(r)}
              style={({ pressed }) => [styles.result, i > 0 && styles.sep, pressed && { backgroundColor: colors.creamSoft }]}
              accessibilityRole="button"
            >
              <Icon name="map-marker-outline" size={20} color={colors.brick} />
              <View style={{ flex: 1 }}>
                <Text style={styles.addr}>{r.address}</Text>
                <Text style={styles.area}>{r.area}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
      {error && !results.length ? <Text style={styles.hint}>{error}</Text> : null}

      <PinMap pin={value} onChange={moved} />

      <Row gap={8} style={{ alignItems: 'flex-start' }}>
        <Icon name={value ? 'map-marker-check' : 'gesture-tap'} size={18} color={value ? colors.brick : colors.muted} />
        <Text style={[styles.hint, value && styles.picked]}>
          {value ? (locating ? 'Finding the address…' : value.address) : 'Search, or tap the map to drop a pin.'}
        </Text>
      </Row>
      {value && !locating ? <Text style={styles.hint}>Drag the pin to the exact spot.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  results: { borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.white },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space.md, paddingVertical: 10, minHeight: 52 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  addr: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  area: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  hint: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.muted },
  picked: { fontFamily: fonts.semibold, color: colors.ink },
});
