import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { track } from '../../analytics';
import { ErrorCard, Skeleton, ToastHost, TopBar } from '../../components/layout';
import { useTrackRecord } from '../../components/proof';
import { BoardCard, carText } from '../../components/requests';
import { Button, EmptyState, Icon, Label, Row } from '../../components/ui';
import { SERVICES, TYPICAL_PRICES } from '../../data/mock';
import type { JobRequest, Revivor } from '../../data/types';
import { errText, toast } from '../../lib/notify';
import { fmtMoney } from '../../lib/payments';
import { acceptRequest, ALREADY_TAKEN, fetchBoard, fmtWindow, overlaps } from '../../lib/requests';
import { SUSPEND_AT } from '../../lib/trust';
import { isVerified, ME_ID, useStore } from '../../store';
import { colors, fonts, PHONE_WIDTH, radius, space } from '../../theme';

const POLL_MS = 10000;

/** What the job pays: the top of this mechanic's own range, or the typical price (same rule as the server). */
const payFor = (me: Revivor, r: JobRequest) => me.listings.find((x) => x.service === r.service && x.priceMax > 0)?.priceMax ?? TYPICAL_PRICES[r.service].max;

/** Open jobs from drivers, newest first. */
export default function JobBoard() {
  const me = useStore((s) => s.revivors.find((r) => r.id === ME_ID));
  const [open, setOpen] = useState<JobRequest[]>([]);
  const [mine, setMine] = useState<JobRequest[]>([]);
  const record = useTrackRecord({ me: true });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<JobRequest | null>(null);

  const load = useCallback(async () => {
    try {
      const board = await fetchBoard();
      setOpen(board.open);
      setMine(board.mine);
      setError(null);
    } catch (e) {
      setError(errText(e));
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

  if (!me) return null; // the tab layout loads the profile first
  const verified = isVerified(me);
  const suspended = !!record?.suspended;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Board" />
      <ScrollView
        contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: 40 }}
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
          <EmptyState icon="shield-outline" title="Get verified to see jobs" body="Jobs show up here once the REVO team checks your ID and ASE certificate.">
            <Button title="See my checks" variant="outline" small onPress={() => router.navigate('/revivor/profile')} style={{ marginTop: 8 }} />
          </EmptyState>
        ) : suspended ? (
          <EmptyState
            icon="account-cancel-outline"
            title="Your account is suspended"
            body={`You have ${SUSPEND_AT} unresolved reports. You can still finish jobs you already accepted.`}
          >
            <Button title="See my jobs" variant="outline" small onPress={() => router.navigate('/revivor/jobs')} style={{ marginTop: 8 }} />
          </EmptyState>
        ) : (
          <>
            {error ? <ErrorCard text={error} onRetry={load} /> : null}
            {!loaded ? <Skeleton count={3} /> : null}
            {open.map((r) => (
              <BoardCard key={r.id} r={r} specialty={me.specialties.includes(r.carMake)} pay={payFor(me, r)} onAccept={() => setSelected(r)} />
            ))}
            {loaded && !open.length && !error ? (
              <EmptyState icon="clipboard-check-outline" title="No open jobs right now" body="New jobs near you show up here. Pull down to refresh." />
            ) : null}
          </>
        )}
      </ScrollView>
      <AcceptSheet
        r={selected}
        pay={selected ? payFor(me, selected) : 0}
        mine={mine}
        onClose={() => setSelected(null)}
        onDone={async (taken) => {
          setSelected(null);
          toast(taken ? 'Another mechanic just took this one.' : 'You’re all set. It’s in your Jobs.');
          await load();
          if (!taken) router.navigate('/revivor/jobs');
        }}
      />
    </View>
  );
}

function AcceptSheet({
  r,
  pay,
  mine,
  onClose,
  onDone,
}: {
  r: JobRequest | null;
  pay: number;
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
      else toast(`Couldn’t accept. ${errText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.grabber} />
        <Text style={styles.sheetTitle}>Accept this job?</Text>
        <Text style={styles.sheetSub}>
          {SERVICES[r.service].name} · {carText(r)} · {r.location}
        </Text>
        <Row style={styles.worth}>
          <Text style={styles.worthLabel}>You’re paid</Text>
          <Text style={styles.worthValue}>{fmtMoney(pay * 100)}</Text>
        </Row>

        <Label style={{ marginTop: space.lg }}>Arrive between</Label>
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
              You already have a job then: {SERVICES[clash.service].short} for {clash.driverName},{' '}
              {clash.acceptedWindow ? fmtWindow(clash.acceptedWindow) : ''}.
            </Text>
          </View>
        ) : null}

        <Button title={clash ? 'Accept anyway' : 'Accept job'} style={{ marginTop: space.lg }} loading={busy} onPress={accept} />
      </View>
      <ToastHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: { width: '100%', maxWidth: PHONE_WIDTH, alignSelf: 'center', backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.xl, paddingTop: 10 },
  grabber: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center', marginBottom: space.lg },
  sheetTitle: { fontFamily: fonts.bold, fontSize: 20, color: colors.ink },
  sheetSub: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: 48 },
  optionOn: { backgroundColor: colors.ink },
  optionText: { fontFamily: fonts.semibold, fontSize: 14.5, color: colors.ink },
  warn: { flexDirection: 'row', gap: 8, marginTop: space.lg, backgroundColor: colors.creamDeep, borderRadius: radius.md, padding: space.md, borderLeftWidth: 3, borderLeftColor: colors.brick },
  warnText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink },
  worth: { justifyContent: 'space-between', marginTop: space.md, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: 48 },
  worthLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  worthValue: { fontFamily: fonts.extrabold, fontSize: 17, color: colors.ink },
});
