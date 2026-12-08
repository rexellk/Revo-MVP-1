import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { track } from '../../analytics';
import { ErrorCard, Missing, Skeleton, StickyFooter, TopBar } from '../../components/layout';
import { FastForward, PreexistingList, ProofPhotos, ReportThread, SignOffCard, TrackRecordStats, useTrackRecord } from '../../components/proof';
import { canConfirm, needsCard, PaymentCard } from '../../components/payment';
import { carText, WindowLines } from '../../components/requests';
import { Avatar, Button, Card, Icon, Label, NavyCard, Row } from '../../components/ui';
import { JobSteps } from '../../components/status';
import { Success, type SuccessMessage } from '../../components/success';
import { SERVICES } from '../../data/mock';
import type { JobPayment, JobRequest } from '../../data/types';
import { confirmAsk, errText, notify, toast } from '../../lib/notify';
import { cancelJob, confirmJobPayment, fetchPayment, fmtMoney, holdPayment, syncPayment } from '../../lib/payments';
import { cancelRequest, demoAccept, fetchRequest, fmtWindow } from '../../lib/requests';
import { confirmFix, daysLeftToReport, fastForwardReport, fetchJobProof, fmtStamp, rateJob, type JobProof } from '../../lib/trust';
import { goBack } from '../../lib/nav';
import { useStore } from '../../store';
import { colors, fonts, space } from '../../theme';

const POLL_WAITING_MS = 3000;
const POLL_MS = 6000;
/** DEMO ONLY: if no real Revivor accepts within this time, a seeded Revivor accepts (database function). */
const DEMO_ACCEPT_MS = 6000;

/** How long to wait for Stripe to report the card after the driver comes back. */
const CHECK_MS = 1500;
const CHECK_LIMIT_MS = 20000;
/** Jobs whose card already got its checkmark, so it never plays twice. */
const celebrated = new Set<string>();

/** Driver: one job, from "Waiting for a mechanic" to "Job done" with photo proof and problem reports. */
export default function RequestStatus() {
  const { id, payment: returnFlag } = useLocalSearchParams<{ id: string; payment?: string }>();
  const revivors = useStore((s) => s.revivors);
  const [req, setReq] = useState<JobRequest | null>(null);
  const [proof, setProof] = useState<JobProof>({ photos: [], report: null });
  const [payment, setPayment] = useState<JobPayment | null>(null);
  const [success, setSuccess] = useState<SuccessMessage | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const lastStatus = useRef<JobPayment['status'] | null>(null);
  // Stripe sends the driver back with ?payment=done.
  const returned = returnFlag === 'done';
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const demo = useStore((x) => x.demoTools);

  const load = useCallback(async () => {
    try {
      const r = await fetchRequest(id);
      if (!r) return setMissing(true);
      setReq(r);
      setError(null);
      if (r.status !== 'open') {
        const [p, pay] = await Promise.all([fetchJobProof(id), fetchPayment(id)]);
        setProof(p);
        // Back from Stripe Checkout (or still on it): ask the server whether the card is held yet.
        const now = pay?.status === 'pending' ? ((await syncPayment(id).catch(() => null)) ?? pay) : pay;
        setPayment(now);
        if (now?.status === 'held' && !celebrated.has(id) && (returned || lastStatus.current === 'pending')) {
          celebrated.add(id);
          setSuccess({ title: 'You’re all set', body: `${fmtMoney(now.amountCents)} is held until you confirm the job.` });
        }
        // Done with the flag: a refresh shouldn't look like another return from Stripe.
        if (returned && now && now.status !== 'pending') router.setParams({ payment: undefined });
        lastStatus.current = now?.status ?? null;
      }
    } catch (e) {
      setError(errText(e));
    }
  }, [id, returned]);

  const checking = returned && !gaveUp && (!payment || payment.status === 'pending');
  const waiting = req?.status === 'open';
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, checking ? CHECK_MS : waiting ? POLL_WAITING_MS : POLL_MS);
      return () => clearInterval(t);
    }, [load, waiting, checking]),
  );

  // Don't wait on Stripe forever: bring the button back so the driver can try again.
  useEffect(() => {
    if (!checking) return;
    const t = setTimeout(() => {
      setGaveUp(true);
      notify('We couldn’t confirm your card yet', 'Try again in a moment.');
    }, CHECK_LIMIT_MS);
    return () => clearTimeout(t);
  }, [checking]);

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
      notify(failTitle, errText(e));
    } finally {
      setBusy(null);
    }
  };

  if (missing) {
    return <Missing title="Job not found" body="It may have been cancelled. Your other jobs are in Jobs." />;
  }
  if (!req) {
    return (
      <View style={styles.screen}>
        <TopBar title="Your job" back />
        <View style={{ padding: space.lg, gap: space.lg }}>{error ? <ErrorCard text={error} onRetry={load} /> : <Skeleton count={3} />}</View>
      </View>
    );
  }

  const s = SERVICES[req.service];
  const name = req.acceptedName ?? 'Your mechanic';
  const first = name.split(' ')[0];
  // DEMO: the seeded accounts share names with the sample profiles, which have the full profile screen.
  const profile = revivors.find((x) => x.name === req.acceptedName);
  const { report, photos } = proof;
  const canReport = req.status === 'completed' && !report && !!req.completedAt && daysLeftToReport(req.completedAt) > 0;

  const held = payment?.status === 'held';
  const cancel = async () => {
    const ok = await confirmAsk(
      'Cancel this job?',
      held ? 'The hold on your card is released. You won’t be charged.' : 'You won’t be charged.',
      'Cancel job',
      'Keep it',
    );
    if (!ok) return;
    run(
      'cancel',
      async () => {
        if (waiting) await cancelRequest(req.id);
        else await cancelJob(req.id);
        track(waiting ? 'request_cancelled' : 'job_cancelled', { held });
        toast(held ? 'Cancelled. You weren’t charged.' : 'Job cancelled.');
        if (waiting) goBack();
      },
      'Couldn’t cancel',
    );
  };
  const addCard = () => {
    // Start clean, so an earlier return from Stripe doesn't count for this try.
    setGaveUp(false);
    if (returned) router.setParams({ payment: undefined });
    run('hold', () => holdPayment(req.id).then(() => track('payment_hold_started')), 'Couldn’t open the card screen');
  };
  const confirm = async () => {
    const price = fmtMoney(payment?.amountCents ?? 0);
    if (!(await confirmAsk(`Pay ${first} ${price}?`, 'Confirm only if the job is done. You can’t undo this.', `Pay ${price}`, 'Not yet'))) return;
    run(
      'confirm',
      async () => {
        await confirmJobPayment(req.id);
        track('job_confirmed_paid');
        setSuccess({ title: `Paid to ${first}`, body: 'Thanks for confirming the job.' });
      },
      'Payment didn’t go through',
    );
  };
  const time =
    req.status === 'accepted' && req.acceptedWindow
      ? `Arrives ${fmtWindow(req.acceptedWindow)}`
      : req.status === 'in_progress' && req.startedAt
        ? `Started ${fmtStamp(req.startedAt)}`
        : req.completedAt
          ? `Finished ${fmtStamp(req.completedAt)}`
          : '';

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={s.name} back />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {error ? <ErrorCard text={error} onRetry={load} /> : null}
        {waiting ? (
          <Card style={styles.center}>
            <ActivityIndicator size="large" color={colors.brick} />
            <Text style={styles.bigTitle}>Finding your mechanic</Text>
            <Text style={[styles.fine, { textAlign: 'center' }]}>We’ll show them here as soon as one accepts.</Text>
          </Card>
        ) : req.status === 'cancelled' ? (
          <Card style={styles.center}>
            <Text style={styles.bigTitle}>Job cancelled</Text>
          </Card>
        ) : (
          <Pressable disabled={!profile} onPress={() => profile && router.push(`/revivors/${profile.id}`)} accessibilityRole="button" accessibilityLabel={`${name}, see profile`}>
            <NavyCard style={styles.center}>
              <Avatar initials={first.slice(0, 1)} tone={colors.brick} uri={req.acceptedPhotoUrl ?? undefined} size={88} ring />
              <Text style={[styles.bigTitle, { color: colors.cream }]}>
                {req.status === 'accepted' ? `${first} is your mechanic` : req.status === 'in_progress' ? `${first} is working on it` : 'All done'}
              </Text>
              <Text style={styles.time}>{time}</Text>
              {record ? (
                <View style={styles.record}>
                  <TrackRecordStats record={record} onNavy />
                </View>
              ) : null}
              {profile ? (
                <Row gap={2}>
                  <Text style={styles.see}>See profile</Text>
                  <Icon name="chevron-right" size={18} color={colors.mutedOnNavy} />
                </Row>
              ) : null}
            </NavyCard>
          </Pressable>
        )}

        <JobSteps job={req} payment={payment} />
        {!waiting ? <PaymentCard job={req} payment={payment} role="driver" checking={checking} /> : null}
        {req.status === 'accepted' ? <SignOffCard job={req} onSaved={load} /> : null}

        {req.status === 'in_progress' && photos.length ? (
          <Card style={{ gap: 12 }}>
            <Label>Before photos</Label>
            <ProofPhotos photos={photos} service={req.service} kinds={['before']} />
          </Card>
        ) : null}

        {req.status === 'completed' ? (
          <>
            {report ? (
              <ReportThread report={report} photos={photos} mechanicName={name}>
                {report.status === 'responded' ? (
                  <View style={{ gap: 8 }}>
                    <Button title="It’s fixed" loading={busy === 'fixed'} disabled={!!busy} variant={canConfirm(req, payment) ? 'outline' : 'primary'} onPress={() => run('fixed', () => confirmFix(report.id, true), 'Couldn’t save')} />
                    <Button
                      title="Still not fixed"
                      variant="ghost"
                      loading={busy === 'notfixed'}
                      disabled={!!busy}
                      onPress={async () => {
                        if (await confirmAsk('Still not fixed?', `This shows on ${first}’s public record.`, 'Not fixed')) run('notfixed', () => confirmFix(report.id, false), 'Couldn’t save');
                      }}
                    />
                  </View>
                ) : null}
                {demo && report.status === 'reported' ? <FastForward busy={busy === 'ff'} onPress={() => run('ff', () => fastForwardReport(report.id), 'Couldn’t skip ahead')} /> : null}
              </ReportThread>
            ) : null}
            {photos.some((x) => x.kind === 'before' || x.kind === 'after') ? (
              <Card style={{ gap: 12 }}>
                <Label>Photos from {first}</Label>
                <ProofPhotos photos={photos} service={req.service} />
              </Card>
            ) : null}
            <Card style={{ gap: 10 }}>
              <Label>{req.rating ? 'Your rating' : `How did ${first} do?`}</Label>
              <Row gap={0}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable
                    key={n}
                    style={styles.star}
                    disabled={!!busy}
                    onPress={() => run('rate', () => rateJob(req.id, n).then(() => track('job_rated', { stars: n })), 'Couldn’t save your rating')}
                    accessibilityRole="button"
                    accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`}
                  >
                    <Icon name={(req.rating ?? 0) >= n ? 'star' : 'star-outline'} size={34} color={colors.brick} />
                  </Pressable>
                ))}
              </Row>
            </Card>
          </>
        ) : null}

        <Card style={{ gap: 10 }}>
          <Text style={styles.title}>{carText(req)}
            {req.carPlate ? ` · ${req.carPlate}` : ''}</Text>
          <Text style={styles.fine}>
            {req.address ?? req.location}
            {req.locationNote ? ` · ${req.locationNote}` : ''}
          </Text>
          {waiting ? <WindowLines windows={req.windows} /> : null}
          {req.status !== 'accepted' && req.preexisting ? <PreexistingList p={req.preexisting} /> : null}
        </Card>

        {canReport ? <Button title="Report a problem" variant="ghost" onPress={() => router.push({ pathname: '/report/[jobId]', params: { jobId: req.id } })} /> : null}
        {waiting || req.status === 'accepted' || req.status === 'in_progress' ? (
          <Button title="Cancel job" variant="ghost" loading={busy === 'cancel'} disabled={!!busy} onPress={cancel} />
        ) : null}
        <Pressable onPress={() => router.push('/fair')} style={styles.fair} accessibilityRole="button">
          <Text style={styles.fairText}>How REVO keeps it fair</Text>
        </Pressable>
      </ScrollView>
      {!checking && needsCard(req, payment) && req.priceCents ? (
        <StickyFooter>
          <Button title={`Add card to hold ${fmtMoney(req.priceCents)}`} loading={busy === 'hold'} disabled={!!busy} onPress={addCard} />
        </StickyFooter>
      ) : canConfirm(req, payment) ? (
        <StickyFooter>
          <Button title="Confirm job" loading={busy === 'confirm'} disabled={!!busy} onPress={confirm} />
        </StickyFooter>
      ) : null}
      {success ? <Success key={success.title} message={success} onDone={() => setSuccess(null)} /> : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', gap: 12, paddingVertical: space.xxl },
  bigTitle: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink, textAlign: 'center' },
  time: { fontFamily: fonts.semibold, fontSize: 16, color: colors.cream, textAlign: 'center' },
  record: { alignSelf: 'stretch', marginTop: 4, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineOnNavy },
  see: { fontFamily: fonts.semibold, fontSize: 14, color: colors.mutedOnNavy },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 14.5, color: colors.muted, lineHeight: 20 },
  star: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  fair: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  fairText: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.muted, textDecorationLine: 'underline' },
});
