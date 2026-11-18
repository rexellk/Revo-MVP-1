-- Applied 2026-11-10 (MVP2).
-- Proof for a single credential, uploaded any time (onboarding or later from the Dashboard).
-- kind 'state' = state mechanic certification; 'ase' = an extra ASE certificate.
-- The REVO team sets status in the dashboard; Revivors can only add rows as in_review.
create table public.credential_uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('ase', 'state')),
  name text not null,
  path text not null, -- in the private verification-docs bucket
  status public.check_status not null default 'in_review',
  reviewer_note text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index credential_uploads_user_idx on public.credential_uploads (user_id, kind, created_at desc);

create function private.stamp_credential_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create trigger credential_uploads_stamp_review
before update on public.credential_uploads
for each row execute function private.stamp_credential_review();

alter table public.credential_uploads enable row level security;
revoke all on public.credential_uploads from anon, authenticated;
grant select on public.credential_uploads to authenticated;
-- Column grants: status, notes and reviewer fields can only be set by the REVO team.
grant insert (user_id, kind, name, path) on public.credential_uploads to authenticated;

create policy "Revivors upload their own credential proof" on public.credential_uploads
for insert to authenticated
with check (user_id = (select auth.uid()));

-- Status is visible with the profile: to yourself, and to others once you're verified.
create policy "Credential status follows profile visibility" on public.credential_uploads
for select to authenticated
using (user_id = (select auth.uid()) or private.is_verified_revivor(user_id));

-- Pending credential proof, with who it belongs to, for the REVO team.
create view public.credential_queue
with (security_invoker = on)
as
select c.id as upload_id, c.created_at as uploaded_at, c.kind, c.name, c.path,
  p.legal_name, rp.display_name, p.phone, c.status, c.reviewer_note, c.user_id
from public.credential_uploads c
left join public.profiles p on p.id = c.user_id
left join public.revivor_profiles rp on rp.user_id = c.user_id
where c.status = 'in_review'
order by c.created_at;

revoke all on public.credential_queue from anon, authenticated;
