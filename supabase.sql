begin;
create table if not exists public.folio_sessions (
  owner uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  payload jsonb
);
alter table public.folio_sessions enable row level security;
revoke all on public.folio_sessions from public, anon, authenticated;
grant select,insert,update on public.folio_sessions to authenticated;
drop policy if exists folio_owner on public.folio_sessions;
create policy folio_owner on public.folio_sessions for all to authenticated
using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
commit;
