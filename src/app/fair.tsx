import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StickyFooter, TopBar } from '../components/layout';
import { Button, Icon, type IconName } from '../components/ui';
import { colors, fonts, radius, space } from '../theme';

const POINTS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'camera-outline',
    title: 'Every job has photo proof',
    body: 'Your mechanic photographs the odometer and dashboard before starting, and the finished work and parts receipt before finishing. Every photo is timestamped, and only you and your mechanic can see them.',
  },
  {
    icon: 'account-wrench-outline',
    title: 'Problems go to your mechanic first',
    body: 'Report a problem within 30 days of the job. Your mechanic has 48 hours to respond and make it right.',
  },
  {
    icon: 'clipboard-alert-outline',
    title: 'Unresolved reports go on their public record',
    body: 'If your mechanic declines, doesn’t respond in 48 hours, or you say it still isn’t fixed, the report shows on their profile. Problems they fix don’t count against them.',
  },
  {
    icon: 'account-cancel-outline',
    title: 'Repeat offenders are removed',
    body: 'Three unresolved reports and a mechanic is suspended from REVO. Their verified ID stops them from coming back under a new account.',
  },
];

/** Info sheet: "How REVO keeps it fair". Copy only. */
export default function Fair() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar
        title="How REVO keeps it fair"
        hideSwitch
        right={
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <Icon name="close" size={24} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 32 }}>
        {POINTS.map((p, i) => (
          <View key={p.title} style={styles.point}>
            <View style={styles.num}>
              <Icon name={p.icon} size={20} color={colors.cream} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.title}>
                {i + 1}. {p.title}
              </Text>
              <Text style={styles.body}>{p.body}</Text>
            </View>
          </View>
        ))}
        <View style={styles.note}>
          <Icon name="information-outline" size={18} color={colors.ink} />
          <Text style={styles.noteText}>
            REVO connects you with mechanics and does not cover repair costs. Your payment is held when a mechanic accepts and only goes through when you confirm the job. Cancel before it’s done and the hold is released.
          </Text>
        </View>
      </ScrollView>
      <StickyFooter>
        <Button title="Got it" onPress={() => router.back()} />
      </StickyFooter>
    </View>
  );
}

const styles = StyleSheet.create({
  point: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  num: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21, color: colors.muted },
  note: { flexDirection: 'row', gap: 10, backgroundColor: colors.creamDeep, borderRadius: radius.md, padding: space.md },
  noteText: { flex: 1, fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: colors.ink },
});
