import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { track } from '../../analytics';
import { StickyFooter, ToastHost, TopBar } from '../../components/layout';
import { LocationPicker } from '../../components/LocationPicker';
import { Button, Chip, Field, Icon, Label, Row } from '../../components/ui';
import { DRIVER, MAKES, MAKE_ORDER, SERVICES, SERVICE_ORDER } from '../../data/mock';
import type { MakeId, ServiceId, TimeWindow } from '../../data/types';
import { ANN_ARBOR, milesBetween, type Place } from '../../lib/geo';
import { fetchMyName, shortName } from '../../lib/me';
import { errText, notify } from '../../lib/notify';
import { postRequest } from '../../lib/requests';
import { useStore } from '../../store';
import { colors, fonts, space } from '../../theme';

const MAX_WINDOWS = 5;
const BLOCKS: [number, number][] = [
  [8, 12],
  [12, 17],
  [17, 21],
];
const hour = (h: number) => `${h % 12 || 12}`;

function at(dayOffset: number, h: number) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, 0, 0, 0);
  return d;
}

interface Slot {
  window: TimeWindow;
  label: string;
}

/** Simple choices for the next few days. Today's start at the next full hour. */
function makeDays(): { label: string; slots: Slot[] }[] {
  const next = new Date().getHours() + 1;
  return [0, 1, 2, 3]
    .map((o) => ({
      label: o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : at(o, 12).toLocaleDateString('en-US', { weekday: 'long' }),
      slots: BLOCKS.map(([a, b]) => [o === 0 ? Math.max(a, next) : a, b])
        .filter(([a, b]) => b - a >= 2)
        .map(([a, b]) => ({
          window: { start: at(o, a).toISOString(), end: at(o, b).toISOString() },
          label: `${hour(a)}${a < 12 && b >= 12 ? ' AM' : ''} to ${hour(b)} ${b < 12 ? 'AM' : 'PM'}`,
        })),
    }))
    .filter((d) => d.slots.length);
}

/** Driver: what, where, when. One screen. */
export default function PostJob() {
  const name = useStore((s) => s.myName);
  const [days] = useState(makeDays);
  const [make, setMake] = useState<MakeId>(DRIVER.make);
  const [model, setModel] = useState(DRIVER.model);
  const [year, setYear] = useState(String(DRIVER.year));
  const [plate, setPlate] = useState(DRIVER.plate);
  const [editCar, setEditCar] = useState(false);
  const [service, setService] = useState<ServiceId | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [note, setNote] = useState('');
  const [windows, setWindows] = useState<TimeWindow[]>(() => [days[0].slots[0].window]);
  const [posting, setPosting] = useState(false);

  const yearNum = Number(year);
  const yearOk = /^\d{4}$/.test(year) && yearNum >= 1980 && yearNum <= new Date().getFullYear() + 1;
  const missing = !service ? 'Choose a service' : !place ? 'Set where your car is' : !windows.length ? 'Choose a time' : !model.trim() || !yearOk ? 'Check your car details' : null;

  const toggle = (w: TimeWindow) => {
    if (windows.some((x) => x.start === w.start)) setWindows(windows.filter((x) => x.start !== w.start));
    else if (windows.length >= MAX_WINDOWS) notify('Pick up to 5 times');
    else setWindows([...windows, w].sort((a, b) => a.start.localeCompare(b.start)));
  };

  const post = async () => {
    if (missing || !service || !place || posting) return;
    setPosting(true);
    try {
      const id = await postRequest({
        driverName: shortName(name ?? (await fetchMyName()) ?? 'Driver'),
        carMake: make,
        carModel: model.trim(),
        carYear: yearNum,
        carPlate: plate.trim() || null,
        service,
        location: place.area,
        locationNote: note.trim() || null,
        address: place.address,
        lat: place.lat,
        lng: place.lng,
        distanceMiles: Math.max(0.1, Math.round(milesBetween(place, ANN_ARBOR) * 10) / 10),
        windows,
      });
      track('request_posted', { service, windows: windows.length });
      router.replace({ pathname: '/request/[id]', params: { id } });
    } catch (e) {
      notify('Your job didn’t post', errText(e));
      setPosting(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title="Post a job" close />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xxl, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Row gap={10}>
          <Icon name="car-outline" size={24} />
          <Text style={styles.car}>
            {year} {MAKES[make].short} {model}
            {plate.trim() ? <Text style={styles.plate}>  {plate.trim()}</Text> : null}
          </Text>
          <Pressable onPress={() => setEditCar(!editCar)} hitSlop={16} accessibilityRole="button">
            <Text style={styles.link}>{editCar ? 'Done' : 'Change'}</Text>
          </Pressable>
        </Row>
        {editCar ? (
          <View style={{ gap: 12 }}>
            <View style={styles.wrap}>
              {MAKE_ORDER.map((m) => (
                <Chip key={m} label={MAKES[m].short} selected={make === m} onPress={() => setMake(m)} />
              ))}
            </View>
            <Row gap={10} style={{ alignItems: 'flex-start' }}>
              <Field label="Model" placeholder="Civic" value={model} onChangeText={setModel} style={{ flex: 2 }} />
              <Field label="Year" placeholder="2017" keyboardType="number-pad" maxLength={4} value={year} onChangeText={(t) => setYear(t.replace(/\D/g, ''))} style={{ flex: 1 }} />
            </Row>
            <Field
              label="License plate (optional)"
              placeholder="ABC 1234"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={10}
              value={plate}
              onChangeText={(t) => setPlate(t.toUpperCase().replace(/[^A-Z0-9 -]/g, ''))}
              hint="Helps your mechanic find the right car."
            />
          </View>
        ) : null}

        <Section label="What does your car need?">
          <View style={styles.wrap}>
            {SERVICE_ORDER.map((s) => (
              <Chip key={s} label={SERVICES[s].name} icon={SERVICES[s].icon as never} selected={service === s} onPress={() => setService(s)} />
            ))}
          </View>
        </Section>

        <Section label="Where is it?">
          <LocationPicker value={place} onChange={setPlace} />
          <Field placeholder="Parking spot or details (optional)" value={note} onChangeText={setNote} />
        </Section>

        <Section label="When is it free? Pick any that work.">
          {days.map((d) => (
            <View key={d.label} style={{ gap: 8 }}>
              <Text style={styles.day}>{d.label}</Text>
              <View style={styles.wrap}>
                {d.slots.map((s) => (
                  <Chip key={s.window.start} label={s.label} selected={windows.some((w) => w.start === s.window.start)} onPress={() => toggle(s.window)} />
                ))}
              </View>
            </View>
          ))}
        </Section>
      </ScrollView>
      <StickyFooter>
        <Button title={missing ?? 'Post a job'} disabled={!!missing} loading={posting} onPress={post} />
      </StickyFooter>
      <ToastHost />
    </KeyboardAvoidingView>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <Label style={{ fontSize: 17 }}>{label}</Label>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  car: { flex: 1, fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  link: { fontFamily: fonts.bold, fontSize: 15, color: colors.brick },
  plate: { fontFamily: fonts.semibold, fontSize: 15, color: colors.muted },
  day: { fontFamily: fonts.medium, fontSize: 14, color: colors.muted },
});
