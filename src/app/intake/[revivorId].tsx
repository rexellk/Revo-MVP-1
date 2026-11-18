import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StickyFooter, TopBar } from '../../components/layout';
import { Avatar, Banner, Button, Chip, Field, Icon, Label, Row } from '../../components/ui';
import { DRIVER, SERVICES, SERVICE_ORDER } from '../../data/mock';
import { useStore } from '../../store';
import { colors, fonts, space } from '../../theme';

const NOT_SURE = 'Not sure, something feels off';
const SYMPTOMS = [
  'Due for an oil change',
  'Squeaking or grinding when braking',
  'A light is out',
  'Slow start or won’t start',
  'Fluid leak under the car',
  'Vibration or pulling',
  'Something else',
];
const LIGHTS = ['None', 'Check engine', 'Oil change reminder', 'Battery', 'Brake', 'Tire pressure'];
const SINCE = ['Today', 'This week', 'A few weeks', 'Not sure'];

/**
 * Guided intake: a few taps before the first message, so the Revivor comes prepared.
 * The driver describes symptoms; nothing here diagnoses the car.
 */
export default function GuidedIntake() {
  const { revivorId } = useLocalSearchParams<{ revivorId: string }>();
  const r = useStore((s) => s.revivors.find((x) => x.id === revivorId));
  const sendIntake = useStore((s) => s.sendIntake);
  const startConversation = useStore((s) => s.startConversation);
  const [need, setNeed] = useState<string | null>(null);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [lights, setLights] = useState<string[]>([]);
  const [since, setSince] = useState<string | null>(null);
  const [note, setNote] = useState('');

  if (!r) return null;
  const first = r.name.split(' ')[0];
  // Every light job is offered here; the note below flags one this Revivor doesn't list.
  const needs = [...SERVICE_ORDER.map((s) => SERVICES[s].short), NOT_SURE];
  const listed = new Set(r.listings.map((l) => SERVICES[l.service].short));
  const notListed = need && need !== NOT_SURE && !listed.has(need);

  const toggle = (list: string[], v: string, setter: (x: string[]) => void) =>
    setter(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // "None" can't be combined with an actual warning light.
  const toggleLight = (v: string) => {
    if (v === 'None') return setLights(lights.includes('None') ? [] : ['None']);
    const next = lights.filter((x) => x !== 'None');
    setLights(next.includes(v) ? next.filter((x) => x !== v) : [...next, v]);
  };

  const send = () => {
    if (!need || !since) return;
    const cid = sendIntake(r.id, {
      need,
      symptoms,
      warningLights: lights.length ? lights : ['None'],
      since,
      note: note.trim() || undefined,
      vehicle: DRIVER.vehicle,
    });
    router.replace(`/chat/${cid}`);
  };

  const skip = () => router.replace(`/chat/${startConversation(r.id)}`);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar
        title="Before you message"
        hideSwitch
        right={
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.xl, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <Row gap={12}>
          <Avatar initials={r.initials} tone={r.avatarTone} uri={r.photoUri} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Tell {first} what’s going on</Text>
            <Text style={styles.fine}>{DRIVER.vehicle} · 4 quick taps</Text>
          </View>
        </Row>

        <Question n={1} label="What do you need?">
          {needs.map((n) => (
            <Chip key={n} label={n} selected={need === n} onPress={() => setNeed(n)} />
          ))}
          {notListed ? (
            <Text style={styles.warn}>
              {first} doesn’t list {need?.toLowerCase()}. You can still ask, or pick a Revivor who offers it.
            </Text>
          ) : null}
        </Question>

        <Question n={2} label="What are you noticing? (pick any)">
          {SYMPTOMS.map((v) => (
            <Chip key={v} label={v} selected={symptoms.includes(v)} onPress={() => toggle(symptoms, v, setSymptoms)} />
          ))}
        </Question>

        <Question n={3} label="Any warning lights on the dashboard?">
          {LIGHTS.map((v) => (
            <Chip key={v} label={v} selected={lights.includes(v)} onPress={() => toggleLight(v)} />
          ))}
        </Question>

        <Question n={4} label="When did it start?">
          {SINCE.map((v) => (
            <Chip key={v} label={v} selected={since === v} onPress={() => setSince(v)} />
          ))}
        </Question>

        <Field label="Anything else? (optional)" placeholder="e.g. Only squeaks in the morning" multiline value={note} onChangeText={setNote} />

        <Banner
          icon="information-outline"
          tone="cream"
          text={`This helps ${first} bring the right parts. It isn’t a diagnosis: ${first} checks the car in person and does a multi-point inspection with the job.`}
        />
      </ScrollView>
      <StickyFooter>
        <Button title={`Send to ${first}`} icon="send" disabled={!need || !since} onPress={send} />
        <Pressable onPress={skip} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12 }}>
          <Text style={styles.skip}>Skip and just message</Text>
        </Pressable>
      </StickyFooter>
    </KeyboardAvoidingView>
  );
}

function Question({ n, label, children }: { n: number; label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Label>
        {n}. {label}
      </Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted },
  skip: { fontFamily: fonts.bold, fontSize: 13, color: colors.brick },
  warn: { width: '100%', fontFamily: fonts.medium, fontSize: 12.5, color: colors.brick, lineHeight: 17 },
});
