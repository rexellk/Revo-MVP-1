import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ErrorCard, Skeleton, StickyFooter, TopBar } from '../../components/layout';
import { isActive, RequestCard } from '../../components/requests';
import { Button, Icon, Row } from '../../components/ui';
import { DRIVER } from '../../data/mock';
import { useMyRequests } from '../../lib/useMyRequests';
import { useStore } from '../../store';
import { colors, fonts, radius, space } from '../../theme';

/** Driver home: your car, what's happening now, and one button. */
export default function Home() {
  const { requests, payments, reports, loaded, error, load } = useMyRequests();
  const name = useStore((s) => s.myName);
  const active = requests.filter((r) => isActive(r, payments[r.id], reports[r.id]));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar showWordmark />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 32 }}>
        <View style={{ gap: 4 }}>
          <Text style={styles.hello}>Hi {name?.split(' ')[0] ?? 'there'}</Text>
          <Row gap={6}>
            <Icon name="car-outline" size={18} color={colors.muted} />
            <Text style={styles.car}>{DRIVER.vehicle}</Text>
          </Row>
        </View>
        {error ? <ErrorCard text={error} onRetry={load} /> : null}
        {!loaded ? (
          <Skeleton />
        ) : active.length ? (
          active.map((r) => (
            <RequestCard key={r.id} r={r} payment={payments[r.id]} report={reports[r.id]} onPress={() => router.push({ pathname: '/request/[id]', params: { id: r.id } })} />
          ))
        ) : error ? null : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Need your car serviced?</Text>
            <Text style={styles.emptyBody}>Tell us what it needs and when it’s free. A verified mechanic comes to you.</Text>
          </View>
        )}
      </ScrollView>
      <StickyFooter>
        <Button title="Post a job" onPress={() => router.push('/request/new')} />
      </StickyFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  hello: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  car: { fontFamily: fonts.semibold, fontSize: 15, color: colors.muted },
  empty: { backgroundColor: colors.navy, borderRadius: radius.lg, padding: space.xl, gap: 8 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 19, color: colors.cream },
  emptyBody: { fontFamily: fonts.regular, fontSize: 15.5, lineHeight: 22, color: colors.mutedOnNavy },
});
