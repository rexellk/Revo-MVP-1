import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import type { JobPayment, JobRequest } from '../data/types';
import { cardText, fmtMoney } from '../lib/payments';
import { useStore } from '../store';
import { colors, fonts } from '../theme';
import { payStatus, StatusPill } from './status';
import { Card, Row } from './ui';

export const needsCard = (job: JobRequest, p: JobPayment | null) => job.status === 'accepted' && (!p || p.status === 'pending');
export const canConfirm = (job: JobRequest, p: JobPayment | null) => job.status === 'completed' && p?.status === 'held';

/** The price and where the payment stands. The button that acts on it is at the bottom of the screen. */
export function PaymentCard({ job, payment, role, checking }: { job: JobRequest; payment: JobPayment | null; role: 'driver' | 'mechanic'; checking?: boolean }) {
  const demo = useStore((s) => s.demoTools);
  const cents = payment?.amountCents ?? job.priceCents;
  // No payment yet only matters while the job is accepted. Sample jobs have no driver account to pay.
  if (!cents || !job.driverId || (!payment && job.status !== 'accepted')) return null;
  const first = (job.acceptedName ?? 'your mechanic').split(' ')[0];
  const status = payment?.status ?? 'pending';
  const line =
    role === 'driver'
      ? {
          pending: 'Held now. Charged only when you confirm the job.',
          held: job.status === 'completed' ? `${first} finished. Confirm to pay.` : `On ${cardText(payment ?? { cardBrand: null, cardLast4: null })}. Charged only when you confirm.`,
          paid: `Paid to ${first}.`,
          released: 'You weren’t charged.',
        }[status]
      : {
          pending: 'You can start once the driver adds a card.',
          held: 'You’re paid when the driver confirms.',
          paid: 'The driver confirmed the job.',
          released: 'The hold was released.',
        }[status];
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={styles.price}>{fmtMoney(cents)}</Text>
        {checking ? (
          <ActivityIndicator color={colors.brick} accessibilityLabel="Checking your card" />
        ) : (
          <StatusPill {...payStatus(status)} />
        )}
      </Row>
      <Text style={styles.body}>{checking ? 'Checking your card…' : line}</Text>
      {demo && !checking && role === 'driver' && needsCard(job, payment) ? <Text style={styles.body}>Demo card: 4242 4242 4242 4242, any future date, any CVC.</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  price: { fontFamily: fonts.extrabold, fontSize: 28, color: colors.ink },
  body: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 20, color: colors.muted },
});
