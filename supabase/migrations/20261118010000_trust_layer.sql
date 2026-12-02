-- MVP3 trust layer ($0): REVO handles no money and takes no liability. Trust comes from proof
-- (pre-existing issues sign-off, before/after photos) and a public track record.
--
--   job_requests   + lifecycle: open -> accepted -> in_progress -> completed (or cancelled)
--                  + driver's "anything already wrong?" sign-off, + driver's 1-5 rating
--   job_photos     before/after photos (mechanic) and report/response photos, in the private
--                  "job-photos" bucket. Only the job's driver and mechanic can see them.
--   job_reports    one problem report per completed job, within 30 days.
--                  reported -> (mechanic has 48h) -> responded -> fixed | unresolved
--                  reported -> unresolved when the mechanic declines or the 48h pass.
--
-- Suspension is computed, never stored: a mechanic with 3 unresolved reports (on this account, or on
-- any account with the same verified legal name) drops off the job board and cannot accept jobs.
-- A report still "reported" after its deadline counts as unresolved, so no scheduled job is needed.
--
-- As before, the app has no UPDATE/INSERT grants on these tables: every state change goes through
-- the SECURITY DEFINER functions below.

-- ---------- job_requests: lifecycle, sign-off, rating ----------
alter table public.job_requests drop constraint job_requests_status_check;
alter table public.job_requests add constraint job_requests_status_check
  check (status in ('open', 'accepted', 'in_progress', 'completed', 'cancelled'));

alter table public.job_requests
  add column preexisting jsonb,          -- {"check_engine": bool, "warning_lights": bool, "leak": bool, "recent_work": bool, "note": text|null}
  add column preexisting_at timestamptz,
  add column started_at timestamptz,
  add column completed_at timestamptz,
  add column rating smallint check (rating between 1 and 5),
  add column rated_at timestamptz,
  add constraint completed_has_time check (status <> 'completed' or completed_at is not null);

create index job_requests_completed_idx on public.job_requests (accepted_by, completed_at desc) where status = 'completed';

-- ---------- helpers ----------
-- 'driver' / 'mechanic' when the caller is on this job, otherwise null.
create function private.job_party(job uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when j.accepted_by = auth.uid() then 'mechanic' when j.driver_id = auth.uid() then 'driver' end
  from public.job_requests j
  where j.id = job;
$$;

-- Same, keyed by a storage folder name (text), so a malformed folder never raises a cast error.
create function private.job_party_for_folder(folder text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when j.accepted_by = auth.uid() then 'mechanic' when j.driver_id = auth.uid() then 'driver' end
  from public.job_requests j
  where j.id::text = folder;
$$;

-- Photos the mechanic must take. Mirrored in src/lib/trust.ts (REQUIRED_PHOTOS).
create function private.required_slots(service text, kind text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case
    when kind = 'before' then array['odometer', 'dashboard']
    when kind = 'after' and service = 'oil' then array['dipstick', 'drain_plug', 'oil_filter', 'receipt']
    when kind = 'after' then array['main_part', 'receipt']
    else array[]::text[]
  end;
$$;

-- Identity = the legal name the REVO team matched to the government ID.
-- (Production would match the ID document number; the prototype doesn't store it.)
create function private.name_key(legal_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(lower(regexp_replace(btrim(coalesce(legal_name, '')), '\s+', ' ', 'g')), '');
$$;

-- ---------- job_photos ----------
create table public.job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.job_requests (id) on delete cascade,
  report_id uuid, -- set for report / response photos (FK added below)
  kind text not null check (kind in ('before', 'after', 'report', 'response')),
  -- before: odometer, dashboard. after: dipstick, drain_plug, oil_filter | main_part, receipt. report/response: photo
  slot text not null,
  path text not null, -- in the private "job-photos" bucket
  uploaded_by uuid references auth.users (id) on delete set null,
  taken_at timestamptz not null default now()
);

create index job_photos_job_idx on public.job_photos (job_id, kind, taken_at);

alter table public.job_photos enable row level security;
revoke all on public.job_photos from anon, authenticated;
grant select on public.job_photos to authenticated;

create policy "Only the job's driver and mechanic see its photos" on public.job_photos
for select to authenticated
using (private.job_party(job_id) is not null);

-- Required photos not taken yet.
create function private.missing_slots(job uuid, kind text)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(s), array[]::text[])
  from public.job_requests j, unnest(private.required_slots(j.service, kind)) as s
  where j.id = job
    and not exists (select 1 from public.job_photos p where p.job_id = j.id and p.kind = missing_slots.kind and p.slot = s);
$$;

-- ---------- job_reports ----------
create table public.job_reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references public.job_requests (id) on delete cascade, -- one report per job
  driver_id uuid references auth.users (id) on delete cascade, -- null = sample job (no driver account)
  revivor_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('came_back', 'leak', 'warning_light', 'damage', 'not_done', 'other')),
  note text not null default '',
  status text not null default 'reported' check (status in ('reported', 'responded', 'fixed', 'unresolved')),
  respond_by timestamptz not null default now() + interval '48 hours',
  response text,
  responded_at timestamptz,
  -- Why a report ended unresolved. A 'reported' row past respond_by is unresolved too ('no_response').
  outcome text check (outcome in ('declined', 'no_response', 'not_fixed')),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index job_reports_revivor_idx on public.job_reports (revivor_id, status);

alter table public.job_photos
  add constraint job_photos_report_fk foreign key (report_id) references public.job_reports (id) on delete cascade;

alter table public.job_reports enable row level security;
revoke all on public.job_reports from anon, authenticated;
grant select on public.job_reports to authenticated;

create policy "Reports are visible to the job's driver and mechanic" on public.job_reports
for select to authenticated
using (driver_id = (select auth.uid()) or revivor_id = (select auth.uid()));

-- ---------- track record + suspension (computed) ----------
create function private.unresolved_reports(uid uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
  from public.job_reports r
  where r.revivor_id = uid
    and (r.status = 'unresolved' or (r.status = 'reported' and r.respond_by <= now()));
$$;

-- Suspended when this account, or any account with the same verified identity, has 3+ unresolved reports.
create function private.is_suspended(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from (
      select uid as id
      union
      select p.id
      from public.profiles me
      join public.profiles p on private.name_key(p.legal_name) = private.name_key(me.legal_name)
      where me.id = uid and private.name_key(me.legal_name) is not null
    ) same_person
    where private.unresolved_reports(same_person.id) >= 3
  );
$$;

revoke all on function private.job_party(uuid) from public, anon;
revoke all on function private.job_party_for_folder(text) from public, anon;
revoke all on function private.required_slots(text, text) from public, anon;
revoke all on function private.missing_slots(uuid, text) from public, anon;
revoke all on function private.name_key(text) from public, anon;
revoke all on function private.unresolved_reports(uuid) from public, anon;
revoke all on function private.is_suspended(uuid) from public, anon;
grant execute on function private.job_party(uuid) to authenticated;
grant execute on function private.job_party_for_folder(text) to authenticated;
grant execute on function private.is_suspended(uuid) to authenticated;

-- Suspended mechanics drop off every job board.
alter policy "Drivers see their requests; verified Revivors see open ones and their own" on public.job_requests
using (
  driver_id = (select auth.uid())
  or accepted_by = (select auth.uid())
  or (status = 'open' and private.is_verified_revivor((select auth.uid())) and not private.is_suspended((select auth.uid())))
);

-- Public numbers for every verified Revivor (and yourself). Fixed reports never count against anyone.
create function public.revivor_track_records()
returns table (
  user_id uuid,
  display_name text,
  jobs_completed int,
  avg_rating numeric,
  rating_count int,
  unresolved_reports int,
  fixed_reports int,
  suspended boolean,
  state_certified boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    rp.user_id,
    rp.display_name,
    (select count(*)::int from public.job_requests j where j.accepted_by = rp.user_id and j.status = 'completed'),
    (select round(avg(j.rating), 1) from public.job_requests j where j.accepted_by = rp.user_id and j.rating is not null),
    (select count(*)::int from public.job_requests j where j.accepted_by = rp.user_id and j.rating is not null),
    private.unresolved_reports(rp.user_id),
    (select count(*)::int from public.job_reports r where r.revivor_id = rp.user_id and r.status = 'fixed'),
    private.is_suspended(rp.user_id),
    exists (select 1 from public.credential_uploads c where c.user_id = rp.user_id and c.kind = 'state' and c.status = 'verified')
  from public.revivor_profiles rp
  where rp.user_id = auth.uid() or private.is_verified_revivor(rp.user_id);
$$;

-- ---------- accept: suspended mechanics can't ----------
create or replace function public.accept_job_request(request_id uuid, window_index int default 0)
returns public.job_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.revivor_profiles;
  result public.job_requests;
begin
  if not private.is_verified_revivor(auth.uid()) then
    raise exception 'only_verified_revivors' using hint = 'Only verified Revivors can accept jobs.';
  end if;
  if private.is_suspended(auth.uid()) then
    raise exception 'suspended' using hint = 'Your account is suspended after 3 unresolved reports.';
  end if;
  select * into me from public.revivor_profiles where user_id = auth.uid();

  update public.job_requests j
  set status = 'accepted',
      accepted_by = auth.uid(),
      accepted_name = me.display_name,
      accepted_photo_path = me.photo_path,
      accepted_window = j.windows -> window_index,
      accepted_at = now()
  where j.id = request_id
    and j.status = 'open'
    and window_index between 0 and jsonb_array_length(j.windows) - 1
  returning * into result;

  if not found then
    raise exception 'job_already_taken' using hint = 'Another Revivor already accepted this job, or the driver cancelled it.';
  end if;
  return result;
end;
$$;

-- ---------- DEMO ONLY: a seeded mechanic accepts the driver's own open request ----------
-- Lets one person demo the driver side. Picks a verified, non-suspended demo-seed mechanic,
-- preferring one who lists the service and specializes in the car's make.
create function public.demo_accept_job_request(request_id uuid)
returns public.job_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.job_requests;
  pick public.revivor_profiles;
  result public.job_requests;
begin
  select * into job from public.job_requests where id = request_id and driver_id = auth.uid() and status = 'open';
  if not found then
    raise exception 'job_already_taken' using hint = 'This job is no longer open.';
  end if;

  select rp.* into pick
  from public.revivor_profiles rp
  where rp.user_id <> auth.uid()
    and private.is_verified_revivor(rp.user_id)
    and not private.is_suspended(rp.user_id)
    and exists (select 1 from public.verification_submissions v where v.user_id = rp.user_id and v.reviewed_by = 'REVO team (demo seed)')
  order by
    exists (select 1 from public.revivor_listings l where l.user_id = rp.user_id and l.service = job.service) desc,
    (job.car_make = any (rp.specialties)) desc,
    rp.display_name
  limit 1;
  if not found then
    raise exception 'no_demo_mechanic' using hint = 'No demo mechanic is available.';
  end if;

  update public.job_requests j
  set status = 'accepted', accepted_by = pick.user_id, accepted_name = pick.display_name,
      accepted_photo_path = pick.photo_path, accepted_window = j.windows -> 0, accepted_at = now()
  where j.id = request_id and j.status = 'open'
  returning * into result;
  if not found then
    raise exception 'job_already_taken' using hint = 'Another Revivor already accepted this job.';
  end if;
  return result;
end;
$$;

-- ---------- 1. pre-existing issues sign-off (driver, before the job starts) ----------
create function public.sign_off_preexisting(
  request_id uuid,
  check_engine boolean,
  warning_lights boolean,
  leak boolean,
  recent_work boolean,
  note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.job_requests
  set preexisting = jsonb_build_object(
        'check_engine', check_engine, 'warning_lights', warning_lights, 'leak', leak, 'recent_work', recent_work,
        'note', nullif(btrim(coalesce(note, '')), '')),
      preexisting_at = now()
  where id = request_id and driver_id = auth.uid() and status = 'accepted';
  if not found then
    raise exception 'cannot_sign_off' using hint = 'You can only change this before the mechanic starts the job.';
  end if;
end;
$$;

-- ---------- 2. before/after photos, start, finish (mechanic) ----------
create function public.add_job_photo(request_id uuid, kind text, slot text, path text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.job_requests;
  new_id uuid;
begin
  select * into job from public.job_requests where id = request_id and accepted_by = auth.uid();
  if not found then
    raise exception 'not_your_job' using hint = 'Only the mechanic on this job can add its photos.';
  end if;
  if not (kind = 'before' and job.status = 'accepted') and not (kind = 'after' and job.status = 'in_progress') then
    raise exception 'wrong_step' using hint = 'Before photos go in before you start; after photos before you finish.';
  end if;
  if not slot = any (private.required_slots(job.service, kind)) then
    raise exception 'unknown_photo' using hint = 'That photo is not part of this job.';
  end if;
  if split_part(path, '/', 1) <> request_id::text then
    raise exception 'bad_path' using hint = 'Upload the photo into this job''s folder.';
  end if;

  insert into public.job_photos (job_id, kind, slot, path, uploaded_by)
  values (request_id, kind, slot, path, auth.uid())
  returning id into new_id;
  return new_id;
end;
$$;

create function public.start_job(request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.job_party(request_id) is distinct from 'mechanic' then
    raise exception 'not_your_job' using hint = 'Only the mechanic on this job can start it.';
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

create function public.finish_job(request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.job_party(request_id) is distinct from 'mechanic' then
    raise exception 'not_your_job' using hint = 'Only the mechanic on this job can finish it.';
  end if;
  if cardinality(private.missing_slots(request_id, 'after')) > 0 then
    raise exception 'photos_missing' using hint = 'Add every after photo before finishing the job.';
  end if;
  update public.job_requests set status = 'completed', completed_at = now()
  where id = request_id and status = 'in_progress';
  if not found then
    raise exception 'wrong_step' using hint = 'Start the job before finishing it.';
  end if;
end;
$$;

create function public.rate_job(request_id uuid, stars int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.job_requests set rating = stars, rated_at = now()
  where id = request_id and driver_id = auth.uid() and status = 'completed' and stars between 1 and 5;
  if not found then
    raise exception 'cannot_rate' using hint = 'You can rate a job once it is done.';
  end if;
end;
$$;

-- ---------- 3. report a problem (driver), respond (mechanic), confirm (driver) ----------
create function private.attach_report_photos(job uuid, report uuid, kind text, paths text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if cardinality(paths) > 5 then
    raise exception 'too_many_photos' using hint = 'Add up to 5 photos.';
  end if;
  if exists (select 1 from unnest(paths) p where split_part(p, '/', 1) <> job::text) then
    raise exception 'bad_path' using hint = 'Upload the photos into this job''s folder.';
  end if;
  insert into public.job_photos (job_id, report_id, kind, slot, path, uploaded_by)
  select job, report, kind, 'photo', p, auth.uid() from unnest(paths) p;
end;
$$;
revoke all on function private.attach_report_photos(uuid, uuid, text, text[]) from public, anon, authenticated;

create function public.report_problem(request_id uuid, reason text, note text, photo_paths text[] default '{}')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  job public.job_requests;
  new_id uuid;
begin
  select * into job from public.job_requests where id = request_id and driver_id = auth.uid();
  if not found or job.status <> 'completed' then
    raise exception 'cannot_report' using hint = 'You can report a problem once the job is done.';
  end if;
  if job.completed_at < now() - interval '30 days' then
    raise exception 'report_window_closed' using hint = 'Problems can be reported up to 30 days after the job.';
  end if;
  if exists (select 1 from public.job_reports r where r.job_id = request_id) then
    raise exception 'already_reported' using hint = 'You already reported a problem with this job.';
  end if;

  insert into public.job_reports (job_id, driver_id, revivor_id, reason, note)
  values (request_id, auth.uid(), job.accepted_by, reason, btrim(coalesce(note, '')))
  returning id into new_id;
  perform private.attach_report_photos(request_id, new_id, 'report', coalesce(photo_paths, '{}'));
  return new_id;
end;
$$;

-- The mechanic answers within 48 hours: explains the fix (driver then confirms), or declines.
create function public.respond_to_report(report_id uuid, message text, photo_paths text[] default '{}', decline boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  rep public.job_reports;
begin
  select * into rep from public.job_reports where id = report_id and revivor_id = auth.uid();
  if not found then
    raise exception 'not_your_report' using hint = 'Only the mechanic on this job can respond.';
  end if;
  if rep.status <> 'reported' then
    raise exception 'already_responded' using hint = 'This report already has a response.';
  end if;
  if rep.respond_by <= now() then
    raise exception 'response_window_closed' using hint = 'The 48 hours to respond have passed. The report is now unresolved.';
  end if;
  if btrim(coalesce(message, '')) = '' then
    raise exception 'message_required' using hint = 'Write a short response for the driver.';
  end if;

  update public.job_reports
  set response = btrim(message),
      responded_at = now(),
      status = case when decline then 'unresolved' else 'responded' end,
      outcome = case when decline then 'declined' end,
      resolved_at = case when decline then now() end
  where id = report_id;
  perform private.attach_report_photos(rep.job_id, report_id, 'response', coalesce(photo_paths, '{}'));
end;
$$;

create function public.confirm_report_fix(report_id uuid, fixed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.job_reports
  set status = case when fixed then 'fixed' else 'unresolved' end,
      outcome = case when fixed then null else 'not_fixed' end,
      resolved_at = now()
  where id = report_id and driver_id = auth.uid() and status = 'responded';
  if not found then
    raise exception 'cannot_confirm' using hint = 'Only a report your mechanic responded to can be confirmed.';
  end if;
end;
$$;

-- DEMO ONLY: skip ahead past the 48-hour response window.
create function public.demo_fast_forward_report(report_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.job_reports set respond_by = now() - interval '1 second'
  where id = report_id and status = 'reported' and (driver_id = auth.uid() or revivor_id = auth.uid());
  if not found then
    raise exception 'cannot_fast_forward' using hint = 'Only a report still waiting on the mechanic can be fast-forwarded.';
  end if;
end;
$$;

revoke all on function public.revivor_track_records() from public, anon;
revoke all on function public.demo_accept_job_request(uuid) from public, anon;
revoke all on function public.sign_off_preexisting(uuid, boolean, boolean, boolean, boolean, text) from public, anon;
revoke all on function public.add_job_photo(uuid, text, text, text) from public, anon;
revoke all on function public.start_job(uuid) from public, anon;
revoke all on function public.finish_job(uuid) from public, anon;
revoke all on function public.rate_job(uuid, int) from public, anon;
revoke all on function public.report_problem(uuid, text, text, text[]) from public, anon;
revoke all on function public.respond_to_report(uuid, text, text[], boolean) from public, anon;
revoke all on function public.confirm_report_fix(uuid, boolean) from public, anon;
revoke all on function public.demo_fast_forward_report(uuid) from public, anon;
grant execute on function public.revivor_track_records() to authenticated;
grant execute on function public.demo_accept_job_request(uuid) to authenticated;
grant execute on function public.sign_off_preexisting(uuid, boolean, boolean, boolean, boolean, text) to authenticated;
grant execute on function public.add_job_photo(uuid, text, text, text) to authenticated;
grant execute on function public.start_job(uuid) to authenticated;
grant execute on function public.finish_job(uuid) to authenticated;
grant execute on function public.rate_job(uuid, int) to authenticated;
grant execute on function public.report_problem(uuid, text, text, text[]) to authenticated;
grant execute on function public.respond_to_report(uuid, text, text[], boolean) to authenticated;
grant execute on function public.confirm_report_fix(uuid, boolean) to authenticated;
grant execute on function public.demo_fast_forward_report(uuid) to authenticated;

-- ---------- storage: job photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-photos', 'job-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp']);

-- Upload into <job id>/... only when you're that job's driver or mechanic.
create policy "Job parties upload into the job's folder"
on storage.objects for insert to authenticated
with check (bucket_id = 'job-photos' and private.job_party_for_folder((storage.foldername(name))[1]) is not null);

-- A photo is readable once it's attached to a job you're on.
create policy "Job photos are visible to the job's driver and mechanic"
on storage.objects for select to authenticated
using (
  bucket_id = 'job-photos'
  and exists (select 1 from public.job_photos p where p.path = storage.objects.name and private.job_party(p.job_id) is not null)
);

-- ---------- 5. bans: flag returning identities for the REVO team ----------
-- A new account whose verified legal name matches a suspended Revivor is suspended from the start
-- (private.is_suspended). The review queue shows the match so the REVO team can reject the ID.
create or replace view public.review_queue
with (security_invoker = on)
as
select
  s.id as submission_id,
  s.created_at as submitted_at,
  p.legal_name,
  rp.display_name,
  p.phone,
  p.phone_confirmed,
  rp.area,
  rp.years_experience,
  rp.photo_path as profile_photo_path,
  s.id_photo_path,
  s.selfie_path,
  s.ase_certificates,
  s.work_photo_paths,
  s.intro_video_path,
  s.id_status,
  s.ase_status,
  s.reviewer_note,
  s.user_id,
  private.is_suspended(s.user_id) as matches_suspended_identity
from public.verification_submissions s
left join public.profiles p on p.id = s.user_id
left join public.revivor_profiles rp on rp.user_id = s.user_id
where s.id_status = 'in_review' or s.ase_status = 'in_review'
order by s.created_at;

revoke all on public.review_queue from anon, authenticated;
