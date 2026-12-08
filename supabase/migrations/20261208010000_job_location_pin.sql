-- Exact job location from the map pin. `location` stays the neighborhood ("Kerrytown, Ann Arbor"),
-- which is what the job board shows; the street address and pin are shown once a mechanic accepts.
-- Sample jobs from the seed have no pin.
alter table public.job_requests
  add column address text check (address is null or length(address) <= 200),
  add column lat double precision check (lat is null or lat between -90 and 90),
  add column lng double precision check (lng is null or lng between -180 and 180),
  add constraint pin_complete check ((lat is null) = (lng is null));

grant insert (address, lat, lng) on public.job_requests to authenticated;
