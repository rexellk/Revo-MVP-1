// MVP3 payment hold. Stripe TEST MODE ONLY: refuses to run with anything but an sk_test_ key.
//
// POST { action, jobId, returnUrl? } with the signed-in user's JWT.
//   hold     driver, job accepted   -> Stripe Checkout (manual capture) URL. Card is authorized, not charged.
//   sync     either side            -> refreshes a pending/held payment from Stripe (after Checkout returns)
//   confirm  driver, job completed  -> captures the hold: the payment goes through
//   cancel   driver, before done    -> cancels the hold (released, not charged) and cancels the job
//
// Secrets: STRIPE_SECRET_KEY (sk_test_...). SUPABASE_URL and the service key are provided by Supabase.
// This prototype captures into the REVO test account; paying out to each mechanic needs Stripe Connect.

import { createClient } from 'npm:@supabase/supabase-js@2';

const STRIPE_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? (JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default as string);

const SERVICE_NAMES: Record<string, string> = {
  oil: 'Oil change',
  fluids: 'Fluid service',
  brakes: 'Brake pads',
  battery: 'Battery',
  bulbs: 'Bulb replacement',
  tires: 'Tire swap',
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

class Fail extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

async function stripe(path: string, params?: Record<string, string>, method = 'POST') {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${STRIPE_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params ? new URLSearchParams(params) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Fail(json.error?.message ?? 'Stripe error', 502);
  return json;
}

const okReturnUrl = (u: unknown): u is string => typeof u === 'string' && /^(https?|revo|exp):\/\//.test(u) && u.length < 500;
const withParam = (u: string, k: string, v: string) => `${u}${u.includes('?') ? '&' : '?'}${k}=${v}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (!STRIPE_KEY.startsWith('sk_test_')) throw new Fail('Payments are a demo and need a Stripe TEST key (sk_test_...). Live keys are refused.', 500);

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data: auth } = await admin.auth.getUser(token);
    const user = auth.user;
    if (!user) throw new Fail('Sign in again.', 401);

    const { action, jobId, returnUrl } = await req.json();
    const { data: job } = await admin.from('job_requests').select('*').eq('id', jobId).maybeSingle();
    if (!job || (job.driver_id !== user.id && job.accepted_by !== user.id)) throw new Fail('Job not found.', 404);
    const isDriver = job.driver_id === user.id;
    const { data: pay } = await admin.from('job_payments').select('*').eq('job_id', jobId).maybeSingle();

    // Insert the first time (hold), plain update after that.
    const save = async (fields: Record<string, unknown>) => {
      const q = pay
        ? admin.from('job_payments').update(fields).eq('job_id', jobId)
        : admin.from('job_payments').insert({ job_id: jobId, ...fields });
      const { data, error } = await q.select().single();
      if (error) throw new Fail(error.message, 500);
      return data;
    };

    // ---------- hold: open Stripe Checkout for the job price ----------
    if (action === 'hold') {
      if (!isDriver) throw new Fail('Only the driver adds the card.');
      if (job.status !== 'accepted') throw new Fail('You can hold the payment once a mechanic accepts, before the job starts.');
      if (pay && pay.status !== 'pending') throw new Fail('This job already has a payment.');
      if (!job.price_cents) throw new Fail('This job has no price yet.');
      if (!okReturnUrl(returnUrl)) throw new Fail('Missing return address.');
      const session = await stripe('checkout/sessions', {
        mode: 'payment',
        submit_type: 'book', // button reads "Book", not "Pay": the card is only held
        'payment_method_types[0]': 'card',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(job.price_cents),
        'line_items[0][price_data][product_data][name]': `${SERVICE_NAMES[job.service] ?? 'Job'} by ${job.accepted_name} (held until you confirm)`,
        'payment_intent_data[capture_method]': 'manual',
        'payment_intent_data[metadata][job_id]': jobId,
        'metadata[job_id]': jobId,
        'custom_text[submit][message]':
          'REVO DEMO: Stripe test mode, no real money. Use test card 4242 4242 4242 4242, any future date, any CVC. Your card is only held now and charged when you confirm the job.',
        success_url: withParam(returnUrl, 'payment', 'done'),
        cancel_url: returnUrl,
      });
      await save({ amount_cents: job.price_cents, status: 'pending', checkout_session_id: session.id, payment_intent_id: null });
      return reply({ url: session.url });
    }

    // ---------- cancel: before the job is done, release the hold and cancel the job ----------
    if (action === 'cancel') {
      if (!isDriver) throw new Fail('Only the driver can cancel here.');
      if (!['accepted', 'in_progress'].includes(job.status)) throw new Fail('Only a job that isn’t done yet can be cancelled.');
      if (pay?.status === 'held' && pay.payment_intent_id) {
        await stripe(`payment_intents/${pay.payment_intent_id}/cancel`);
      } else if (pay?.status === 'pending' && pay.checkout_session_id) {
        await stripe(`checkout/sessions/${pay.checkout_session_id}/expire`).catch(() => null); // already expired is fine
      }
      const released = pay ? await save({ status: 'released', released_at: new Date().toISOString() }) : null;
      const { error } = await admin.from('job_requests').update({ status: 'cancelled' }).eq('id', jobId);
      if (error) throw new Fail(error.message, 500);
      return reply(released);
    }

    if (!pay) throw new Fail('No payment on this job yet.');

    // ---------- sync: Checkout finished? hold expired? ----------
    if (action === 'sync') {
      if (pay.status === 'pending' && pay.checkout_session_id) {
        const session = await stripe(`checkout/sessions/${pay.checkout_session_id}`, undefined, 'GET');
        if (session.status === 'complete' && session.payment_intent) {
          const pi = await stripe(`payment_intents/${session.payment_intent}?expand[]=latest_charge`, undefined, 'GET');
          if (pi.status === 'requires_capture') {
            const card = pi.latest_charge?.payment_method_details?.card;
            return reply(await save({ status: 'held', payment_intent_id: pi.id, card_brand: card?.brand ?? null, card_last4: card?.last4 ?? null, held_at: new Date().toISOString() }));
          }
        }
      } else if (pay.status === 'held' && pay.payment_intent_id) {
        // Card holds expire after about 7 days; Stripe then cancels the PaymentIntent.
        const pi = await stripe(`payment_intents/${pay.payment_intent_id}`, undefined, 'GET');
        if (pi.status === 'canceled') return reply(await save({ status: 'released', released_at: new Date().toISOString() }));
      }
      return reply(pay);
    }

    // ---------- confirm: the driver confirms the job, the hold is captured ----------
    if (action === 'confirm') {
      if (!isDriver) throw new Fail('Only the driver confirms the job.');
      if (job.status !== 'completed') throw new Fail('Confirm once the mechanic marks the job done.');
      if (pay.status !== 'held') throw new Fail(pay.status === 'paid' ? 'Already paid.' : 'There is no held payment to confirm.');
      await stripe(`payment_intents/${pay.payment_intent_id}/capture`);
      return reply(await save({ status: 'paid', paid_at: new Date().toISOString() }));
    }

    throw new Fail('Unknown action.');
  } catch (e) {
    const status = e instanceof Fail ? e.status : 500;
    return reply({ error: e instanceof Error ? e.message : 'Payment error' }, status);
  }
});
