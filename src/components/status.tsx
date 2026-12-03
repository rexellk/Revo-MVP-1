import { StyleSheet, Text, View } from 'react-native';
import type { JobPayment, JobReport, JobRequest } from '../data/types';
import { colors, fonts, radius } from '../theme';
import { Icon, type IconName } from './ui';

/** Every state has its own color AND icon, so color is never the only clue. */
export type StatusKind = 'finding' | 'todo' | 'waiting' | 'held' | 'working' | 'good' | 'ended' | 'bad';

const KIND: Record<StatusKind, { bg: string; fg: string; icon: IconName; border?: string }> = {
  finding: { bg: colors.creamDeep, fg: colors.ink, icon: 'magnify' },
  todo: { bg: colors.brick, fg: colors.white, icon: 'gesture-tap' },
  waiting: { bg: colors.white, fg: colors.ink, icon: 'timer-sand', border: colors.ink },
  held: { bg: colors.heldSoft, fg: colors.ink, icon: 'lock-outline' },
  working: { bg: colors.workingSoft, fg: colors.ink, icon: 'wrench' },
  good: { bg: colors.success, fg: colors.white, icon: 'check' },
  ended: { bg: colors.endedSoft, fg: colors.muted, icon: 'close' },
  bad: { bg: colors.white, fg: colors.brick, icon: 'alert-outline', border: colors.brick },
};

export function StatusPill({ kind, text }: { kind: StatusKind; text: string }) {
  const k = KIND[kind];
  return (
    <View style={[styles.pill, { backgroundColor: k.bg, borderColor: k.border ?? k.bg }]}>
      <Icon name={k.icon} size={15} color={k.fg} />
      <Text style={[styles.text, { color: k.fg }]}>{text}</Text>
    </View>
  );
}

export const payStatus = (s: JobPayment['status']): { kind: StatusKind; text: string } =>
  ({
    pending: { kind: 'waiting' as const, text: 'Card needed' },
    held: { kind: 'held' as const, text: 'Payment held' },
    paid: { kind: 'good' as const, text: 'Paid' },
    released: { kind: 'ended' as const, text: 'Released' },
  })[s];

export const reportStatus = (s: JobReport['status']): { kind: StatusKind; text: string } =>
  ({
    reported: { kind: 'waiting' as const, text: 'Waiting for a reply' },
    responded: { kind: 'todo' as const, text: 'Replied' },
    fixed: { kind: 'good' as const, text: 'Fixed' },
    unresolved: { kind: 'bad' as const, text: 'Not resolved' },
  })[s];

const STEPS: { label: string; icon: IconName }[] = [
  { label: 'Matched', icon: 'account-check-outline' },
  { label: 'Card', icon: 'credit-card-outline' },
  { label: 'Working', icon: 'wrench' },
  { label: 'Done', icon: 'flag-checkered' },
  { label: 'Paid', icon: 'check' },
];

/** Where the job is, from finding a mechanic to paid. */
export function JobSteps({ job, payment }: { job: JobRequest; payment: JobPayment | null }) {
  if (job.status === 'cancelled') return null;
  // Sample jobs finished before payments existed have no payment steps.
  if (job.status === 'completed' && !payment) return null;
  const held = payment?.status === 'held' || payment?.status === 'paid';
  // done = finished steps; now = the step happening (-1 between steps).
  const [done, now] =
    job.status === 'open'
      ? [0, 0]
      : job.status === 'accepted'
        ? held
          ? [2, -1]
          : [1, 1]
        : job.status === 'in_progress'
          ? [2, 2]
          : payment?.status === 'paid'
            ? [5, -1]
            : [4, 4];
  return (
    <View
      style={styles.steps}
      accessible
      accessibilityLabel={`Progress: ${done} of 5 steps done${now >= 0 ? `. Now: ${STEPS[now].label}` : ''}`}
    >
      {STEPS.map((s, i) => {
        const isDone = i < done;
        const isNow = i === now;
        const bg = isDone ? colors.success : isNow ? colors.workingSoft : colors.surface;
        const fg = isDone ? colors.white : isNow ? colors.ink : colors.muted;
        return (
          <View key={s.label} style={styles.step}>
            {i ? <View style={[styles.line, i <= done && { backgroundColor: colors.success }]} /> : null}
            <View style={[styles.dot, { backgroundColor: bg }, isNow && styles.dotNow]}>
              <Icon name={isDone ? 'check' : s.icon} size={18} color={fg} />
            </View>
            <Text style={[styles.label, (isDone || isNow) && { color: colors.ink }, isNow && { fontFamily: fonts.bold }]}>{s.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 5 },
  text: { fontFamily: fonts.bold, fontSize: 13, flexShrink: 1 },
  steps: { flexDirection: 'row', paddingVertical: 4 },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  line: { position: 'absolute', top: 17, right: '50%', width: '100%', height: 3, backgroundColor: colors.line },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  dotNow: { borderColor: colors.ink },
  label: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.muted },
});
