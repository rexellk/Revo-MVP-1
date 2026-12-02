import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { track } from '../../analytics';
import { StickyFooter, TopBar } from '../../components/layout';
import { Banner, Button, Chip, Field, Icon, Label, Row } from '../../components/ui';
import { AREAS, DRIVER, MAKES, MAKE_ORDER, SERVICES, SERVICE_ORDER } from '../../data/mock';
import type { MakeId, ServiceId, TimeWindow } from '../../data/types';
import { notify } from '../../lib/notify';
import { fmtWindow, postRequest } from '../../lib/requests';
import { colors, fonts, radius, space } from '../../theme';

const FIRST_HOUR = 7;
const LAST_HOUR = 21; // latest end time, 9 PM
const MAX_WINDOWS = 5;

const hourText = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;

function at(dayOffset: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

/** First hour a window can start on a given day (today: the next full hour). */
function firstStart(dayOffset: number) {
  return dayOffset === 0 ? Math.max(FIRST_HOUR, new Date().getHours() + 1) : FIRST_HOUR;
}

const DAYS = [0, 1, 2, 3, 4]
  .filter((o) => firstStart(o) < LAST_HOUR)
  .map((o) => ({ o, label: o === 0 ? 'Today' : o === 1 ? 'Tomorrow' : `${at(o, 12).toLocaleDateString('en-US', { weekday: 'short' })} ${at(o, 12).getDate()}` }));

function defaultWindow(dayOffset: number): { from: number; to: number } {
  const from = Math.min(Math.max(firstStart(dayOffset), 9), LAST_HOUR - 1);
  return { from, to: Math.min(from + 4, LAST_HOUR) };
}

const toWindow = (day: number, from: number, to: number): TimeWindow => ({ start: at(day, from).toISOString(), end: at(day, to).toISOString() });

/**
 * MVP3: the driver posts a routine job once, with when the car is available.
 * Verified Revivors see it on their job board; the first to accept gets it.
 */
export default function PostJob() {
  const [make, setMake] = useState<MakeId>(DRIVER.make);
  const [model, setModel] = useState(DRIVER.model);
  const [year, setYear] = useState(String(DRIVER.year));
  const [service, setService] = useState<ServiceId | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [day, setDay] = useState(DAYS[0].o);
  const [from, setFrom] = useState(defaultWindow(DAYS[0].o).from);
  const [to, setTo] = useState(defaultWindow(DAYS[0].o).to);
  const [windows, setWindows] = useState<TimeWindow[]>(() => {
    const w = defaultWindow(DAYS[0].o);
    return [toWindow(DAYS[0].o, w.from, w.to)];
  });
  const [posting, setPosting] = useState(false);

  const yearNum = Number(year);
  const yearOk = /^\d{4}$/.test(year) && yearNum >= 1980 && yearNum <= new Date().getFullYear() + 1;
  const ready = !!service && !!area && model.trim().length > 0 && yearOk && windows.length > 0;

  const pickDay = (o: number) => {
    setDay(o);
    const w = defaultWindow(o);
    setFrom(w.from);
    setTo(w.to);
  };
  const pickFrom = (h: number) => {
    setFrom(h);
    if (to <= h) setTo(Math.min(h + 4, LAST_HOUR));
  };

  const candidate = toWindow(day, from, to);
  const duplicate = windows.some((w) => w.start === candidate.start && w.end === candidate.end);
  const addWindow = () => {
    if (duplicate || windows.length >= MAX_WINDOWS) return;
    setWindows([...windows, candidate].sort((a, b) => a.start.localeCompare(b.start)));
  };

  const post = async () => {
    if (!ready || !service || !area) return;
    setPosting(true);
    try {
      const id = await postRequest({
        driverName: `${DRIVER.firstName} ${DRIVER.name.split(' ')[1]?.[0] ?? ''}.`,
        carMake: make,
        carModel: model.trim(),
        carYear: yearNum,
        service,
        location: area,
        locationNote: note.trim() || null,
        distanceMiles: AREAS.find((a) => a.label === area)?.miles ?? 2,
        windows,
      });
      track('request_posted', { service, windows: windows.length });
      router.replace({ pathname: '/request/[id]', params: { id } });
    } catch (e) {
      notify('Could not post your job', e instanceof Error ? e.message : 'Check your connection and try again.');
    } finally {
      setPosting(false);
    }
  };

  const fromHours = Array.from({ length: LAST_HOUR - firstStart(day) }, (_, i) => firstStart(day) + i);
  const toHours = Array.from({ length: LAST_HOUR - from }, (_, i) => from + 1 + i);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar
        title="Post a job"
        subtitle="One post. The first verified Revivor to accept comes to you."
        hideSwitch
        right={
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Section n={1} label="Your car">
          <View style={styles.wrap}>
            {MAKE_ORDER.map((m) => (
              <Chip key={m} label={MAKES[m].short} selected={make === m} onPress={() => setMake(m)} />
            ))}
          </View>
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <Field label="Model" placeholder="Civic" value={model} onChangeText={setModel} style={{ flex: 2 }} />
            <Field label="Year" placeholder="2017" keyboardType="number-pad" maxLength={4} value={year} onChangeText={(t) => setYear(t.replace(/\D/g, ''))} style={{ flex: 1 }} />
          </Row>
        </Section>

        <Section n={2} label="What do you need?">
          <View style={styles.wrap}>
            {SERVICE_ORDER.map((s) => (
              <Chip key={s} label={SERVICES[s].short} icon={SERVICES[s].icon as never} selected={service === s} onPress={() => setService(s)} />
            ))}
          </View>
        </Section>

        <Section n={3} label="Where’s the car?">
          <View style={styles.wrap}>
            {AREAS.map((a) => (
              <Chip key={a.label} label={a.label.replace(', Ann Arbor', '')} selected={area === a.label} onPress={() => setArea(a.label)} />
            ))}
          </View>
          <Field placeholder="Details for the Revivor (optional), e.g. driveway, blue house" value={note} onChangeText={setNote} />
        </Section>

        <Section n={4} label="When is the car available?">
          {windows.map((w) => (
            <Row key={w.start + w.end} style={styles.windowRow}>
              <Icon name="clock-outline" size={16} />
              <Text style={styles.windowText}>{fmtWindow(w)}</Text>
              <Pressable onPress={() => setWindows(windows.filter((x) => x !== w))} hitSlop={10} accessibilityLabel={`Remove ${fmtWindow(w)}`}>
                <Icon name="close" size={18} color={colors.muted} />
              </Pressable>
            </Row>
          ))}
          {!windows.length ? <Text style={styles.warn}>Add at least one window.</Text> : null}

          <View style={styles.builder}>
            <Text style={styles.builderTitle}>{windows.length ? 'Add another window' : 'Add a window'}</Text>
            <ChipScroll>
              {DAYS.map((d) => (
                <Chip key={d.o} label={d.label} selected={day === d.o} onPress={() => pickDay(d.o)} />
              ))}
            </ChipScroll>
            <Text style={styles.kicker}>FROM</Text>
            <ChipScroll>
              {fromHours.map((h) => (
                <Chip key={h} label={hourText(h)} selected={from === h} onPress={() => pickFrom(h)} />
              ))}
            </ChipScroll>
            <Text style={styles.kicker}>TO</Text>
            <ChipScroll>
              {toHours.map((h) => (
                <Chip key={h} label={hourText(h)} selected={to === h} onPress={() => setTo(h)} />
              ))}
            </ChipScroll>
            <Button
              title={duplicate ? 'Already added' : `Add ${fmtWindow(candidate)}`}
              variant="outline"
              icon="plus"
              small
              disabled={duplicate || windows.length >= MAX_WINDOWS}
              onPress={addWindow}
            />
          </View>
        </Section>

        <Banner
          icon="information-outline"
          tone="cream"
          text="Revivors don’t pick a time. Accepting means they’ll arrive within one of your windows. Your card is held and only charged when you confirm the job."
        />
        <Pressable onPress={() => router.push('/fair')} hitSlop={8} style={styles.fair} accessibilityRole="button">
          <Icon name="scale-balance" size={16} color={colors.brick} />
          <Text style={styles.fairText}>HOW REVO KEEPS IT FAIR</Text>
        </Pressable>
      </ScrollView>
      <StickyFooter>
        <Button title="Post job" icon="send" disabled={!ready} loading={posting} onPress={post} />
      </StickyFooter>
    </KeyboardAvoidingView>
  );
}

function Section({ n, label, children }: { n: number; label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Label>
        {n}. {label}
      </Label>
      {children}
    </View>
  );
}

function ChipScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  windowRow: { backgroundColor: colors.creamDeep, borderRadius: radius.md, paddingHorizontal: space.md, height: 44 },
  windowText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  builder: { borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.lg, padding: space.md, gap: 10 },
  builderTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  kicker: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 1, color: colors.muted },
  warn: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.brick },
  fair: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: -space.md },
  fairText: { fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 0.8, color: colors.brick },
});
