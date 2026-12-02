import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { ErrorCard, Skeleton, TopBar } from '../../components/layout';
import { isActive, RequestCard } from '../../components/requests';
import { Button, EmptyState, SectionHeader } from '../../components/ui';
import type { JobRequest } from '../../data/types';
import { useMyRequests } from '../../lib/useMyRequests';
import { colors, space } from '../../theme';

export default function DriverJobs() {
  const { requests, payments, reports, loaded, error, load } = useMyRequests();
  const [refreshing, setRefreshing] = useState(false);
  const active = requests.filter((r) => isActive(r, payments[r.id], reports[r.id]));
  const past = requests.filter((r) => !active.includes(r));
  const card = (r: JobRequest) => (
    <RequestCard key={r.id} r={r} payment={payments[r.id]} report={reports[r.id]} onPress={() => router.push({ pathname: '/request/[id]', params: { id: r.id } })} />
  );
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
        {active.length ? <SectionHeader title="Now" /> : null}
        {active.map(card)}
        {past.length ? <SectionHeader title="Past" /> : null}
        {past.map(card)}
        {loaded && !error && !requests.length ? (
          <EmptyState icon="wrench-outline" title="No jobs yet" body="Post one when your car needs service.">
            <Button title="Post a job" onPress={() => router.push('/request/new')} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </EmptyState>
        ) : null}
      </ScrollView>
    </View>
  );
}
