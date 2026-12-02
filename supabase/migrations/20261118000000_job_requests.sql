-- MVP3: job requests. A driver posts a routine job once with the windows their car is available;
-- the first verified Revivor to accept it gets it and arrives within the chosen window.
--
-- Only one Revivor can ever accept a job. Enforced in the database:
--   * authenticated users have no UPDATE grant on this table, so status can only change
--     through accept_job_request() / cancel_job_request()
--   * accept_job_request() is a single conditional UPDATE ... WHERE status = 'open'. Two Revivors
--     racing for the same row: the second UPDATE waits for the first to commit, re-checks the
--     WHERE clause, matches 0 rows, and gets the error 'job_already_taken'.

create table public.job_requests (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid default auth.uid() references auth.users (id) on delete cascade, -- null = sample job
  driver_name text not null,
  car_make text not null check (car_make in ('honda', 'toyota', 'ford', 'gm', 'nissan', 'korean', 'subaru', 'german')),
  car_model text not null,
  car_year int not null check (car_year between 1980 and 2030),
  service text not null check (service in ('oil', 'brakes', 'battery', 'bulbs', 'tires', 'fluids')),
  location text not null,           -- area shown on the board, e.g. "Kerrytown, Ann Arbor"
  location_note text,               -- e.g. "Driveway, blue house"
  distance_miles numeric(4, 1),     -- prototype: fixed per area, not computed from GPS
  -- [{"start": iso, "end": iso}, ...] when the car is available
  windows jsonb not null check (jsonb_typeof(windows) = 'array' and jsonb_array_length(windows) between 1 and 5),
  status text not null default 'open' check (status in ('open', 'accepted', 'cancelled')),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_name text,
  accepted_photo_path text,
  accepted_window jsonb,            -- the driver window the Revivor committed to
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint accepted_has_mechanic check (status <> 'accepted' or (accepted_by is not null and accepted_window is not null))
);

create index job_requests_open_idx on public.job_requests (created_at desc) where status = 'open';
create index job_requests_driver_idx on public.job_requests (driver_id);
create index job_requests_accepted_by_idx on public.job_requests (accepted_by);

alter table public.job_requests enable row level security;
revoke all on public.job_requests from anon, authenticated;
grant select on public.job_requests to authenticated;
-- Drivers can only fill in the request itself; status and accepted_* are never writable from the app.
grant insert (driver_id, driver_name, car_make, car_model, car_year, service, location, location_note, distance_miles, windows)
  on public.job_requests to authenticated;

-- Drivers see their own requests. Verified Revivors see every open request and the ones they accepted.
-- Once a job is accepted it drops off every other Revivor's board.
create policy "Drivers see their requests; verified Revivors see open ones and their own" on public.job_requests
for select to authenticated
using (
  driver_id = (select auth.uid())
  or accepted_by = (select auth.uid())
  or (status = 'open' and private.is_verified_revivor((select auth.uid())))
);

create policy "Drivers post their own requests" on public.job_requests
for insert to authenticated
with check (driver_id = (select auth.uid()));

-- ---------- accept: the only way a job gets a mechanic ----------
create function public.accept_job_request(request_id uuid, window_index int default 0)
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

-- ---------- cancel: drivers can withdraw a request nobody has accepted yet ----------
create function public.cancel_job_request(request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.job_requests
  set status = 'cancelled'
  where id = request_id and driver_id = auth.uid() and status = 'open';
  if not found then
    raise exception 'cannot_cancel' using hint = 'Only open requests you posted can be cancelled.';
  end if;
end;
$$;

revoke all on function public.accept_job_request(uuid, int) from public, anon;
revoke all on function public.cancel_job_request(uuid) from public, anon;
grant execute on function public.accept_job_request(uuid, int) to authenticated;
grant execute on function public.cancel_job_request(uuid) to authenticated;

-- Fluid service joins the light-job menu.
-- (revivor_listings already allows 'fluids' since 20261110010000_listings_add_fluids.sql.)
