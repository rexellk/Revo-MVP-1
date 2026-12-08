import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { ANN_ARBOR, type LatLng } from '../lib/geo';
import { colors, radius } from '../theme';

export interface PinMapProps {
  pin: LatLng | null;
  /** Leave out for a map that only shows the pin. */
  onChange?: (at: LatLng) => void;
  height?: number;
}

/** iPhone and Android map (Apple Maps / Google Maps through Expo Go). The web version is PinMap.web.tsx. */
export function PinMap({ pin, onChange, height = 220 }: PinMapProps) {
  const map = useRef<MapView>(null);
  const editable = !!onChange;
  useEffect(() => {
    if (pin) map.current?.animateToRegion({ latitude: pin.lat, longitude: pin.lng, latitudeDelta: 0.006, longitudeDelta: 0.006 }, 300);
  }, [pin?.lat, pin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = pin ?? ANN_ARBOR;
  const zoom = pin ? 0.006 : 0.08;
  return (
    <View style={{ height, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface }}>
      <MapView
        ref={map}
        style={{ flex: 1 }}
        initialRegion={{ latitude: start.lat, longitude: start.lng, latitudeDelta: zoom, longitudeDelta: zoom }}
        scrollEnabled={editable}
        zoomEnabled={editable}
        rotateEnabled={false}
        pitchEnabled={false}
        onPress={editable ? (e) => onChange({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude }) : undefined}
        accessibilityLabel={editable ? 'Map. Tap to drop a pin, or drag the pin.' : 'Map showing the car’s location'}
      >
        {pin ? (
          <Marker
            coordinate={{ latitude: pin.lat, longitude: pin.lng }}
            draggable={editable}
            pinColor={colors.brick}
            onDragEnd={editable ? (e) => onChange({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude }) : undefined}
          />
        ) : null}
      </MapView>
    </View>
  );
}
