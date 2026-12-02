-- MVP3 demo data: 3 verified seed mechanics, 1 demo driver, and sample job requests.
--
-- The accounts themselves are created through normal sign-up: sign in once in the app with each
-- number + code 123456 before running this. The app's demo login turns (734) 555-0101 into the
-- account 17345550101@phone.revo-mvp1.app (src/lib/auth.ts), which is what this file looks up.
--   (734) 555-0100  Alex T.    driver
--   (734) 555-0101  Sammy L.   mechanic, Honda / Toyota / Ford
--   (734) 555-0102  Dana R.    mechanic, German
--   (734) 555-0103  Marcus D.  mechanic, Toyota / Honda
-- Profile photos are uploaded to profile-photos/<user id>/photo-seed.jpg.
--
-- Safe to re-run: profiles upsert, and sample jobs are only added when none are open.
-- To refresh the sample jobs (their windows are relative to when this runs), first run:
--   delete from public.job_requests
--   where driver_id is null or driver_id = (select id from auth.users where email = '17345550100@phone.revo-mvp1.app');

create temporary table seed_mechanics (digits text, display_name text, legal_name text, bio text, area text, radius int, years int, specialties text[], ase text, state text);
insert into seed_mechanics values
  ('17345550101', 'Sammy L.', 'Sammy Lopez',
   'Nine years at an independent shop in Ypsilanti before going on my own. I explain what I see before I touch anything.',
   'Ann Arbor & Ypsilanti', 12, 9, array['honda', 'toyota', 'ford'], 'ASE Certified: Brakes (A5)', 'Michigan certified mechanic: Brakes'),
  ('17345550102', 'Dana R.', 'Dana Reyes',
   'Seven years as a service tech at a VW and Audi dealer. German cars are picky about oil specs, so I bring the right parts the first time.',
   'Ann Arbor', 10, 7, array['german'], 'ASE Certified: Maintenance & Light Repair (G1)', 'Michigan certified mechanic: Engine Tune-up'),
  ('17345550103', 'Marcus D.', 'Marcus Dean',
   'Former dealership tech, 14 years on Toyota and Honda. Weekend and evening jobs around Ann Arbor.',
   'Ann Arbor', 8, 14, array['toyota', 'honda'], 'ASE Certified: Engine Repair (A1)', 'Michigan certified mechanic: Engine Repair');

create temporary table seed_ids as
select m.*, u.id as uid
from seed_mechanics m
join auth.users u on u.email = m.digits || '@phone.revo-mvp1.app';

insert into public.profiles (id, role, legal_name, phone)
select uid, 'revivor', legal_name, '+' || digits from seed_ids
on conflict (id) do update set role = excluded.role, legal_name = excluded.legal_name;

insert into public.revivor_profiles (user_id, display_name, photo_path, bio, area, radius_miles, years_experience, services, specialties)
select uid, display_name, uid || '/photo-seed.jpg', bio, area, radius, years, array['oil', 'brakes', 'battery', 'fluids'], specialties from seed_ids
on conflict (user_id) do update set display_name = excluded.display_name, photo_path = excluded.photo_path, specialties = excluded.specialties;

insert into public.revivor_listings (user_id, service, price_min, price_max, note)
select uid, svc, lo, hi, null
from seed_ids, (values ('oil', 65, 90), ('brakes', 140, 190), ('battery', 40, 60), ('fluids', 50, 80)) as l(svc, lo, hi)
on conflict (user_id, service) do nothing;

-- Verified by the REVO team (placeholder document paths: these accounts are for the demo only).
insert into public.verification_submissions (user_id, id_photo_path, selfie_path, ase_certificates, id_status, ase_status, reviewed_by, reviewed_at)
select uid, uid || '/seed/id.jpg', uid || '/seed/selfie.jpg', jsonb_build_array(jsonb_build_object('name', ase, 'path', uid || '/seed/ase.pdf')),
       'verified', 'verified', 'REVO team (demo seed)', now()
from seed_ids s
where not exists (select 1 from public.verification_submissions v where v.user_id = s.uid);

insert into public.credential_uploads (user_id, kind, name, path, status, reviewed_by, reviewed_at)
select uid, 'state', state, uid || '/seed/mi-cert.pdf', 'verified', 'REVO team (demo seed)', now()
from seed_ids s
where not exists (select 1 from public.credential_uploads c where c.user_id = s.uid and c.kind = 'state');

-- The demo driver gets a driver account row.
insert into public.profiles (id, role, legal_name, phone)
select id, 'driver', 'Alex Thompson', '+17345550100' from auth.users where email = '17345550100@phone.revo-mvp1.app'
on conflict (id) do nothing;

-- ---------- sample job requests ----------
-- w(day, from, to): one availability window in Ann Arbor time, `day` days from today.
create or replace function pg_temp.w(day int, from_h int, to_h int) returns jsonb language sql as $$
  select jsonb_build_object(
    'start', ((date_trunc('day', now() at time zone 'America/Detroit') + make_interval(days => day, hours => from_h)) at time zone 'America/Detroit'),
    'end',   ((date_trunc('day', now() at time zone 'America/Detroit') + make_interval(days => day, hours => to_h)) at time zone 'America/Detroit'))
$$;

create temporary table seed_jobs as
select * from (values
  -- open: sample drivers (no account)
  (null::text, 'Maya K.',   'toyota', 'Camry',   2015, 'oil',     'Burns Park, Ann Arbor',     1.8, jsonb_build_array(pg_temp.w(0, 14, 18)), interval '8 minutes',  null::text),
  (null,       'Jordan P.', 'german', 'Jetta',   2019, 'bulbs',   'Kerrytown, Ann Arbor',      1.2, jsonb_build_array(pg_temp.w(1, 9, 12), pg_temp.w(1, 17, 20)), interval '25 minutes', null),
  (null,       'Priya S.',  'ford',   'Escape',  2016, 'battery', 'Ypsilanti',                 6.4, jsonb_build_array(pg_temp.w(0, 16, 20)), interval '41 minutes', null),
  (null,       'Chris W.',  'honda',  'Accord',  2018, 'fluids',  'North Campus, Ann Arbor',   3.1, jsonb_build_array(pg_temp.w(1, 12, 16), pg_temp.w(2, 8, 11)), interval '1 hour 10 minutes', null),
  (null,       'Sam R.',    'gm',     'Malibu',  2014, 'brakes',  'Old West Side, Ann Arbor',  2.2, jsonb_build_array(pg_temp.w(2, 8, 12)), interval '2 hours', null),
  -- accepted: Sammy already has a job this afternoon (so accepting Maya's shows the overlap warning)
  (null,       'Taylor B.', 'honda',  'CR-V',    2017, 'oil',     'Downtown Ann Arbor',        0.9, jsonb_build_array(pg_temp.w(0, 12, 16)), interval '3 hours', '17345550101'),
  -- the demo driver's own request, accepted by Marcus
  ('17345550100', 'Alex T.', 'honda',  'Civic',   2017, 'oil',     'Central Campus, Ann Arbor', 1.5, jsonb_build_array(pg_temp.w(1, 10, 14)), interval '5 hours', '17345550103')
) as j(driver_digits, driver_name, car_make, car_model, car_year, service, location, distance, windows, age, mechanic_digits);

insert into public.job_requests (driver_id, driver_name, car_make, car_model, car_year, service, location, distance_miles, windows, created_at,
                                 status, accepted_by, accepted_name, accepted_photo_path, accepted_window, accepted_at)
select d.id, j.driver_name, j.car_make, j.car_model, j.car_year, j.service, j.location, j.distance, j.windows, now() - j.age,
       case when m.uid is null then 'open' else 'accepted' end,
       m.uid, m.display_name, m.uid || '/photo-seed.jpg', case when m.uid is null then null else j.windows -> 0 end,
       case when m.uid is null then null else now() - j.age + interval '4 minutes' end
from seed_jobs j
left join auth.users d on d.email = j.driver_digits || '@phone.revo-mvp1.app'
left join seed_ids m on m.digits = j.mechanic_digits
where not exists (select 1 from public.job_requests where status = 'open' and driver_id is null);
