import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { track } from '../../analytics';
import { TopBar } from '../../components/layout';
import { HowJobsWork, JobCard } from '../../components/lists';
import { RequestStatusCard } from '../../components/requests';
import { Banner, Button, EmptyState, SectionHeader } from '../../components/ui';
import type { JobPayment, JobReport, JobRequest } from '../../data/types';
import { confirmAsk, notify } from '../../lib/notify';
import { cancelRequest, fetchMyRequests } from '../../lib/requests';
import { fetchPayments } from '../../lib/payments';
import { fetchReportsByJob } from '../../lib/trust';
import { ME_ID, needsAction, useStore } from '../../store';
import { colors, space } from '../../theme';

const POLL_MS = 5000;

export default function DriverJobs() {
  const jobs = useStore(useShallow((s) => s.jobs.filter((j) => j.revivorId !== ME_ID)));
  const todo = jobs.filter((j) => needsAction(j, 'driver'));
  const rest = jobs.filter((j) => !needsAction(j, 'driver'));
  const [requests, setRequests] = useState<JobRequest[]>([]);
  const [reports, setReports] = useState<Record<string, JobReport>>({});
  const [payments, setPayments] = useState<Record<string, JobPayment>>({});
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [reqs, reps, pays] = await Promise.all([fetchMyRequests(), fetchReportsByJob(), fetchPayments()]);
      setRequests(reqs);
      setReports(reps);
      setPayments(pays);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your requests.');
    }
  }, []);

  // Refresh on focus, then every few seconds so "Accepted by ..." shows up without a tap.
  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, POLL_MS);
      return () => clearInterval(t);
    }, [load]),
  );

  const cancel = async (r: JobRequest) => {
    if (!(await confirmAsk('Cancel this request?', 'Revivors will no longer see it.', 'Cancel request', 'Keep it'))) return;
    setCancelling(r.id);
    try {
      await cancelRequest(r.id);
      track('request_cancelled', { service: r.service });
    } catch (e) {
      notify('Could not cancel', e instanceof Error ? e.message : 'Try again.');
    } finally {
      await load();
      setCancelling(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="My jobs" />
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
        <View style={{ gap: space.md }}>
          <SectionHeader title="Job requests" action="+ Post a job" onAction={() => router.push('/request/new')} />
          {error ? <Banner icon="wifi-off" tone="brick" text={error} /> : null}
          {/* Cancelled jobs show only when a payment was involved, so the driver sees it was released. */}
          {requests.filter((r) => r.status !== 'cancelled' || payments[r.id]).map((r) => (
            <RequestStatusCard
              key={r.id}
              r={r}
              report={reports[r.id]}
              payment={payments[r.id]}
              cancelling={cancelling === r.id}
              onCancel={r.status === 'open' ? () => cancel(r) : undefined}
              onPress={() => router.push({ pathname: '/request/[id]', params: { id: r.id } })}
            />
          ))}
          {!requests.length && !error ? (
            <Button title="Post a job" icon="plus" variant="navy" onPress={() => router.push('/request/new')} />
          ) : null}
        </View>
        {todo.length ? (
          <View style={{ gap: space.md }}>
            <SectionHeader title="Needs you" />
            {todo.map((j) => (
              <JobCard key={j.id} j={j} role="driver" />
            ))}
          </View>
        ) : null}
        {rest.length ? (
          <View style={{ gap: space.md }}>
            <SectionHeader title="History" />
            {rest.map((j) => (
              <JobCard key={j.id} j={j} role="driver" />
            ))}
          </View>
        ) : null}
        {!jobs.length ? <EmptyState icon="wrench-outline" title="No jobs yet" body="Jobs show up here once you and a Revivor mark one in chat." /> : null}
        <HowJobsWork role="driver" />
      </ScrollView>
    </View>
  );
}
