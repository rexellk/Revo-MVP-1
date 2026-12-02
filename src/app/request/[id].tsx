import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { track } from '../../analytics';
import { StickyFooter, TopBar } from '../../components/layout';
import { FastForward, PreexistingList, ProofPhotos, ReportThread, SignOffCard, TrackRecordStats, useTrackRecord } from '../../components/proof';
import { PaymentCard } from '../../components/payment';
import { carText, WindowLines } from '../../components/requests';
import { Avatar, Button, Card, Divider, EmptyState, Icon, Label, NavyCard, Row, type IconName } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import type { JobPayment, JobRequest } from '../../data/types';
import { confirmAsk, notify } from '../../lib/notify';
import { cancelJob, fetchPayment, syncPayment } from '../../lib/payments';
import { demoAccept, fetchRequest, fmtWindow } from '../../lib/requests';
import { confirmFix, daysLeftToReport, fastForwardReport, fetchJobProof, fmtStamp, rateJob, type JobProof } from '../../lib/trust';
import { useStore } from '../../store';
import { colors, fonts, radius, space } from '../../theme';

const POLL_WAITING_MS = 3000;
const POLL_MS = 6000;
/** DEMO ONLY: if no real Revivor accepts within this time, a seeded Revivor accepts (database function). */
const DEMO_ACCEPT_MS = 6000;

const TITLES: Record<JobRequest['status'], string> = {
  open: 'Finding a mechanic',
  accepted: 'Mechanic confirmed',
  in_progress: 'Job in progress',
  completed: 'Job done',
  cancelled: 'Job request',
};

/** Driver: one job, from "Waiting for a mechanic" to "Job done" with photo proof and problem reports. */
export default function RequestStatus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const revivors = useStore((s) => s.revivors);
  const [req, setReq] = useState<JobRequest | null>(null);
  const [proof, setProof] = useState<JobProof>({ photos: [], report: null });
  const [payment, setPayment] = useState<JobPayment | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetchRequest(id);
      if (!r) return setMissing(true);
      setReq(r);
      if (r.status !== 'open') {
        const [p, pay] = await Promise.all([fetchJobProof(id), fetchPayment(id)]);
        setProof(p);
        // Back from Stripe Checkout (or still on it): ask the server whether the card is held yet.
        setPayment(pay?.status === 'pending' ? ((await syncPayment(id).catch(() => null)) ?? pay) : pay);
      }
    } catch {
      // Keep showing the last state; the next poll retries.
    }
  }, [id]);

  const waiting = req?.status === 'open';
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, waiting ? POLL_WAITING_MS : POLL_MS);
      return () => clearInterval(t);
    }, [load, waiting]),
  );

  // DEMO ONLY: a seeded Revivor accepts if nobody real has.
  const openSince = req?.status === 'open' ? req.createdAt : null;
  useEffect(() => {
    if (!openSince) return;
    const wait = Math.max(1500, DEMO_ACCEPT_MS - (Date.now() - new Date(openSince).getTime()));
    const t = setTimeout(() => demoAccept(id).then(load).catch(() => {}), wait);
    return () => clearTimeout(t);
  }, [openSince, id, load]);

  const record = useTrackRecord({ userId: req?.acceptedBy });

  const run = async (key: string, fn: () => Promise<unknown>, failTitle: string) => {
    setBusy(key);
    try {
      await fn();
      await load();
    } catch (e) {
      notify(failTitle, e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  const done = () => {
    router.back();
    requestAnimationFrame(() => router.navigate('/driver/jobs'));
  };

  if (missing) {
    return (
      <View style={styles.screen}>
        <TopBar title="Job request" back hideSwitch />
        <EmptyState icon="clipboard-remove-outline" title="Request not found" body="It may have been cancelled." />
      </View>
    );
  }
  if (!req) {
    return (
      <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.brick} />
      </View>
    );
  }

  const s = SERVICES[req.service];
  const name = req.acceptedName ?? 'Your Revivor';
  const first = name.split(' ')[0];
  // DEMO: the seeded accounts share names with the sample profiles, which have the full profile screen.
  const profile = revivors.find((x) => x.name === req.acceptedName);
  const { report, photos } = proof;
  const canReport = req.status === 'completed' && !report && !!req.completedAt && daysLeftToReport(req.completedAt) > 0;

  return (
    <View style={styles.screen}>
      <TopBar title={TITLES[req.status]} back hideSwitch />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 40 }}>
        {waiting ? (
          <Card style={{ alignItems: 'center', gap: 12, paddingVertical: space.xxl }}>
            <ActivityIndicator size="large" color={colors.brick} />
            <Text style={styles.bigTitle}>WAITING FOR A MECHANIC</Text>
            <Text style={[styles.fine, { textAlign: 'center' }]}>
              Verified Revivors near {req.location} can see your job. The first to accept arrives within your window.
            </Text>
          </Card>
        ) : req.status === 'cancelled' ? (
          <Card style={{ alignItems: 'center', gap: 8, paddingVertical: space.xl }}>
            <Icon name="close-circle-outline" size={32} color={colors.muted} />
            <Text style={styles.bigTitle}>JOB CANCELLED</Text>
            <Text style={[styles.fine, { textAlign: 'center' }]}>You cancelled before the job was done.</Text>
          </Card>
        ) : (
          <NavyCard style={{ alignItems: 'center', gap: 12, paddingVertical: space.xxl }}>
            <View style={styles.badge}>
              <Icon name={req.status === 'in_progress' ? 'wrench' : 'check-bold'} size={22} color={colors.brick} />
            </View>
            <Text style={[styles.bigTitle, { color: colors.cream }]}>
              {req.status === 'accepted' ? 'YOUR MECHANIC IS CONFIRMED' : req.status === 'in_progress' ? 'WORK IN PROGRESS' : 'JOB DONE'}
            </Text>
            <Avatar initials={first.slice(0, 1)} tone={colors.brick} uri={req.acceptedPhotoUrl ?? undefined} size={96} ring />
            <Text style={styles.name}>{name}</Text>
            <View style={styles.arrive}>
              <Icon name="clock-outline" size={16} color={colors.ink} />
              <Text style={styles.arriveText}>
                {req.status === 'accepted' && req.acceptedWindow
                  ? `Arriving between ${fmtWindow(req.acceptedWindow)}`
                  : req.status === 'in_progress' && req.startedAt
                    ? `Started ${fmtStamp(req.startedAt)}`
                    : req.completedAt
                      ? `Finished ${fmtStamp(req.completedAt)}`
                      : ''}
              </Text>
            </View>
            {record ? (
              <View style={styles.record}>
                <TrackRecordStats record={record} onNavy />
              </View>
            ) : null}
          </NavyCard>
        )}

        {!waiting ? <PaymentCard job={req} payment={payment} role="driver" onChanged={load} /> : null}

        {req.status === 'accepted' ? (
          <>
            <SignOffCard job={req} onSaved={load} />
            <Card style={{ gap: 4 }}>
              <Label>Checked by the REVO team</Label>
              <Check icon="card-account-details-outline" title="ID verified" detail="Government ID matched to a selfie" />
              <Check icon="certificate-outline" title="ASE certified" detail="ASE certificate reviewed by the REVO team" />
              {record?.stateCertified ? <Check icon="card-bulleted-outline" title="Michigan certified mechanic" detail="State certification on file" /> : null}
            </Card>
          </>
        ) : null}

        {req.status === 'in_progress' ? (
          <Card style={{ gap: 12 }}>
            <Label>Photo proof so far</Label>
            <ProofPhotos photos={photos} service={req.service} kinds={['before']} />
            <Text style={styles.fine}>{first} adds the after photos before finishing. You’ll see them all here.</Text>
          </Card>
        ) : null}

        {req.status === 'completed' ? (
          <>
            {report ? (
              <ReportThread report={report} photos={photos} mechanicName={name}>
                {report.status === 'responded' ? (
                  <View style={{ gap: 8 }}>
                    <Button
                      title="It’s fixed"
                      icon="check"
                      loading={busy === 'fixed'}
                      disabled={!!busy}
                      onPress={() => run('fixed', () => confirmFix(report.id, true), 'Could not confirm')}
                    />
                    <Button
                      title="Still not fixed"
                      variant="outline"
                      loading={busy === 'notfixed'}
                      disabled={!!busy}
                      onPress={async () => {
                        const ok = await confirmAsk('Mark as not fixed?', `This report becomes unresolved and shows on ${first}’s public record.`, 'Not fixed');
                        if (ok) run('notfixed', () => confirmFix(report.id, false), 'Could not update');
                      }}
                    />
                  </View>
                ) : null}
                {report.status === 'reported' ? <FastForward busy={busy === 'ff'} onPress={() => run('ff', () => fastForwardReport(report.id), 'Could not fast-forward')} /> : null}
              </ReportThread>
            ) : null}

            <Card style={{ gap: 12 }}>
              <Label>Photo proof</Label>
              <ProofPhotos photos={photos} service={req.service} />
              <Text style={styles.fine}>Timestamped by REVO. Only you and {first} can see these.</Text>
            </Card>

            <Card style={{ gap: 10 }}>
              <Label>{req.rating ? 'Your rating' : `Rate ${first}`}</Label>
              <Row gap={6}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    hitSlop={6}
                    disabled={!!busy}
                    onPress={() => run('rate', () => rateJob(req.id, n).then(() => track('job_rated', { stars: n })), 'Could not save your rating')}
                    accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`}
                  >
                    <Icon name={(req.rating ?? 0) >= n ? 'star' : 'star-outline'} size={32} color={colors.brick} />
                  </Pressable>
                ))}
              </Row>
              <Text style={styles.fine}>Counts toward {first}’s average rating on REVO.</Text>
            </Card>

            {canReport ? (
              <Card style={{ gap: 10 }}>
                <Label>Something wrong after the job?</Label>
                <Text style={styles.body}>
                  Report it to {first} first. They get 48 hours to make it right. You have {daysLeftToReport(req.completedAt!)} day
                  {daysLeftToReport(req.completedAt!) === 1 ? '' : 's'} left to report.
                </Text>
                <Button title="Report a problem" variant="outline" icon="flag-outline" onPress={() => router.push({ pathname: '/report/[jobId]', params: { jobId: req.id } })} />
              </Card>
            ) : null}
          </>
        ) : null}

        {req.status === 'in_progress' && req.preexisting ? (
          <Card style={{ gap: 10 }}>
            <Label>Before the job, you said</Label>
            <PreexistingList p={req.preexisting} />
          </Card>
        ) : null}

        <Card style={{ gap: 12 }}>
          <Label>Your job</Label>
          <Row gap={10}>
            <Icon name={s.icon as never} size={22} color={colors.brick} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{s.name}</Text>
              <Text style={styles.fine}>{carText(req)}</Text>
            </View>
          </Row>
          <Divider />
          <Row gap={8}>
            <Icon name="map-marker-outline" size={16} color={colors.muted} />
            <Text style={styles.body}>
              {req.location}
              {req.locationNote ? ` · ${req.locationNote}` : ''}
            </Text>
          </Row>
          {waiting ? <WindowLines windows={req.windows} /> : null}
        </Card>

        {req.status === 'accepted' || req.status === 'in_progress' ? (
          <Button
            title="Cancel job"
            variant="ghost"
            loading={busy === 'cancel'}
            disabled={!!busy}
            onPress={async () => {
              const held = payment?.status === 'held';
              const ok = await confirmAsk(
                'Cancel this job?',
                held ? 'The hold on your card is released. You won’t be charged.' : `${first} will be told the job is off.`,
                'Cancel job',
                'Keep it',
              );
              if (ok) run('cancel', () => cancelJob(req.id).then(() => track('job_cancelled', { held })), 'Could not cancel');
            }}
          />
        ) : null}

        <Pressable onPress={() => router.push('/fair')} style={styles.fair} accessibilityRole="button">
          <Icon name="scale-balance" size={18} color={colors.ink} />
          <Text style={styles.fairText}>How REVO keeps it fair</Text>
          <Icon name="chevron-right" size={18} color={colors.muted} />
        </Pressable>
      </ScrollView>
      <StickyFooter>
        {!waiting && req.status !== 'cancelled' && profile ? (
          <Button
            title={`View ${first}'s profile`}
            variant="outline"
            icon="account-outline"
            style={{ marginBottom: 10 }}
            onPress={() => router.push(`/revivors/${profile.id}`)}
          />
        ) : null}
        <Button title="Done" variant={waiting ? 'outline' : 'primary'} onPress={done} />
      </StickyFooter>
    </View>
  );
}

function Check({ icon, title, detail }: { icon: IconName; title: string; detail: string }) {
  return (
    <Row gap={12} style={{ paddingVertical: 8 }}>
      <Icon name={icon} size={22} color={colors.ink} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.fine}>{detail}</Text>
      </View>
      <Icon name="check-circle" size={20} color={colors.ink} />
    </Row>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  bigTitle: { fontFamily: fonts.display, fontSize: 16, color: colors.ink, textAlign: 'center', letterSpacing: 0.5 },
  badge: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cream, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.cream },
  arrive: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.cream, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  arriveText: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.ink },
  record: { alignSelf: 'stretch', marginTop: 8, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineOnNavy },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  body: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, lineHeight: 18 },
  fair: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.creamDeep, borderRadius: radius.md, paddingHorizontal: space.md, height: 48 },
  fairText: { flex: 1, fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
});
