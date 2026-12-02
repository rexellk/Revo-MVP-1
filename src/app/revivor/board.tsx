import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { track } from '../../analytics';
import { TopBar } from '../../components/layout';
import { useTrackRecord } from '../../components/proof';
import { AcceptedRow, BoardCard, carText, DoneRow, type JobPrice } from '../../components/requests';
import { Banner, Button, EmptyState, Icon, Label, Row, SectionHeader } from '../../components/ui';
import { SERVICES, TYPICAL_PRICES } from '../../data/mock';
import type { JobPayment, JobReport, JobRequest, Revivor } from '../../data/types';
import { notify } from '../../lib/notify';
import { acceptRequest, ALREADY_TAKEN, fetchBoard, fmtWindow, overlaps, priceRange } from '../../lib/requests';
import { fetchPayments, fmtMoney } from '../../lib/payments';
import { fetchReportsByJob, SUSPEND_AT } from '../../lib/trust';
import { isVerified, ME_ID, useStore } from '../../store';
import { colors, fonts, radius, space } from '../../theme';

const POLL_MS = 10000;

/** The Revivor's own price for this service if they set one, otherwise the typical Ann Arbor range. */
function priceFor(me: Revivor, r: JobRequest): JobPrice {
  const l = me.listings.find((x) => x.service === r.service && x.priceMax > 0);
  return l ? { min: l.priceMin, max: l.priceMax, own: true } : { ...TYPICAL_PRICES[r.service], own: false };
}

/** MVP3 job board: open requests from drivers, newest first. Accepting = arriving in the driver's window. */
export default function JobBoard() {
  const me = useStore((s) => s.revivors.find((r) => r.id === ME_ID));
  const [open, setOpen] = useState<JobRequest[]>([]);
  const [mine, setMine] = useState<JobRequest[]>([]);
  const [done, setDone] = useState<JobRequest[]>([]);
  const [reports, setReports] = useState<Record<string, JobReport>>({});
  const [payments, setPayments] = useState<Record<string, JobPayment>>({});
  const record = useTrackRecord({ me: true });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<JobRequest | null>(null);

  const load = useCallback(async () => {
    try {
      const [board, reps, pays] = await Promise.all([fetchBoard(), fetchReportsByJob(), fetchPayments()]);
      setPayments(pays);
      setOpen(board.open);
      setMine(board.mine);
      setDone(board.done);
      setReports(reps);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the job board.');
    } finally {
      setLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, POLL_MS);
      return () => clearInterval(t);
    }, [load]),
  );

  if (!me) return <Redirect href="/onboarding" />;
  const verified = isVerified(me);
  const matches = open.filter((r) => me.specialties.includes(r.carMake)).length;
  const suspended = !!record?.suspended;
  const toAnswer = done.filter((r) => reports[r.id]?.status === 'reported');
  const finished = done.filter((r) => reports[r.id]?.status !== 'reported' && (r.status !== 'cancelled' || payments[r.id]));
  const openJob = (r: JobRequest) => router.push({ pathname: '/job/[id]', params: { id: r.id } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Job board" subtitle={verified && !suspended ? `${open.length} open near you${matches ? ` · ${matches} in your specialty` : ''}` : undefined} />
      <ScrollView
        contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        {!verified ? (
          <EmptyState
            icon="shield-lock-outline"
            title="Get verified to see jobs"
            body="Drivers only get verified Revivors. Once the REVO team approves your ID and ASE certificate, job requests show up here."
          />
        ) : (
          <>
            {error ? <Banner icon="wifi-off" tone="brick" text={error} /> : null}
            {toAnswer.length ? (
              <View style={{ gap: space.sm }}>
                <SectionHeader title={`Problems to answer (${toAnswer.length})`} />
                {toAnswer.map((r) => (
                  <DoneRow key={r.id} r={r} report={reports[r.id]} payment={payments[r.id]} onPress={() => openJob(r)} />
                ))}
              </View>
            ) : null}
            {mine.length ? (
              <View style={{ gap: space.sm }}>
                <SectionHeader title={`Your accepted jobs (${mine.length})`} />
                {mine.map((r) => (
                  <AcceptedRow key={r.id} r={r} payment={payments[r.id]} onPress={() => openJob(r)} />
                ))}
              </View>
            ) : null}
            {suspended ? (
              <EmptyState
                icon="account-cancel-outline"
                title="Your account is suspended"
                body={`You have ${SUSPEND_AT} unresolved reports, so new jobs no longer show here. Finish any job you already accepted. Contact the REVO team if a report is wrong.`}
              />
            ) : (
            <View style={{ gap: space.md }}>
              <SectionHeader title="Open requests · newest first" />
              {open.map((r) => (
                <BoardCard key={r.id} r={r} specialty={me.specialties.includes(r.carMake)} price={priceFor(me, r)} onAccept={() => setSelected(r)} />
              ))}
              {loaded && !open.length && !error ? (
                <EmptyState icon="clipboard-check-outline" title="No open requests" body="New jobs from drivers nearby show up here. Pull down to refresh." />
              ) : null}
            </View>
            )}
            {finished.length ? (
              <View style={{ gap: space.sm }}>
                <SectionHeader title={`Completed and cancelled (${finished.length})`} />
                {finished.map((r) => (
                  <DoneRow key={r.id} r={r} report={reports[r.id]} payment={payments[r.id]} onPress={() => openJob(r)} />
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      <AcceptSheet
        r={selected}
        price={selected ? priceFor(me, selected) : null}
        mine={mine}
        onClose={() => setSelected(null)}
        onDone={async (taken) => {
          setSelected(null);
          await load();
          if (taken) notify('Someone beat you to it', 'Another Revivor just accepted this job. It has been removed from your board.');
        }}
      />
    </View>
  );
}

function AcceptSheet({
  r,
  price,
  mine,
  onClose,
  onDone,
}: {
  r: JobRequest | null;
  price: JobPrice | null;
  mine: JobRequest[];
  onClose: () => void;
  onDone: (taken: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  // Reset the chosen window whenever a different job is opened.
  if (r && r.id !== lastId) {
    setLastId(r.id);
    setIndex(0);
  }
  if (!r) return null;

  const chosen = r.windows[index];
  const clash = mine.find((m) => m.acceptedWindow && overlaps(m.acceptedWindow, chosen));

  const accept = async () => {
    setBusy(true);
    try {
      await acceptRequest(r.id, index);
      track('request_accepted', { service: r.service, overlap: !!clash });
      onDone(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (msg === ALREADY_TAKEN) onDone(true);
      else notify('Could not accept', msg || 'Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.grabber} />
        <Text style={styles.sheetTitle}>ACCEPT THIS JOB?</Text>
        <Text style={styles.sheetSub}>
          {SERVICES[r.service].name} · {carText(r)} · {r.location}
        </Text>
        {price ? (
          <Row style={styles.worth}>
            <Text style={styles.worthLabel}>{price.own ? 'Your price for this job' : 'Typical price in Ann Arbor'}</Text>
            <Text style={styles.worthValue}>{priceRange(price)}</Text>
          </Row>
        ) : null}
        {price ? (
          <Text style={[styles.fine, { flex: 0, marginTop: 8 }]}>
            The driver’s card is held for {fmtMoney(price.max * 100)} before you start. You’re paid when they confirm the job.
          </Text>
        ) : null}

        <Label style={{ marginTop: space.lg }}>{r.windows.length > 1 ? 'You’ll arrive within' : 'You’ll arrive within the driver’s window'}</Label>
        <View style={{ gap: 8, marginTop: 8 }}>
          {r.windows.map((w, i) => {
            const on = i === index;
            return (
              <Pressable
                key={w.start}
                onPress={() => setIndex(i)}
                disabled={r.windows.length === 1}
                style={[styles.option, on && styles.optionOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <Icon name={on ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={on ? colors.cream : colors.ink} />
                <Text style={[styles.optionText, on && { color: colors.cream }]}>{fmtWindow(w)}</Text>
              </Pressable>
            );
          })}
        </View>

        {clash ? (
          <View style={styles.warn}>
            <Icon name="alert-outline" size={18} color={colors.brick} />
            <Text style={styles.warnText}>
              Overlaps a job you already accepted: {SERVICES[clash.service].short} for {clash.driverName},{' '}
              {clash.acceptedWindow ? fmtWindow(clash.acceptedWindow) : ''}. You can still accept if you can make both.
            </Text>
          </View>
        ) : null}

        <Row gap={6} style={{ marginTop: space.lg }}>
          <Icon name="information-outline" size={14} color={colors.muted} />
          <Text style={styles.fine}>No time to pick. The driver sees your name and this window right away.</Text>
        </Row>
        <Button title={clash ? 'Accept anyway' : 'Accept job'} icon="check" style={{ marginTop: space.lg }} loading={busy} onPress={accept} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.xl, paddingTop: 10 },
  grabber: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center', marginBottom: space.lg },
  sheetTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  sheetSub: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.md, paddingHorizontal: space.md, height: 48 },
  optionOn: { backgroundColor: colors.ink },
  optionText: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.ink },
  warn: { flexDirection: 'row', gap: 8, marginTop: space.lg, backgroundColor: colors.creamDeep, borderRadius: radius.md, padding: space.md, borderLeftWidth: 3, borderLeftColor: colors.brick },
  warnText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink },
  fine: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted },
  worth: { justifyContent: 'space-between', marginTop: space.md, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: space.md, height: 44 },
  worthLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  worthValue: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.ink },
});
