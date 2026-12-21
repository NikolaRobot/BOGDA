-- Run once in the SQL Editor of a new Supabase project.
begin;
create table public.family20 (
 owner_id uuid primary key references auth.users on delete cascade,
 editor_id uuid references auth.users on delete set null,
 revision uuid not null,
 payload text not null check(octet_length(payload) between 80 and 6000000)
);
alter table public.family20 enable row level security;
revoke all on public.family20 from public, anon, authenticated;
grant select, insert, delete on public.family20 to authenticated;
grant update(payload, revision) on public.family20 to authenticated;
create policy read_family20 on public.family20 for select to authenticated
 using ((select auth.uid()) in (owner_id,editor_id));
create policy add_family20 on public.family20 for insert to authenticated
 with check ((select auth.uid())=owner_id);
create policy edit_family20 on public.family20 for update to authenticated
 using ((select auth.uid()) in (owner_id,editor_id))
 with check ((select auth.uid()) in (owner_id,editor_id));
create policy remove_family20 on public.family20 for delete to authenticated
 using ((select auth.uid())=owner_id);
commit;
