import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { track } from '../../analytics';
import { StickyFooter, TopBar } from '../../components/layout';
import { FastForward, PreexistingList, ProofPhotos, ReportThread, usePhotoPicker } from '../../components/proof';
import { PaymentCard } from '../../components/payment';
import { carText } from '../../components/requests';
import { Button, Card, Divider, EmptyState, Field, Icon, Label, Row, Stars } from '../../components/ui';
import { SERVICES } from '../../data/mock';
import type { JobPayment, JobPhoto, JobRequest } from '../../data/types';
import { confirmAsk, notify } from '../../lib/notify';
import { fetchPayment } from '../../lib/payments';
import { fetchRequest, fmtWindow } from '../../lib/requests';
import {
  addJobPhoto,
  fastForwardReport,
  fetchJobProof,
  finishJob,
  fmtStamp,
  latestBySlot,
  requiredSlots,
  respondToReport,
  SLOT_META,
  slotHint,
  startJob,
  type JobProof,
} from '../../lib/trust';
import { colors, fonts, radius, space } from '../../theme';

const POLL_MS = 6000;

const TITLES: Partial<Record<JobRequest['status'], string>> = { accepted: 'Accepted job', in_progress: 'Job in progress', completed: 'Job done' };

/** Revivor: one accepted job. Before photos -> Start, after photos -> Finish, then answer any report. */
export default function MechanicJob() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [job, setJob] = useState<JobRequest | null>(null);
  const [proof, setProof] = useState<JobProof>({ photos: [], report: null });
  const [missing, setMissing] = useState(false);
  const [payment, setPayment] = useState<JobPayment | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [replyPhotos, setReplyPhotos] = useState<string[]>([]);
  const picker = usePhotoPicker();

  const load = useCallback(async () => {
    try {
      const [j, p, pay] = await Promise.all([fetchRequest(id), fetchJobProof(id), fetchPayment(id)]);
      if (!j) return setMissing(true);
      setJob(j);
      setProof(p);
      setPayment(pay);
    } catch {
      // Keep the last state; the next poll retries.
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, POLL_MS);
      return () => clearInterval(t);
    }, [load]),
  );

  const run = async (key: string, fn: () => Promise<unknown>, failTitle: string) => {
    setBusy(key);
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      notify(failTitle, e instanceof Error ? e.message : 'Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  if (missing) {
    return (
      <View style={styles.screen}>
        <TopBar title="Job" back hideSwitch />
        <EmptyState icon="clipboard-remove-outline" title="Job not found" body="It may have been cancelled." />
      </View>
    );
  }
  if (!job) {
    return (
      <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.brick} />
      </View>
    );
  }

  const s = SERVICES[job.service];
  const driverFirst = job.driverName.split(' ')[0];
  const { photos, report } = proof;
  const phase = job.status === 'accepted' ? 'before' : job.status === 'in_progress' ? 'after' : null;
  const slots = phase ? requiredSlots(job.service, phase) : [];
  const taken = phase ? latestBySlot(photos, phase) : {};
  const allTaken = slots.every((x) => taken[x]);
  // Real drivers hold the payment before work starts (sample jobs from the seed have no driver account).
  const waitingOnPay = phase === 'before' && !!job.driverId && payment?.status !== 'held';
  const canRespond = report?.status === 'reported';

  const addPhoto = (slot: string) =>
    picker.ask((uri) =>
      run(`photo-${slot}`, () => addJobPhoto(job.id, phase!, slot, uri).then(() => track('job_photo_added', { kind: phase, slot })), 'Could not add the photo'),
    );

  const respond = async (decline: boolean) => {
    if (!report) return;
    if (decline && !(await confirmAsk('Decline this report?', `It becomes unresolved and shows on your public record. 3 unresolved reports suspends your account.`, 'Decline'))) return;
    const ok = await run(decline ? 'decline' : 'respond', () => respondToReport(job.id, report.id, reply.trim(), replyPhotos, decline), 'Could not send your response');
    if (ok) {
      track('report_responded', { declined: decline, photos: replyPhotos.length });
      setReply('');
      setReplyPhotos([]);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar title={TITLES[job.status] ?? 'Job'} back hideSwitch />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 12 }}>
          <Row gap={10}>
            <Icon name={s.icon as never} size={24} color={colors.brick} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{s.name}</Text>
              <Text style={styles.fine}>
                {carText(job)} · {job.driverName}
              </Text>
            </View>
          </Row>
          <Divider />
          <Row gap={8}>
            <Icon name="map-marker-outline" size={16} color={colors.muted} />
            <Text style={styles.body}>
              {job.location}
              {job.locationNote ? ` · ${job.locationNote}` : ''}
            </Text>
          </Row>
          {job.status === 'accepted' && job.acceptedWindow ? (
            <Row gap={8}>
              <Icon name="clock-outline" size={16} color={colors.muted} />
              <Text style={styles.body}>Arrive {fmtWindow(job.acceptedWindow)}</Text>
            </Row>
          ) : null}
          {job.startedAt ? <Text style={styles.fine}>Started {fmtStamp(job.startedAt)}</Text> : null}
          {job.completedAt ? <Text style={styles.fine}>Finished {fmtStamp(job.completedAt)}</Text> : null}
        </Card>

        <PaymentCard job={job} payment={payment} role="mechanic" onChanged={load} />

        {report ? (
          <ReportThread report={report} photos={photos} mechanicName={job.acceptedName ?? ''} viewer="mechanic">
            {canRespond ? (
              <View style={{ gap: 10 }}>
                <Divider />
                <Text style={styles.kicker}>YOUR RESPONSE</Text>
                <Field
                  multiline
                  placeholder={`Tell ${driverFirst} how you'll make it right, e.g. "Came back Tuesday and re-tightened the drain plug."`}
                  value={reply}
                  onChangeText={setReply}
                />
                <View style={styles.thumbs}>
                  {replyPhotos.map((uri) => (
                    <Pressable key={uri} onPress={() => setReplyPhotos(replyPhotos.filter((x) => x !== uri))} accessibilityLabel="Remove photo">
                      <Image source={{ uri }} style={styles.thumb} />
                    </Pressable>
                  ))}
                  {replyPhotos.length < 5 ? (
                    <Pressable style={[styles.thumb, styles.addThumb]} onPress={() => picker.ask((uri) => setReplyPhotos((p) => [...p, uri]))} accessibilityLabel="Add photo">
                      <Icon name="camera-plus-outline" size={22} color={colors.ink} />
                    </Pressable>
                  ) : null}
                </View>
                <Button title="Send response" icon="send" disabled={!reply.trim() || !!busy} loading={busy === 'respond'} onPress={() => respond(false)} />
                <Button title="Decline" variant="ghost" disabled={!reply.trim() || !!busy} loading={busy === 'decline'} onPress={() => respond(true)} />
                <Text style={styles.fine}>Write why if you decline. {driverFirst} confirms whether it’s fixed after you respond.</Text>
                <FastForward busy={busy === 'ff'} onPress={() => run('ff', () => fastForwardReport(report.id), 'Could not fast-forward')} />
              </View>
            ) : null}
          </ReportThread>
        ) : null}

        <Card style={{ gap: 10 }}>
          <Label>{driverFirst}’s sign-off: already wrong before you start</Label>
          {job.preexisting ? (
            <PreexistingList p={job.preexisting} />
          ) : (
            <Row gap={8}>
              <Icon name="timer-sand" size={16} color={colors.muted} />
              <Text style={styles.body}>{driverFirst} hasn’t answered yet. Walk around the car with them before you start.</Text>
            </Row>
          )}
        </Card>

        {phase ? (
          <Card style={{ gap: 12 }}>
            <Label>{phase === 'before' ? 'Before you start' : 'Before you finish'}</Label>
            <Text style={styles.fine}>
              {phase === 'before'
                ? `Required to start. ${driverFirst} sees every photo with its timestamp.`
                : `Required to finish. ${driverFirst} sees these with the job.`}
            </Text>
            {slots.map((slot) => (
              <SlotRow
                key={slot}
                label={SLOT_META[slot].label}
                hint={slotHint(job.service, slot)}
                icon={SLOT_META[slot].icon}
                photo={taken[slot]}
                busy={busy === `photo-${slot}`}
                disabled={!!busy}
                onPress={() => addPhoto(slot)}
              />
            ))}
          </Card>
        ) : null}

        {job.status !== 'accepted' && photos.some((p) => p.kind === 'before' || p.kind === 'after') ? (
          <Card style={{ gap: 12 }}>
            <Label>Photo proof</Label>
            <ProofPhotos photos={photos} service={job.service} kinds={job.status === 'in_progress' ? ['before'] : ['before', 'after']} />
          </Card>
        ) : null}

        {job.status === 'completed' ? (
          <Card style={{ gap: 8 }}>
            <Label>{driverFirst}’s rating</Label>
            {job.rating ? <Stars value={job.rating} size={20} color={colors.brick} /> : <Text style={styles.fine}>Not rated yet.</Text>}
          </Card>
        ) : null}
      </ScrollView>
      {phase ? (
        <StickyFooter>
          {!allTaken || waitingOnPay ? (
            <Text style={[styles.fine, { textAlign: 'center', marginBottom: 8 }]}>
              {!allTaken
                ? `${slots.filter((x) => !taken[x]).length} photo${slots.filter((x) => !taken[x]).length === 1 ? '' : 's'} to go`
                : 'Waiting for the driver to hold the payment'}
            </Text>
          ) : null}
          <Button
            title={phase === 'before' ? 'Start job' : 'Finish job'}
            icon={phase === 'before' ? 'play' : 'flag-checkered'}
            disabled={!allTaken || waitingOnPay || !!busy}
            loading={busy === 'step'}
            onPress={() =>
              run(
                'step',
                () => (phase === 'before' ? startJob(job.id) : finishJob(job.id)).then(() => track(phase === 'before' ? 'job_started' : 'job_finished', { service: job.service })),
                phase === 'before' ? 'Could not start the job' : 'Could not finish the job',
              ).then((ok) => {
                if (ok && phase === 'after') router.back();
              })
            }
          />
        </StickyFooter>
      ) : null}
      {picker.sheet}
    </KeyboardAvoidingView>
  );
}

function SlotRow({
  label,
  hint,
  icon,
  photo,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  hint: string;
  icon: string;
  photo?: JobPhoto;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.slot, photo && styles.slotDone, pressed && { opacity: 0.85 }]} accessibilityRole="button">
      {photo?.url ? (
        <Image source={{ uri: photo.url }} style={styles.slotImg} />
      ) : (
        <View style={[styles.slotImg, styles.slotEmpty]}>
          <Icon name={icon as never} size={22} color={colors.ink} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{label}</Text>
        <Text style={styles.fine}>{photo ? `Taken ${fmtStamp(photo.takenAt)}` : hint}</Text>
      </View>
      {busy ? (
        <ActivityIndicator color={colors.brick} />
      ) : photo ? (
        <Row gap={4}>
          <Icon name="check-circle" size={20} color={colors.ink} />
          <Text style={styles.retake}>RETAKE</Text>
        </Row>
      ) : (
        <Icon name="camera-plus-outline" size={22} color={colors.brick} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  body: { flex: 1, fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted, lineHeight: 18 },
  kicker: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 1, color: colors.muted },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.md, padding: 10 },
  slotDone: { borderColor: colors.ink },
  slotImg: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surface },
  slotEmpty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.line },
  retake: { fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 0.8, color: colors.muted },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 64, height: 64, borderRadius: radius.sm, backgroundColor: colors.surface },
  addThumb: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink },
});
