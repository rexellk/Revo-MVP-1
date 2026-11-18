import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StickyFooter, TopBar } from '../../components/layout';
import { Avatar, Button, Divider, EmptyState, Icon, Label, Row } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import type { InspectionResult } from '../../data/types';
import { fmtLongDate, fmtTime, useStore } from '../../store';
import { colors, fonts, radius, space } from '../../theme';

const RESULT_META: Record<InspectionResult, { label: string; icon: string; color: string }> = {
  ok: { label: 'OK', icon: 'check-circle', color: colors.ink },
  attention: { label: 'Needs attention', icon: 'alert-circle', color: colors.brick },
  not_checked: { label: 'Not checked', icon: 'minus-circle-outline', color: colors.muted },
};

/** The digital repair order: what was done, the inspection, and the final price. */
export default function RepairOrderView() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const job = useStore((s) => s.jobs.find((j) => j.id === jobId));
  const r = useStore((s) => s.revivors.find((x) => x.id === job?.revivorId));
  const role = useStore((s) => s.role);
  const confirmJob = useStore((s) => s.confirmJob);

  if (!job || !r) return null;
  const ro = job.repairOrder;
  const first = r.name.split(' ')[0];

  if (!ro) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <TopBar title="Repair order" back hideSwitch />
        <EmptyState icon="clipboard-text-off-outline" title="No repair order yet" body={`${first} files it when confirming the job.`} />
      </View>
    );
  }

  const attention = ro.inspection.filter((i) => i.result === 'attention');
  const canConfirm = role === 'driver' && job.status === 'awaiting_confirmation' && job.proposedBy === 'revivor';
  const canReview = role === 'driver' && job.status === 'confirmed' && !job.reviewed;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Repair order" subtitle={ro.number} back hideSwitch />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 40 }}>
        <View style={styles.doc}>
          <View style={styles.head}>
            <Row gap={8}>
              <Icon name="clipboard-text-outline" size={18} color={colors.cream} />
              <Text style={styles.headText}>REPAIR ORDER</Text>
            </Row>
            <Text style={styles.headNum}>{job.status === 'confirmed' ? 'CONFIRMED' : 'AWAITING CONFIRMATION'}</Text>
          </View>
          <View style={{ padding: space.lg, gap: 14 }}>
            <Row gap={12}>
              <Avatar initials={r.initials} tone={r.avatarTone} uri={r.photoUri} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{SERVICES[job.service].name}</Text>
                <Text style={styles.fine}>
                  by {r.name} · {job.vehicle}
                </Text>
              </View>
            </Row>
            <Row style={{ justifyContent: 'space-between' }}>
              <Field label="Completed" value={`${fmtLongDate(ro.completedAt)}, ${fmtTime(ro.completedAt)}`} />
              {ro.mileage ? <Field label="Mileage" value={`${ro.mileage.toLocaleString('en-US')} mi`} right /> : null}
            </Row>
            <Divider />
            <View style={{ gap: 4 }}>
              <Label>Work done</Label>
              <Text style={styles.body}>{ro.workDone}</Text>
            </View>
            <View style={{ gap: 4 }}>
              <Label>Parts</Label>
              <Text style={styles.body}>{ro.parts}</Text>
            </View>
            <Divider />
            <View style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Label>Multi-point inspection</Label>
                {attention.length ? <Text style={styles.flag}>{attention.length} need{attention.length === 1 ? 's' : ''} attention</Text> : null}
              </Row>
              {ro.inspection.map((item) => {
                const m = RESULT_META[item.result];
                return (
                  <Row key={item.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                    <Text style={styles.body}>{item.label}</Text>
                    <Row gap={5}>
                      <Icon name={m.icon as never} size={16} color={m.color} />
                      <Text style={[styles.result, { color: m.color }]}>{m.label}</Text>
                    </Row>
                  </Row>
                );
              })}
            </View>
            {ro.notes ? (
              <View style={styles.note}>
                <Icon name="information-outline" size={16} color={colors.ink} />
                <Text style={[styles.body, { flex: 1 }]}>{ro.notes}</Text>
              </View>
            ) : null}
            <Divider />
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={styles.totalLabel}>Final price</Text>
              <Text style={styles.total}>${ro.finalPrice}</Text>
            </Row>
            <Text style={styles.fine}>Pay {first} directly. REVO doesn’t process payments.</Text>
          </View>
        </View>
      </ScrollView>
      {canConfirm || canReview ? (
        <StickyFooter>
          {canConfirm ? (
            <Button title="Confirm job" icon="check" onPress={() => confirmJob(job.id, 'driver')} />
          ) : (
            <Button title={`Review ${first}`} icon="star-outline" onPress={() => router.push(`/review/${job.id}`)} />
          )}
        </StickyFooter>
      ) : null}
    </View>
  );
}

function Field({ label, value, right }: { label: string; value: string; right?: boolean }) {
  return (
    <View style={{ gap: 2, alignItems: right ? 'flex-end' : 'flex-start', flexShrink: 1 }}>
      <Text style={styles.fieldLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  doc: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.white, borderWidth: 2, borderColor: colors.ink },
  head: { backgroundColor: colors.ink, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: 12 },
  headText: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.2, color: colors.cream },
  headNum: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 1, color: colors.mutedOnNavy },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, lineHeight: 18 },
  body: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, lineHeight: 20 },
  flag: { fontFamily: fonts.bold, fontSize: 12, color: colors.brick },
  result: { fontFamily: fonts.semibold, fontSize: 12.5 },
  note: { flexDirection: 'row', gap: 8, backgroundColor: colors.creamDeep, borderRadius: radius.md, padding: space.md },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1, color: colors.muted },
  fieldValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  totalLabel: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  total: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
});
