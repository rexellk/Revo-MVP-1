-- Demo reset. Paste into the Supabase SQL Editor and click Run, on Dec 8 or 9.
-- Safe to run again before each rehearsal: it clears Alex's jobs and makes every date current.
-- It deletes every account except the four demo accounts (step 4).
begin;

create temporary table t on commit drop as
select
  (select id from auth.users where email = '17345550100@phone.revo-mvp1.app') as alex,
  (select id from auth.users where email = '17345550101@phone.revo-mvp1.app') as sammy,
  now() - interval '4 days' - (select completed_at from public.job_requests where id = '5eed0000-0000-4000-8000-000000000001') as shift;

-- 1. Alex's leftover jobs (keeps the three sample finished jobs). Payments, photos and reports go with them.
delete from public.job_requests where driver_id = (select alex from t) and id::text not like '5eed0000-%';

-- 2. Sample jobs back on the Board with current times. Taylor's stays with Sammy.
update public.job_requests j set
  status = case when j.driver_name = 'Taylor B.' then 'accepted' else 'open' end,
  accepted_by = case when j.driver_name = 'Taylor B.' then (select sammy from t) end,
  accepted_name = case when j.driver_name = 'Taylor B.' then 'Sammy L.' end,
  accepted_photo_path = case when j.driver_name = 'Taylor B.' then (select sammy from t) || '/photo-seed.jpg' end,
  accepted_window = case when j.driver_name = 'Taylor B.' then w.win end,
  accepted_at = case when j.driver_name = 'Taylor B.' then now() end,
  windows = jsonb_build_array(w.win), created_at = now() - v.ago,
  preexisting = null, preexisting_at = null, started_at = null, completed_at = null, rating = null, rated_at = null,
  price_cents = case when j.driver_name = 'Taylor B.' then j.price_cents end
from (values
  ('Maya K.', 0, 14, 18, interval '8 minutes'), ('Jordan P.', 1, 9, 12, interval '25 minutes'),
  ('Priya S.', 0, 16, 20, interval '41 minutes'), ('Chris W.', 1, 12, 16, interval '70 minutes'),
  ('Sam R.', 2, 8, 12, interval '2 hours'), ('Taylor B.', 0, 12, 16, interval '3 hours')
) as v(name, day, a, b, ago)
cross join lateral (
  select jsonb_build_object(
    'start', (date_trunc('day', now() at time zone 'America/Detroit') + make_interval(days => v.day, hours => v.a)) at time zone 'America/Detroit',
    'end', (date_trunc('day', now() at time zone 'America/Detroit') + make_interval(days => v.day, hours => v.b)) at time zone 'America/Detroit') as win
) w
where j.driver_id is null and j.id::text not like '5eed0000-%' and j.driver_name = v.name;

-- 3. Sample finished jobs, photos and reports: make the dates recent. Dana is back to 2 unresolved,
--    with a third report waiting (for the "skip 48 hours" demo).
update public.job_requests set
  created_at = created_at + t.shift, accepted_at = accepted_at + t.shift, preexisting_at = preexisting_at + t.shift,
  started_at = started_at + t.shift, completed_at = completed_at + t.shift, rated_at = rated_at + t.shift
from t where id::text like '5eed0000-%';
update public.job_photos p set taken_at = p.taken_at + t.shift from t where p.job_id::text like '5eed0000-%';
update public.job_reports r set
  created_at = r.created_at + t.shift, respond_by = r.respond_by + t.shift,
  responded_at = r.responded_at + t.shift, resolved_at = r.resolved_at + t.shift
from t where r.job_id::text like '5eed0000-%';
update public.job_reports set status = 'reported', outcome = null, response = null, responded_at = null, resolved_at = null,
  created_at = now() - interval '18 hours', respond_by = now() + interval '30 hours'
where id = '5eed0000-0000-4000-9000-000000000003';
delete from public.job_photos where report_id = '5eed0000-0000-4000-9000-000000000003' and kind = 'response';

-- 4. Every account except the four demo accounts (test sign-ups, old tests). Their jobs and
--    profiles go with them. Only for the demo project: never run this on real users.
delete from auth.users where email not in (
  '17345550100@phone.revo-mvp1.app', -- Alex, driver
  '17345550101@phone.revo-mvp1.app', -- Sammy, mechanic
  '17345550102@phone.revo-mvp1.app', -- Dana, mechanic
  '17345550103@phone.revo-mvp1.app'  -- Marcus, mechanic
);

commit;
