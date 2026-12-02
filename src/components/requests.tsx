import { StyleSheet, Text, View } from 'react-native';
import { MAKES, SERVICES } from '../data/mock';
import type { JobPayment, JobReport, JobRequest, TimeWindow } from '../data/types';
import { fmtMoney } from '../lib/payments';
import { fmtAgo, fmtWindow } from '../lib/requests';
import { fmtStamp } from '../lib/trust';
import { colors, fonts, radius } from '../theme';
import { preexistingSummary } from './proof';
import { Avatar, Button, Card, Icon, Row } from './ui';

// These tags group several brands ("German" = VW, Audi, BMW...), so the model alone reads better.
const GROUPED_MAKES = new Set(['german', 'korean', 'gm']);

/** "2017 Honda Civic", or "2019 Jetta" for grouped makes. */
export const carText = (r: Pick<JobRequest, 'carYear' | 'carMake' | 'carModel'>) =>
  GROUPED_MAKES.has(r.carMake) ? `${r.carYear} ${r.carModel}` : `${r.carYear} ${MAKES[r.carMake].short} ${r.carModel}`;

const firstName = (n: string | null) => (n ?? 'Your mechanic').split(' ')[0];

export function WindowLines({ windows }: { windows: TimeWindow[] }) {
  return (
    <View style={{ gap: 4 }}>
      {windows.map((w) => (
        <Row key={w.start} gap={6}>
          <Icon name="clock-outline" size={15} />
          <Text style={styles.window}>{fmtWindow(w)}</Text>
        </Row>
      ))}
    </View>
  );
}

/** The one thing a driver needs to know about a job right now. `todo` = waiting on the driver. */
function driverStatus(r: JobRequest, payment?: JobPayment, report?: JobReport): { text: string; todo?: boolean } {
  const first = firstName(r.acceptedName);
  if (r.status === 'open') return { text: 'Finding a mechanic' };
  if (r.status === 'cancelled') return { text: payment?.status === 'released' ? 'Released' : 'Cancelled' };
  if (r.status === 'in_progress') return { text: `${first} is working on it` };
  if (r.status === 'accepted') {
    if (payment?.status === 'held') return { text: 'Payment held' };
    return { text: 'Add your card', todo: true };
  }
  if (payment?.status === 'held') return { text: 'Confirm the job', todo: true };
  if (report?.status === 'responded') return { text: `${first} replied`, todo: true };
  if (report?.status === 'reported') return { text: `Waiting for ${first}` };
  if (report?.status === 'unresolved') return { text: 'Not resolved' };
  if (report?.status === 'fixed') return { text: 'Fixed' };
  return payment?.status === 'paid' ? { text: 'Paid' } : { text: 'Done' };
}

/** Still happening, or waiting on the driver. Everything else is past. */
export const isActive = (r: JobRequest, payment?: JobPayment, report?: JobReport) =>
  ['open', 'accepted', 'in_progress'].includes(r.status) || !!driverStatus(r, payment, report).todo;

/** Driver: one job. Active jobs are navy, past ones are white. */
export function RequestCard({ r, report, payment, onPress }: { r: JobRequest; report?: JobReport; payment?: JobPayment; onPress: () => void }) {
  const st = driverStatus(r, payment, report);
  const on = isActive(r, payment, report);
  const sub = on ? colors.mutedOnNavy : colors.muted;
  const when =
    r.status === 'accepted' && r.acceptedWindow
      ? `${firstName(r.acceptedName)} arrives ${fmtWindow(r.acceptedWindow)}`
      : r.status === 'open'
        ? fmtWindow(r.windows[0])
        : `${r.acceptedName ?? ''}${r.completedAt ? ` · ${fmtStamp(r.completedAt)}` : ''}`;
  return (
    <Card onPress={onPress} style={[{ gap: 12 }, on && styles.navy]}>
      <Row gap={12}>
        {r.acceptedName ? (
          <Avatar initials={firstName(r.acceptedName).slice(0, 1)} tone={colors.brick} uri={r.acceptedPhotoUrl ?? undefined} size={44} />
        ) : (
          <Icon name={SERVICES[r.service].icon as never} size={26} color={on ? colors.cream : colors.brick} />
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, on && styles.cream]}>{SERVICES[r.service].name}</Text>
          <Text style={[styles.fine, { color: sub }]}>{when}</Text>
        </View>
        <Icon name="chevron-right" size={22} color={sub} />
      </Row>
      <View style={[styles.pill, st.todo ? { backgroundColor: colors.brick } : { backgroundColor: on ? colors.cream : colors.creamDeep }]}>
        <Text style={[styles.pillText, st.todo && styles.cream]}>{st.text}</Text>
      </View>
    </Card>
  );
}

/** Job board card: what it is, what it pays, where, when. */
export function BoardCard({ r, specialty, pay, onAccept }: { r: JobRequest; specialty: boolean; pay: number; onAccept: () => void }) {
  return (
    <Card style={[{ gap: 12 }, specialty && styles.match]}>
      <Row gap={12}>
        <Icon name={SERVICES[r.service].icon as never} size={26} color={colors.brick} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>{SERVICES[r.service].name}</Text>
          <Text style={styles.body}>{carText(r)}</Text>
        </View>
        <Text style={styles.price}>{fmtMoney(pay * 100)}</Text>
      </Row>
      <Text style={styles.fine}>
        {r.location}
        {r.distanceMiles != null ? ` · ${r.distanceMiles} mi` : ''} · {fmtAgo(r.createdAt)}
        {specialty ? ' · Your specialty' : ''}
      </Text>
      <WindowLines windows={r.windows} />
      <Button title="Accept" onPress={onAccept} />
    </Card>
  );
}

/** Mechanic: an accepted or started job. */
export function AcceptedRow({ r, payment, onPress }: { r: JobRequest; payment?: JobPayment; onPress: () => void }) {
  const held = payment?.status === 'held' || !r.driverId;
  const next = r.status === 'in_progress' ? 'Finish job' : held ? 'Payment held' : 'Card needed';
  return (
    <Card onPress={onPress} style={[{ gap: 12 }, styles.navy]}>
      <Row gap={12}>
        <Icon name={SERVICES[r.service].icon as never} size={26} color={colors.cream} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, styles.cream]}>
            {SERVICES[r.service].name} · {carText(r)}
          </Text>
          <Text style={[styles.fine, { color: colors.mutedOnNavy }]}>
            {r.driverName} · {r.location}
          </Text>
          <Text style={[styles.window, styles.cream]}>
            {r.status === 'in_progress' && r.startedAt ? `Started ${fmtStamp(r.startedAt)}` : r.acceptedWindow ? `Arrive ${fmtWindow(r.acceptedWindow)}` : ''}
          </Text>
          <Text style={[styles.fine, { color: colors.mutedOnNavy }]}>{preexistingSummary(r.preexisting)}</Text>
        </View>
        <Icon name="chevron-right" size={22} color={colors.mutedOnNavy} />
      </Row>
      <View style={[styles.pill, { backgroundColor: colors.cream }]}>
        <Text style={styles.pillText}>{next}</Text>
      </View>
    </Card>
  );
}

/** Mechanic: a finished or cancelled job. */
export function DoneRow({ r, report, payment, onPress }: { r: JobRequest; report?: JobReport; payment?: JobPayment; onPress: () => void }) {
  const todo = report?.status === 'reported';
  const text = todo
    ? `Reply by ${fmtStamp(report.respondBy)}`
    : report?.status === 'responded'
      ? 'Waiting for the driver'
      : report?.status === 'unresolved'
        ? 'Not resolved'
        : report?.status === 'fixed'
          ? 'Fixed'
          : r.status === 'cancelled'
            ? 'Released'
            : payment?.status === 'paid'
              ? 'Paid'
              : payment?.status === 'held'
                ? 'Payment held'
                : 'Done';
  return (
    <Card onPress={onPress} style={{ gap: 10 }}>
      <Row gap={12}>
        <Icon name={SERVICES[r.service].icon as never} size={24} color={colors.brick} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>
            {SERVICES[r.service].name} · {carText(r)}
          </Text>
          <Text style={styles.fine}>
            {r.driverName}
            {r.completedAt ? ` · ${fmtStamp(r.completedAt)}` : ''}
            {r.rating ? ` · ${r.rating}★` : ''}
          </Text>
        </View>
        <Icon name="chevron-right" size={22} color={colors.muted} />
      </Row>
      <View style={[styles.pill, { backgroundColor: todo ? colors.brick : colors.creamDeep }]}>
        <Text style={[styles.pillText, todo && styles.cream]}>{text}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  navy: { backgroundColor: colors.navy, borderColor: colors.navy },
  cream: { color: colors.cream },
  title: { fontFamily: fonts.bold, fontSize: 16.5, color: colors.ink },
  body: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  fine: { fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, color: colors.muted },
  window: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  price: { fontFamily: fonts.extrabold, fontSize: 22, color: colors.ink },
  match: { borderWidth: 2, borderColor: colors.brick },
  pill: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 },
  pillText: { fontFamily: fonts.bold, fontSize: 13, color: colors.ink },
});
