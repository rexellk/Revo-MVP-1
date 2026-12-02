import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { track } from '../analytics';
import type { JobPayment, JobRequest } from '../data/types';
import { notify } from '../lib/notify';
import { cardText, confirmJobPayment, fmtMoney, holdPayment } from '../lib/payments';
import { colors, fonts, radius, space } from '../theme';
import { Button, Card, Icon, Label, Row } from './ui';

export type PayLabel = 'Payment held' | 'Paid' | 'Released' | 'Card needed';

export function payLabel(p: JobPayment | undefined | null): PayLabel {
  if (p?.status === 'held') return 'Payment held';
  if (p?.status === 'paid') return 'Paid';
  if (p?.status === 'released') return 'Released';
  return 'Card needed';
}

/** The simple status label both sides see. */
export function PaymentPill({ payment, small }: { payment: JobPayment | undefined | null; small?: boolean }) {
  const label = payLabel(payment);
  const dark = label === 'Paid';
  const bg = dark ? colors.ink : label === 'Card needed' ? colors.white : colors.creamDeep;
  return (
    <View style={[styles.pill, { backgroundColor: bg }, label === 'Card needed' && styles.pillOutline, small && { height: 22 }]}>
      <Icon name={label === 'Paid' ? 'check-circle' : label === 'Released' ? 'undo-variant' : label === 'Payment held' ? 'lock-outline' : 'credit-card-outline'} size={12} color={dark ? colors.cream : colors.ink} />
      <Text style={[styles.pillText, { color: dark ? colors.cream : colors.ink }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

/**
 * Payment, driver side: add a card to hold the price, then "Confirm job" once it's done.
 * Mechanic side: read-only status.
 */
export function PaymentCard({
  job,
  payment,
  role,
  onChanged,
}: {
  job: JobRequest;
  payment: JobPayment | null;
  role: 'driver' | 'mechanic';
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState<'hold' | 'confirm' | null>(null);
  const cents = payment?.amountCents ?? job.priceCents;
  if (!cents) return null;
  const price = fmtMoney(cents);
  const mech = (job.acceptedName ?? 'your mechanic').split(' ')[0];
  const status = payment?.status ?? null;
  const needsCard = (!status || status === 'pending') && job.status === 'accepted';

  // No payment yet only matters while the job is accepted (seed jobs finished before payments existed).
  if (!payment && job.status !== 'accepted') return null;

  const hold = async () => {
    setBusy('hold');
    try {
      track('payment_hold_started', { cents });
      await holdPayment(job.id);
    } catch (e) {
      notify('Could not open the card screen', e instanceof Error ? e.message : 'Try again.');
      setBusy(null);
    }
  };

  const confirm = async () => {
    setBusy('confirm');
    try {
      await confirmJobPayment(job.id);
      track('job_confirmed_paid', { cents });
      onChanged();
    } catch (e) {
      notify('Could not confirm', e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(null);
    }
  };

  let line: string;
  if (role === 'driver') {
    if (needsCard) line = `Your card is held, not charged. ${mech} is paid only when you confirm the job.`;
    else if (status === 'held') line = job.status === 'completed' ? `${mech} marked the job done. Confirm to pay.` : `Held on ${cardText(payment!)}. Charged only when you confirm the job.`;
    else if (status === 'paid') line = `Paid to ${mech} with ${cardText(payment!)}.`;
    else if (status === 'released') line = 'The hold was released. You weren’t charged.';
    else line = 'Waiting for your card.';
  } else {
    if (needsCard || status === 'pending') line = 'Waiting for the driver to add a card. Start once the payment is held.';
    else if (status === 'held') line = job.status === 'completed' ? 'Paid to you when the driver confirms the job.' : 'The driver’s card is held. You’re paid when they confirm the job.';
    else if (status === 'paid') line = 'The driver confirmed the job. Payment sent.';
    else line = 'The driver cancelled. The hold was released.';
  }

  return (
    <Card style={[{ gap: 12 }, role === 'driver' && (needsCard || (status === 'held' && job.status === 'completed')) && styles.focus]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <Label>{role === 'driver' ? 'Payment' : 'Your pay'}</Label>
          <Text style={styles.price}>{price}</Text>
        </View>
        <PaymentPill payment={payment} />
      </Row>
      <Text style={styles.body}>{line}</Text>

      {role === 'driver' && needsCard ? (
        <>
          <Button title={`Add card to hold ${price}`} icon="credit-card-outline" loading={busy === 'hold'} onPress={hold} />
          <Row gap={6} style={styles.demo}>
            <Icon name="flask-outline" size={14} color={colors.muted} />
            <Text style={styles.demoText}>Demo: Stripe test mode, no real money. Use card 4242 4242 4242 4242, any future date, any CVC.</Text>
          </Row>
        </>
      ) : null}

      {role === 'driver' && status === 'held' && job.status === 'completed' ? (
        <Button title="Confirm job" icon="check" loading={busy === 'confirm'} onPress={confirm} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  price: { fontFamily: fonts.extrabold, fontSize: 26, color: colors.ink, marginTop: 2 },
  body: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink },
  focus: { borderWidth: 2, borderColor: colors.ink },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: radius.pill, paddingHorizontal: 10, height: 26 },
  pillOutline: { borderWidth: 1.5, borderColor: colors.ink },
  pillText: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8 },
  demo: { alignItems: 'flex-start', backgroundColor: colors.surface, borderRadius: radius.sm, padding: space.sm },
  demoText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, lineHeight: 17, color: colors.muted },
});
