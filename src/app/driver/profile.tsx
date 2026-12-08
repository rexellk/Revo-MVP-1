import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopBar } from '../../components/layout';
import { Avatar, Card, Divider, Icon, ListItem, Row } from '../../components/ui';
import { DRIVER } from '../../data/mock';
import { errText, notify } from '../../lib/notify';
import { enterRevivorSide, logOut } from '../../lib/session';
import { useStore } from '../../store';
import { colors, fonts, space } from '../../theme';

export default function DriverProfile() {
  const name = useStore((s) => s.myName);
  const [busy, setBusy] = useState(false);
  const switchSide = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await enterRevivorSide();
    } catch (e) {
      notify('Couldn’t switch', errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar title="Profile" />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 40 }}>
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: space.md }}>
          <Avatar initials={(name ?? '').split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || '?'} tone={colors.navyRoyal} size={92} />
          <Text style={styles.name}>{name ?? 'Your profile'}</Text>
          <Row gap={6}>
            <Icon name="car-outline" size={17} color={colors.muted} />
            <Text style={styles.sub}>
              {DRIVER.vehicle} · {DRIVER.plate}
            </Text>
          </Row>
        </View>
        <Card style={{ padding: 0 }}>
          <ListItem icon="scale-balance" title="How REVO keeps it fair" onPress={() => router.push('/fair')} />
          <Divider />
          <ListItem icon="wrench-outline" title={busy ? 'Switching…' : 'Switch to mechanic'} onPress={switchSide} />
        </Card>
        <Card style={{ padding: 0 }}>
          <ListItem icon="logout" title="Log out" danger onPress={logOut} />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.bold, fontSize: 22, color: colors.ink },
  sub: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
});
