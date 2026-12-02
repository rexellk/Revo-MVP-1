import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopBar } from '../components/layout';
import { Icon, type IconName } from '../components/ui';
import { colors, fonts, radius, space } from '../theme';

const POINTS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'camera-outline',
    title: 'Every job has photo proof',
    body: 'Your mechanic takes photos before and after. Only you two can see them.',
  },
  {
    icon: 'account-wrench-outline',
    title: 'Problems go to your mechanic first',
    body: 'You have 30 days to report one. They have 48 hours to make it right.',
  },
  {
    icon: 'clipboard-alert-outline',
    title: 'Unresolved reports go on their public record',
    body: 'Problems they fix don’t count. Ones they don’t fix show on their profile.',
  },
  {
    icon: 'account-cancel-outline',
    title: 'Repeat offenders are removed',
    body: 'Three unresolved reports and they’re suspended. Their ID keeps them from rejoining.',
  },
];

/** Info sheet: "How REVO keeps it fair". Copy only. */
export default function Fair() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <TopBar
        title="How REVO keeps it fair"
        close
      />
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: 32 }}>
        {POINTS.map((p) => (
          <View key={p.title} style={styles.point}>
            <View style={styles.num}>
              <Icon name={p.icon} size={20} color={colors.cream} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.title}>
                {p.title}
              </Text>
              <Text style={styles.body}>{p.body}</Text>
            </View>
          </View>
        ))}
        <View style={styles.note}>
          <Icon name="information-outline" size={18} color={colors.ink} />
          <Text style={styles.noteText}>
            Your payment is held until you confirm the job. REVO connects you with mechanics and doesn’t cover repair costs.
          </Text>
        </View>
      </ScrollView>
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
