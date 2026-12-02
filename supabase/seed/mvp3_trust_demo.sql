-- MVP3 trust-layer demo data. Run after mvp3_demo.sql (it needs the seeded accounts).
--
--   Alex T. (driver, 734-555-0100) sees:
--     * 5eed...0001  Oil change by Sammy, 4 days ago: all photos, rated 5. "Report a problem" is open.
--     * 5eed...0002  Brakes by Sammy, 12 days ago: problem reported, Sammy fixed it, Alex confirmed.
--     * 5eed...0003  Oil change by Dana, 2 days ago: leak reported, waiting on Dana (48h clock running).
--                    Tap "Fast-forward 48 hours" and Dana reaches 3 unresolved reports: suspended.
--   Dana R. already has 2 unresolved reports (one declined, one with no response): close to suspension.
--   Marcus D. has 1 unresolved report (driver said it still wasn't fixed).
--   Sammy L. has 0 unresolved and 1 fixed (fixed reports don't count against anyone).
--
-- Part 1 below creates the jobs and reports. Part 2 attaches photos: first upload the images in
-- scratchpad seedphotos/ into job-photos/5eed0000-0000-4000-8000-000000000001/seed-<name>.jpg while
-- signed in as Sammy (the storage policy only lets the job's mechanic or driver upload there).
-- Seed jobs use fixed ids, so re-running skips anything that already exists.
-- To reset: delete from public.job_requests where id::text like '5eed0000-%';

-- ---------- part 1: completed jobs + reports ----------
create temporary table seed_people as
select
  (select id from auth.users where email = '17345550100@phone.revo-mvp1.app') as alex,
  (select user_id from public.revivor_profiles rp join auth.users u on u.id = rp.user_id where u.email = '17345550101@phone.revo-mvp1.app') as sammy,
  (select user_id from public.revivor_profiles rp join auth.users u on u.id = rp.user_id where u.email = '17345550102@phone.revo-mvp1.app') as dana,
  (select user_id from public.revivor_profiles rp join auth.users u on u.id = rp.user_id where u.email = '17345550103@phone.revo-mvp1.app') as marcus;

create temporary table seed_trust_jobs (n int, for_alex boolean, driver_name text, make text, model text, yr int, service text,
  location text, miles numeric, mech text, days_ago numeric, rating int, preexisting jsonb);
insert into seed_trust_jobs values
  (1, true,  'Alex T.',  'honda',  'Civic',   2017, 'oil',     'Kerrytown, Ann Arbor',    1.2, 'sammy',  4,   5,
     '{"check_engine": false, "warning_lights": false, "leak": false, "recent_work": false, "note": null}'),
  (2, true,  'Alex T.',  'honda',  'Civic',   2017, 'brakes',  'Kerrytown, Ann Arbor',    1.2, 'sammy',  12,  4,
     '{"check_engine": true, "warning_lights": false, "leak": false, "recent_work": false, "note": "Check engine light has been on since summer."}'),
  (3, true,  'Alex T.',  'honda',  'Civic',   2017, 'oil',     'Kerrytown, Ann Arbor',    1.2, 'dana',   2,   3,
     '{"check_engine": false, "warning_lights": false, "leak": false, "recent_work": false, "note": null}'),
  (4, false, 'Ken M.',   'german', 'Golf',    2016, 'oil',     'Downtown, Ann Arbor',     0.9, 'dana',   20,  2, null),
  (5, false, 'Rita V.',  'german', 'Tiguan',  2019, 'battery', 'Burns Park, Ann Arbor',   1.8, 'dana',   15,  null, null),
  (6, false, 'Grace H.', 'german', 'A4',      2018, 'bulbs',   'North Campus, Ann Arbor', 3.1, 'dana',   25,  5, null),
  (7, false, 'Leo G.',   'toyota', 'Corolla', 2015, 'brakes',  'Ypsilanti',               6.4, 'marcus', 9,   2, null),
  (8, false, 'Owen B.',  'toyota', 'RAV4',    2020, 'oil',     'Central Campus, Ann Arbor', 1.5, 'marcus', 6, 5, null),
  (9, false, 'Nina P.',  'honda',  'Pilot',   2017, 'fluids',  'Downtown, Ann Arbor',     0.9, 'sammy',  18,  5, null);

insert into public.job_requests (id, driver_id, driver_name, car_make, car_model, car_year, service, location, distance_miles,
  windows, status, accepted_by, accepted_name, accepted_photo_path, accepted_window, accepted_at, created_at,
  preexisting, preexisting_at, started_at, completed_at, rating, rated_at)
select
  ('5eed0000-0000-4000-8000-00000000000' || j.n)::uuid,
  case when j.for_alex then p.alex end,
  j.driver_name, j.make, j.model, j.yr, j.service, j.location, j.miles,
  jsonb_build_array(w.win), 'completed', rp.user_id, rp.display_name, rp.photo_path, w.win,
  done_at - interval '1 day', done_at - interval '1 day 2 hours',
  j.preexisting, case when j.preexisting is not null then done_at - interval '20 hours' end,
  done_at - interval '50 minutes', done_at, j.rating, case when j.rating is not null then done_at + interval '3 hours' end
from seed_trust_jobs j
cross join seed_people p
cross join lateral (select now() - make_interval(secs => (j.days_ago * 86400)::double precision) as done_at) t
cross join lateral (select jsonb_build_object('start', done_at - interval '2 hours', 'end', done_at + interval '2 hours') as win) w
join public.revivor_profiles rp on rp.user_id = case j.mech when 'sammy' then p.sammy when 'dana' then p.dana else p.marcus end
on conflict (id) do nothing;

insert into public.job_reports (id, job_id, driver_id, revivor_id, reason, note, status, respond_by, response, responded_at, outcome, resolved_at, created_at)
select r.id::uuid, r.job_id::uuid, j.driver_id, j.accepted_by, r.reason, r.note, r.status,
  now() + r.respond_by_in, r.response, now() + r.responded_in, r.outcome, now() + r.resolved_in, now() + r.created_in
from (values
  -- Sammy fixed it, Alex confirmed: doesn't count against him.
  ('5eed0000-0000-4000-9000-000000000002', '5eed0000-0000-4000-8000-000000000002', 'came_back',
   'Brakes started squealing again about a week later, mostly when backing out of the driveway.',
   'fixed', interval '-9 days' + interval '48 hours',
   'Came back Thursday and re-seated the pads with new shims. No charge. Squeal is gone on my test drive.',
   interval '-8 days', null, interval '-7 days', interval '-9 days'),
  -- Waiting on Dana. Fast-forward to make it her 3rd unresolved report.
  ('5eed0000-0000-4000-9000-000000000003', '5eed0000-0000-4000-8000-000000000003', 'leak',
   'Saw a few drops under the engine the next morning, right where the oil was changed.',
   'reported', interval '30 hours', null, null, null, null, interval '-18 hours'),
  -- Dana declined.
  ('5eed0000-0000-4000-9000-000000000004', '5eed0000-0000-4000-8000-000000000004', 'not_done',
   'Oil level was still low when I checked it at home.',
   'unresolved', interval '-17 days', 'I topped it off correctly. Not coming back out for this.',
   interval '-18 days', 'declined', interval '-18 days', interval '-19 days'),
  -- Dana never responded.
  ('5eed0000-0000-4000-9000-000000000005', '5eed0000-0000-4000-8000-000000000005', 'damage',
   'There is a new scratch on the bumper below the hood latch after the battery swap.',
   'unresolved', interval '-12 days', null, null, 'no_response', interval '-12 days', interval '-14 days'),
  -- Marcus responded, driver said it still wasn't fixed.
  ('5eed0000-0000-4000-9000-000000000007', '5eed0000-0000-4000-8000-000000000007', 'came_back',
   'Grinding noise from the front left wheel is back.',
   'unresolved', interval '-5 days', 'Probably the rotor. You should take it to a shop.',
   interval '-6 days', 'not_fixed', interval '-5 days', interval '-7 days')
) as r(id, job_id, reason, note, status, respond_by_in, response, responded_in, outcome, resolved_in, created_in)
join public.job_requests j on j.id = r.job_id::uuid
on conflict (id) do nothing;

-- ---------- part 2: photos (after the uploads described above) ----------
-- Every seed job points at the same 10 demo images in job 0001's folder. Readable by each job's
-- driver and mechanic because the storage policy follows job_photos rows.
insert into public.job_photos (job_id, report_id, kind, slot, path, uploaded_by, taken_at)
select j.id, null, s.kind, s.slot, '5eed0000-0000-4000-8000-000000000001/seed-' || s.file || '.jpg', j.accepted_by,
  case when s.kind = 'before' then j.started_at - interval '3 minutes' else j.completed_at - interval '2 minutes' end
from public.job_requests j
cross join lateral (
  select * from (values
    ('before', 'odometer', 'odometer'), ('before', 'dashboard', 'dashboard'),
    ('after', 'dipstick', 'dipstick'), ('after', 'drain_plug', 'drain_plug'), ('after', 'oil_filter', 'oil_filter'),
    ('after', 'main_part', 'brake_pads'), ('after', 'main_part', 'main_part'), ('after', 'receipt', 'receipt')
  ) v(kind, slot, file)
  where v.slot = any (private.required_slots(j.service, v.kind))
    and (v.slot <> 'main_part' or v.file = case when j.service = 'brakes' then 'brake_pads' else 'main_part' end)
) s
where j.id::text like '5eed0000-%'
  and not exists (select 1 from public.job_photos p where p.job_id = j.id);

insert into public.job_photos (job_id, report_id, kind, slot, path, uploaded_by, taken_at)
select r.job_id, r.id, x.kind, 'photo', '5eed0000-0000-4000-8000-000000000001/seed-' || x.file || '.jpg',
  case when x.kind = 'report' then r.driver_id else r.revivor_id end,
  case when x.kind = 'report' then r.created_at else r.responded_at end
from public.job_reports r
join (values
  ('5eed0000-0000-4000-9000-000000000003', 'report', 'leak'),
  ('5eed0000-0000-4000-9000-000000000002', 'response', 'squeal_fix')
) x(report_id, kind, file) on x.report_id::uuid = r.id
where not exists (select 1 from public.job_photos p where p.report_id = r.id);
