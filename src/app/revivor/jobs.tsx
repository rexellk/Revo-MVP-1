import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { ErrorCard, Skeleton, TopBar } from '../../components/layout';
import { AcceptedRow, DoneRow } from '../../components/requests';
import { Button, EmptyState, SectionHeader } from '../../components/ui';
import type { JobPayment, JobReport, JobRequest } from '../../data/types';
import { errText } from '../../lib/notify';
import { fetchPayments } from '../../lib/payments';
import { fetchBoard } from '../../lib/requests';
import { fetchReportsByJob } from '../../lib/trust';
import { colors, space } from '../../theme';

const POLL_MS = 6000;

/** Mechanic: problems to answer, jobs to do, then past jobs. */
export default function MechanicJobs() {
  const [mine, setMine] = useState<JobRequest[]>([]);
  const [done, setDone] = useState<JobRequest[]>([]);
  const [reports, setReports] = useState<Record<string, JobReport>>({});
  const [payments, setPayments] = useState<Record<string, JobPayment>>({});
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [board, reps, pays] = await Promise.all([fetchBoard(), fetchReportsByJob(), fetchPayments()]);
      setMine(board.mine);
      setDone(board.done.filter((r) => r.status !== 'cancelled' || pays[r.id]));
      setReports(reps);
      setPayments(pays);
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

  const toAnswer = done.filter((r) => reports[r.id]?.status === 'reported');
  const past = done.filter((r) => !toAnswer.includes(r));
  const open = (r: JobRequest) => router.push({ pathname: '/job/[id]', params: { id: r.id } });
  const doneRow = (r: JobRequest) => <DoneRow key={r.id} r={r} report={reports[r.id]} payment={payments[r.id]} onPress={() => open(r)} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Jobs" />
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
        {error ? <ErrorCard text={error} onRetry={load} /> : null}
        {!loaded ? <Skeleton count={3} /> : null}
        {toAnswer.length ? <SectionHeader title="Needs your reply" /> : null}
        {toAnswer.map(doneRow)}
        {mine.length ? <SectionHeader title="Now" /> : null}
        {mine.map((r) => (
          <AcceptedRow key={r.id} r={r} payment={payments[r.id]} onPress={() => open(r)} />
        ))}
        {past.length ? <SectionHeader title="Past" /> : null}
        {past.map(doneRow)}
        {loaded && !error && !mine.length && !done.length ? (
          <EmptyState icon="wrench-outline" title="No jobs yet" body="Accept one from the Board to get started.">
            <Button title="See the Board" variant="outline" small onPress={() => router.navigate('/revivor')} style={{ marginTop: 8 }} />
          </EmptyState>
        ) : null}
      </ScrollView>
    </View>
  );
}
