create table private.classroom_guest_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  recorded_at timestamptz not null default statement_timestamp()
);
alter table private.classroom_guest_activity enable row level security;
revoke all on private.classroom_guest_activity from public, anon, authenticated;

create function private.record_classroom_guest() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.classroom_guest_activity as a (user_id)
  select u.id from auth.users u where u.id = new.user_id and u.is_anonymous
  on conflict (user_id) do update set recorded_at = excluded.recorded_at
  where a.recorded_at < excluded.recorded_at - interval '1 hour';
  return new;
end;
$$;
revoke all on function private.record_classroom_guest() from public, anon, authenticated;

create trigger record_classroom_student
after insert or update of user_id on public.players
for each row execute function private.record_classroom_guest();

create trigger record_classroom_teacher
after insert on private.guest_teachers
for each row execute function private.record_classroom_guest();

insert into private.classroom_guest_activity(user_id)
select u.id from auth.users u
where u.is_anonymous and (
  exists (select 1 from private.guest_teachers g where g.user_id=u.id)
  or exists (select 1 from public.players p where p.user_id=u.id)
);

create function private.prune_inactive_classroom_guests() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  cutoff timestamptz := statement_timestamp() - interval '7 days';
  removed integer;
begin
  with candidates as (
    select u.id
    from private.classroom_guest_activity a join auth.users u on u.id = a.user_id
    where u.is_anonymous
      and greatest(a.recorded_at, u.created_at, u.last_sign_in_at) <= cutoff
      and not exists (select 1 from auth.sessions s where s.user_id = u.id
        and greatest(s.created_at, s.updated_at, s.refreshed_at) > cutoff)
      and not exists (select 1 from public.rooms r where r.owner_user_id = u.id)
      and not exists (select 1 from public.players p where p.user_id = u.id)
      and not exists (select 1 from public.student_states s where s.user_id = u.id)
      and not exists (select 1 from public.final_submissions s where s.user_id = u.id)
    order by a.recorded_at
    limit 500
    for update of u skip locked
  )
  delete from auth.users u using candidates c where u.id = c.id;
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke all on function private.prune_inactive_classroom_guests() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname='cron') then
    perform cron.schedule('market_class_prune_inactive_guests','17 * * * *',
      'select private.prune_inactive_classroom_guests()');
  end if;
end;
$$;
