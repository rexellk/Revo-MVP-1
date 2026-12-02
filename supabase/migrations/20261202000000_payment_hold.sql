-- MVP3 payment hold (Stripe TEST MODE only). Protects both sides:
--   accepted   -> driver adds a card; Stripe authorizes (holds) the job price, nothing is charged
--   completed  -> driver taps "Confirm job"; the hold is captured (paid)
--   cancelled before done -> the hold is cancelled (released), the driver isn't charged
--
-- job_payments is written only by the "payments" Edge Function (service role), which talks to Stripe.
-- The app can read the row for its own jobs. The price is fixed when the job is accepted, on the server.

-- ---------- the price ----------
alter table public.job_requests add column price_cents int check (price_cents > 0);

-- Top of the mechanic's listed range for the service, or the typical Ann Arbor top price
-- (mirrors TYPICAL_PRICES in src/data/mock.ts) if they don't list it.
create function private.job_price_cents(mechanic uuid, service text)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select 100 * coalesce(
    (select l.price_max from public.revivor_listings l where l.user_id = mechanic and l.service = job_price_cents.service and l.price_max > 0),
    case service when 'oil' then 90 when 'fluids' then 80 when 'brakes' then 200 when 'battery' then 70 when 'bulbs' then 50 else 80 end
  );
$$;
revoke all on function private.job_price_cents(uuid, text) from public, anon, authenticated;

-- Set the price whenever a job gets its mechanic (accept_job_request, demo_accept_job_request).
create function private.set_job_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.accepted_by is not null and new.price_cents is null then
    new.price_cents := private.job_price_cents(new.accepted_by, new.service);
  end if;
  return new;
end;
$$;
revoke all on function private.set_job_price() from public, anon, authenticated;

create trigger job_requests_set_price
before insert or update of accepted_by on public.job_requests
for each row execute function private.set_job_price();

-- Existing accepted / finished jobs get a price too.
update public.job_requests
set price_cents = private.job_price_cents(accepted_by, service)
where accepted_by is not null and price_cents is null;

-- ---------- payments ----------
create table public.job_payments (
  job_id uuid primary key references public.job_requests (id) on delete cascade,
  amount_cents int not null check (amount_cents > 0),
  -- pending: Checkout opened, card not added yet. held: authorized. paid: captured. released: cancelled.
  status text not null default 'pending' check (status in ('pending', 'held', 'paid', 'released')),
  checkout_session_id text,
  payment_intent_id text,
  card_brand text,
  card_last4 text,
  held_at timestamptz,
  paid_at timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger job_payments_updated_at before update on public.job_payments
for each row execute function private.set_updated_at();

alter table public.job_payments enable row level security;
revoke all on public.job_payments from anon, authenticated;
grant select on public.job_payments to authenticated;

create policy "The job's driver and mechanic see its payment" on public.job_payments
for select to authenticated
using (private.job_party(job_id) is not null);

-- ---------- mechanics start only once the driver's card is held ----------
-- (Sample jobs from the seed have no driver account, so they can't hold a card; they're exempt.)
create or replace function public.start_job(request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.job_party(request_id) is distinct from 'mechanic' then
    raise exception 'not_your_job' using hint = 'Only the mechanic on this job can start it.';
  end if;
  if exists (select 1 from public.job_requests j where j.id = request_id and j.driver_id is not null)
     and not exists (select 1 from public.job_payments p where p.job_id = request_id and p.status = 'held') then
    raise exception 'payment_not_held' using hint = 'Wait for the driver to hold the payment before you start.';
  end if;
  if cardinality(private.missing_slots(request_id, 'before')) > 0 then
    raise exception 'photos_missing' using hint = 'Take the odometer and dashboard photos first.';
  end if;
  update public.job_requests set status = 'in_progress', started_at = now()
  where id = request_id and status = 'accepted';
  if not found then
    raise exception 'wrong_step' using hint = 'This job was already started.';
  end if;
end;
$$;
