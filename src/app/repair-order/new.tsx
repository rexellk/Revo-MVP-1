import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StickyFooter, TopBar } from '../../components/layout';
import { Banner, Button, Card, Chip, Field, Icon, Label, Row } from '../../components/ui';
import { INSPECTION_POINTS, SERVICES, SERVICE_ORDER } from '../../data/mock';
import type { InspectionResult, ServiceId } from '../../data/types';
import { useStore } from '../../store';
import { colors, fonts, radius, space } from '../../theme';

// Starting text so a Revivor only edits the specifics.
const TEMPLATES: Record<ServiceId, { work: string; parts: string }> = {
  oil: { work: 'Drained engine oil and replaced the oil filter. Refilled with fresh oil to the manufacturer spec and checked for leaks.', parts: 'Oil filter, engine oil' },
  brakes: { work: 'Replaced brake pads on the front axle. Inspected rotors and calipers, then test drove to confirm.', parts: 'Front brake pads' },
  battery: { work: 'Tested the old battery, replaced it, cleaned the terminals and confirmed charging.', parts: 'Battery' },
  bulbs: { work: 'Replaced the bulb and tested all exterior lights.', parts: 'Replacement bulb' },
  tires: { work: 'Swapped tires onto the car, torqued lug nuts to spec and set tire pressure.', parts: 'None' },
  fluids: { work: 'Checked and topped off coolant, brake, power steering and washer fluid. Checked for leaks.', parts: 'Coolant, washer fluid' },
};

const RESULTS: { key: InspectionResult; label: string }[] = [
  { key: 'ok', label: 'OK' },
  { key: 'attention', label: 'Needs attention' },
  { key: 'not_checked', label: 'Not checked' },
];

/**
 * The Revivor files a repair order when the job is done: what was done, parts, final price,
 * and a multi-point inspection. Opened from chat ("We did a job") or to confirm a job the driver marked.
 */
export default function NewRepairOrder() {
  const { conversationId, jobId } = useLocalSearchParams<{ conversationId?: string; jobId?: string }>();
  const job = useStore((s) => (jobId ? s.jobs.find((j) => j.id === jobId) : undefined));
  const conv = useStore((s) => s.conversations.find((c) => c.id === (job?.conversationId ?? conversationId)));
  const me = useStore((s) => s.revivors.find((r) => r.id === conv?.revivorId));
  const markJob = useStore((s) => s.markJob);
  const confirmJob = useStore((s) => s.confirmJob);

  const offered = me?.listings.map((l) => l.service) ?? [];
  const services = offered.length ? SERVICE_ORDER.filter((s) => offered.includes(s)) : SERVICE_ORDER;
  const [service, setService] = useState<ServiceId>(job?.service ?? services[0]);
  const days = [0, 1, 2].map((o) => {
    const d = new Date();
    d.setDate(d.getDate() - o);
    return { o, iso: d.toISOString().slice(0, 10), label: o === 0 ? 'Today' : o === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) };
  });
  const [dayOffset, setDayOffset] = useState(0);
  const [workDone, setWorkDone] = useState(TEMPLATES[job?.service ?? services[0]].work);
  const [parts, setParts] = useState(TEMPLATES[job?.service ?? services[0]].parts);
  const [mileage, setMileage] = useState('');
  const listing = me?.listings.find((l) => l.service === service);
  const [finalPrice, setFinalPrice] = useState(listing?.priceMin ? String(listing.priceMin) : '');
  const [notes, setNotes] = useState('');
  const [inspection, setInspection] = useState(INSPECTION_POINTS.map((p) => ({ ...p, result: 'not_checked' as InspectionResult })));

  if (!conv || !me) return null;
  const driverFirst = conv.driverName.split(' ')[0];
  const price = Number(finalPrice);
  const checked = inspection.filter((i) => i.result !== 'not_checked').length;
  const ok = workDone.trim().length >= 10 && parts.trim().length > 0 && price > 0;

  const pickService = (s: ServiceId) => {
    setService(s);
    setWorkDone(TEMPLATES[s].work);
    setParts(TEMPLATES[s].parts);
    const l = me.listings.find((x) => x.service === s);
    if (l?.priceMin) setFinalPrice(String(l.priceMin));
  };
  const setResult = (id: string, result: InspectionResult) => setInspection((xs) => xs.map((x) => (x.id === id ? { ...x, result } : x)));

  const submit = () => {
    const ro = {
      workDone: workDone.trim(),
      parts: parts.trim(),
      mileage: mileage ? Number(mileage) : undefined,
      finalPrice: price,
      inspection,
      notes: notes.trim() || undefined,
    };
    if (job) confirmJob(job.id, 'revivor', ro);
    else markJob(conv.id, 'revivor', service, days[dayOffset].iso, ro);
    router.back();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar
        title="Repair order"
        subtitle={`${conv.driverName} · ${conv.driverVehicle}`}
        hideSwitch
        right={
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {job ? (
          <Card style={{ gap: 4 }}>
            <Text style={styles.title}>{SERVICES[job.service].name}</Text>
            <Text style={styles.fine}>{driverFirst} marked this job. File the repair order to confirm it.</Text>
          </Card>
        ) : (
          <>
            <View style={{ gap: 10 }}>
              <Label>Service</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {services.map((s) => (
                  <Chip key={s} label={SERVICES[s].short} icon={SERVICES[s].icon as never} selected={service === s} onPress={() => pickService(s)} />
                ))}
              </View>
            </View>
            <View style={{ gap: 10 }}>
              <Label>When</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {days.map((d) => (
                  <Chip key={d.o} label={d.label} selected={dayOffset === d.o} onPress={() => setDayOffset(d.o)} />
                ))}
              </View>
            </View>
          </>
        )}

        <Field label="Work done" multiline value={workDone} onChangeText={setWorkDone} />
        <Field label="Parts used" placeholder="e.g. Oil filter, 4.4 qt 0W-20" value={parts} onChangeText={setParts} />
        <Row gap={12} style={{ alignItems: 'flex-start' }}>
          <Field style={{ flex: 1 }} label="Mileage (optional)" placeholder="61240" keyboardType="number-pad" value={mileage} onChangeText={(t) => setMileage(t.replace(/\D/g, '').slice(0, 7))} />
          <Field
            style={{ flex: 1 }}
            label="Final price ($)"
            keyboardType="number-pad"
            value={finalPrice}
            onChangeText={(t) => setFinalPrice(t.replace(/\D/g, '').slice(0, 4))}
            hint={listing ? `Your range: $${listing.priceMin}–$${listing.priceMax}` : undefined}
          />
        </Row>

        <Card style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>Multi-point inspection</Label>
            <Text style={styles.count}>
              {checked}/{inspection.length} checked
            </Text>
          </Row>
          {inspection.map((item, i) => (
            <View key={item.id} style={[styles.point, i > 0 && styles.sep]}>
              <Text style={styles.pointLabel}>{item.label}</Text>
              <Row gap={6}>
                {RESULTS.map((res) => {
                  const on = item.result === res.key;
                  const tone = res.key === 'attention' ? colors.brick : colors.ink;
                  return (
                    <Pressable
                      key={res.key}
                      onPress={() => setResult(item.id, res.key)}
                      style={[styles.res, on && { backgroundColor: tone, borderColor: tone }]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                    >
                      <Text style={[styles.resText, on && { color: colors.cream }]}>{res.label}</Text>
                    </Pressable>
                  );
                })}
              </Row>
            </View>
          ))}
        </Card>

        <Field label="Notes for the driver (optional)" placeholder="e.g. Wiper blades are streaking, worth replacing before winter." multiline value={notes} onChangeText={setNotes} />
        <Banner
          icon="information-outline"
          tone="cream"
          text={`${driverFirst} sees this repair order and ${job ? 'the job is confirmed' : 'confirms the job'}. A confirmed job counts on your profile and unlocks one verified review.`}
        />
      </ScrollView>
      <StickyFooter>
        <Button title={job ? 'File repair order and confirm' : 'File repair order'} icon="clipboard-check-outline" disabled={!ok} onPress={submit} />
      </StickyFooter>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
  count: { fontFamily: fonts.bold, fontSize: 12, color: colors.brick },
  point: { paddingVertical: 10, gap: 8 },
  sep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  pointLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  res: { borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: 10, height: 30, justifyContent: 'center' },
  resText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },
});
