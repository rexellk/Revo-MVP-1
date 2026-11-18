-- Applied 2026-11-10. Allowed "fluids" for an MVP2 draft that was later dropped (the slide keeps
-- MVP1's light-jobs menu). Harmless: the app never offers fluids. battery and tires stay allowed.
alter table public.revivor_listings drop constraint if exists revivor_listings_service_check;
alter table public.revivor_listings add constraint revivor_listings_service_check
  check (service in ('oil', 'fluids', 'brakes', 'bulbs', 'battery', 'tires'));
