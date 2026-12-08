-- The car's license plate, so the mechanic can find the right car. Optional, saved with each job.
alter table public.job_requests
  add column car_plate text check (car_plate is null or car_plate ~ '^[A-Z0-9 -]{1,10}$');

grant insert (car_plate) on public.job_requests to authenticated;
