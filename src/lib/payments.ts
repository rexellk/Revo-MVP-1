import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { FunctionsHttpError } from '@supabase/supabase-js';
import type { JobPayment } from '../data/types';
import { supabase } from './supabase';

// MVP3 payment hold, Stripe TEST MODE (see supabase/functions/payments and
// supabase/migrations/20261202000000_payment_hold.sql). The app never talks to Stripe or writes a
// payment itself: it reads job_payments (RLS: the job's driver and mechanic) and asks the
// "payments" Edge Function to hold, sync, confirm or cancel.

type Row = {
  job_id: string;
  amount_cents: number;
  status: JobPayment['status'];
  card_brand: string | null;
  card_last4: string | null;
  held_at: string | null;
  paid_at: string | null;
  released_at: string | null;
};

const toPayment = (r: Row): JobPayment => ({
  jobId: r.job_id,
  amountCents: r.amount_cents,
  status: r.status,
  cardBrand: r.card_brand,
  cardLast4: r.card_last4,
  heldAt: r.held_at,
  paidAt: r.paid_at,
  releasedAt: r.released_at,
});

/** This job's payment, or null if the driver hasn't started one. */
export async function fetchPayment(jobId: string): Promise<JobPayment | null> {
  const { data, error } = await supabase.from('job_payments').select('*').eq('job_id', jobId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toPayment(data as Row) : null;
}

/** Every payment I can see, keyed by job id. */
export async function fetchPayments(): Promise<Record<string, JobPayment>> {
  const { data, error } = await supabase.from('job_payments').select('*');
  if (error) throw new Error(error.message);
  return Object.fromEntries((data as Row[]).map((r) => [r.job_id, toPayment(r)]));
}

async function call(action: 'hold' | 'sync' | 'confirm' | 'cancel', jobId: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke('payments', { body: { action, jobId, ...extra } });
  if (error) {
    let message = error.message;
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      if (body?.error) message = body.error;
    }
    throw new Error(message);
  }
  return data as (Row & { url?: string }) | null;
}

/** Where Stripe Checkout sends the driver back to: this job's status screen. */
function returnUrl(jobId: string) {
  if (Platform.OS === 'web') return `${window.location.origin}/request/${jobId}`;
  return Linking.createURL(`/request/${jobId}`);
}

/** Opens Stripe Checkout (test mode) to hold the job price on the driver's card. */
export async function holdPayment(jobId: string): Promise<void> {
  const res = await call('hold', jobId, { returnUrl: returnUrl(jobId) });
  if (!res?.url) throw new Error('Could not open the card screen.');
  if (Platform.OS === 'web') window.location.assign(res.url);
  else await Linking.openURL(res.url);
}

/** Refreshes a pending or held payment from Stripe. Returns the updated payment. */
export async function syncPayment(jobId: string): Promise<JobPayment | null> {
  const res = await call('sync', jobId);
  return res?.job_id ? toPayment(res) : null;
}

/** Driver confirms the finished job: the held payment goes through. */
export const confirmJobPayment = (jobId: string) => call('confirm', jobId);

/** Driver cancels before the job is done: the hold is released and the job is cancelled. */
export const cancelJob = (jobId: string) => call('cancel', jobId);

/** "$90", "$90.50". */
export const fmtMoney = (cents: number) => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;

export const cardText = (p: Pick<JobPayment, 'cardBrand' | 'cardLast4'>) =>
  p.cardLast4 ? `${p.cardBrand ? p.cardBrand[0].toUpperCase() + p.cardBrand.slice(1) : 'Card'} •••• ${p.cardLast4}` : 'your card';
