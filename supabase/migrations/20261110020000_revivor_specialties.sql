-- Applied 2026-11-10 (MVP2). Car-make specialty tags drivers can filter by. Empty = works on all makes.
alter table public.revivor_profiles
  add column specialties text[] not null default '{}'
  check (specialties <@ array['honda', 'toyota', 'ford', 'gm', 'nissan', 'korean', 'subaru', 'german']::text[]);

grant insert (specialties), update (specialties) on public.revivor_profiles to authenticated;
