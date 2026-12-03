-- Guest teachers and students both have anonymous Auth users. Only an explicit
-- guest session may create a room, and every teacher action still checks its owner.
create table private.guest_teachers (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table private.guest_room_recovery (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  secret_hash bytea not null unique
);
alter table private.guest_teachers enable row level security;
alter table private.guest_room_recovery enable row level security;
revoke all on private.guest_teachers, private.guest_room_recovery from public, anon, authenticated;

alter table public.rooms add column is_guest_room boolean not null default false;
create unique index rooms_one_per_guest on public.rooms(owner_user_id) where is_guest_room;

create function public.is_guest_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
    and exists (select 1 from private.guest_teachers where user_id = (select auth.uid()));
$$;

create function public.enable_guest_teacher() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception '게스트 교사용 익명 세션이 필요합니다.' using errcode = '42501';
  end if;
  -- Serialize guest registration with student seat claims for the same identity.
  perform 1 from auth.users where id = actor and is_anonymous for update;
  if not found then
    raise exception '게스트 교사 세션을 확인할 수 없습니다.' using errcode = '42501';
  end if;
  if exists (select 1 from public.players where user_id = actor) then
    raise exception '학생과 다른 세션에서 게스트 방을 열어주세요.' using errcode = '42501';
  end if;
  insert into private.guest_teachers(user_id) values (actor) on conflict do nothing;
  return true;
end;
$$;

create function private.reject_guest_student_identity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is null then return new; end if;
  perform 1 from auth.users where id = new.user_id for update;
  if exists (select 1 from private.guest_teachers where user_id = new.user_id) then
    raise exception '학생용 세션으로 참여해주세요.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger reject_guest_student_identity before insert or update of user_id on public.players
for each row execute function private.reject_guest_student_identity();

create function private.set_guest_room_properties() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.is_guest_room := public.is_guest_teacher();
    if new.is_guest_room then
      new.created_at := now();
      new.expires_at := new.created_at + interval '24 hours';
    end if;
  else
    new.is_guest_room := old.is_guest_room;
    if old.is_guest_room then
      new.created_at := old.created_at;
      new.expires_at := old.expires_at;
    end if;
  end if;
  return new;
end;
$$;
create trigger set_guest_room_properties before insert or update on public.rooms
for each row execute function private.set_guest_room_properties();

create or replace function private.owns_room(target_room_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rooms
    where id = target_room_id and owner_user_id = (select auth.uid())
      and (private.current_user_is_permanent() or (is_guest_room and public.is_guest_teacher()))
  );
$$;

-- Add guest-only policies alongside the existing permanent teacher and member policies.
-- Guest creation is only exposed through the transactional replacement function.
create policy "guest teachers read own room" on public.rooms for select to authenticated
using (is_guest_room and owner_user_id = (select auth.uid()) and (select public.is_guest_teacher()));
create policy "guest teachers update own room" on public.rooms for update to authenticated
using (is_guest_room and owner_user_id = (select auth.uid()) and (select public.is_guest_teacher()))
with check (is_guest_room and owner_user_id = (select auth.uid()) and (select public.is_guest_teacher()));
create policy "guest teachers delete own room" on public.rooms for delete to authenticated
using (is_guest_room and owner_user_id = (select auth.uid()) and (select public.is_guest_teacher()));

-- Create or reset the room and its market in one transaction. Replacement must
-- name the room shown by the client. A repeated creation request carries the same new room ID.
create function public.replace_guest_room(p_room jsonb, p_assets jsonb, p_teams jsonb, p_previous_room_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  requested_id uuid := (p_room->>'id')::uuid;
  existing public.rooms%rowtype;
  room_mode text := p_room->>'mode';
begin
  if not public.is_guest_teacher() then
    raise exception '게스트 교사 세션이 필요합니다.' using errcode = '42501';
  end if;
  perform 1 from private.guest_teachers where user_id = actor for update;
  select * into existing from public.rooms where owner_user_id = actor and is_guest_room for update;
  if existing.id = requested_id then return requested_id; end if;
  if existing.id is distinct from p_previous_room_id
    and not (existing.expires_at is not null and existing.expires_at <= now() and p_previous_room_id is null) then
    raise exception '관리 중인 방이 변경되었습니다. 화면을 새로고침해주세요.' using errcode = '55000';
  end if;
  if requested_id is null or jsonb_typeof(p_assets) is distinct from 'array'
    or jsonb_typeof(p_teams) is distinct from 'array' then
    raise exception '수업 방 설정을 확인해주세요.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_assets) not between 1 and 64
    or (room_mode = 'individual' and jsonb_array_length(p_teams) <> 0)
    or (room_mode = 'team' and jsonb_array_length(p_teams) not between 1 and 8) then
    raise exception '수업 종목 또는 모둠 구성을 확인해주세요.' using errcode = '22023';
  end if;
  if existing.id is not null then delete from public.rooms where id = existing.id; end if;
  insert into public.rooms (id, owner_user_id, pin, host_id, mode, total_rounds,
    base_rate, property_index, exchange_rate, unemployment_rate, economic_seed)
  values (requested_id, actor, p_room->>'pin', coalesce(p_room->>'host_id','게스트 교사'), room_mode,
    (p_room->>'total_rounds')::integer, (p_room->>'base_rate')::numeric, (p_room->>'property_index')::bigint,
    (p_room->>'exchange_rate')::integer, (p_room->>'unemployment_rate')::numeric,
    coalesce(p_room->'economic_seed','{}'));

  insert into public.assets (room_id, asset_key, type, country, name, sector, color, price, face_value,
    history, delisted, delisted_round, financial_profile, financials, negative_streak)
  select requested_id, asset_key, type, country, name, sector, color, price, face_value,
    coalesce(history,'{}'), coalesce(delisted,false), delisted_round, financial_profile,
    coalesce(financials,'{}'), coalesce(negative_streak,0)
  from jsonb_populate_recordset(null::public.assets,p_assets);
  insert into public.team_accounts (room_id, team_key, team_name, cash)
  select requested_id, team_key, team_name, 0
  from jsonb_to_recordset(p_teams) as teams(team_key text, team_name text);
  return requested_id;
end;
$$;

create function public.set_guest_room_recovery_key(p_room_id uuid, p_secret text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is null or p_secret !~ '^[a-f0-9]{64}$' then
    raise exception '복구 링크를 다시 생성해주세요.' using errcode = '22023';
  end if;
  perform 1 from public.rooms
    where id = p_room_id and owner_user_id = auth.uid() and is_guest_room
      and expires_at > now() and public.is_guest_teacher() for update;
  if not found then
    raise exception '사용 가능한 내 게스트 방이 필요합니다.' using errcode = '42501';
  end if;
  insert into private.guest_room_recovery(room_id, secret_hash)
    values (p_room_id, sha256(convert_to(p_secret, 'UTF8')))
    on conflict (room_id) do update set secret_hash = excluded.secret_hash;
  return true;
end;
$$;

create function public.recover_guest_room(p_secret text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  provided_hash bytea;
  recovered_room uuid;
begin
  if p_secret is null or p_secret !~ '^[a-f0-9]{64}$' then
    raise exception '유효한 복구 링크가 필요합니다.' using errcode = '22023';
  end if;
  provided_hash := sha256(convert_to(p_secret, 'UTF8'));
  -- Lock the room before touching its recovery row, just like key rotation.
  select rooms.id into recovered_room
    from public.rooms join private.guest_room_recovery keys on keys.room_id = rooms.id
    where keys.secret_hash = provided_hash and rooms.is_guest_room and rooms.expires_at > now()
    for update of rooms;
  if not found then
    raise exception '이미 사용했거나 만료된 복구 링크입니다.' using errcode = '42501';
  end if;
  perform public.enable_guest_teacher();
  if exists (select 1 from public.rooms where owner_user_id = actor and id <> recovered_room) then
    raise exception '다른 방을 관리 중입니다. 별도 브라우저에서 복구해주세요.' using errcode = '55000';
  end if;
  delete from private.guest_room_recovery where room_id = recovered_room and secret_hash = provided_hash;
  if not found then
    raise exception '이미 사용했거나 만료된 복구 링크입니다.' using errcode = '42501';
  end if;
  update public.rooms set owner_user_id = actor where id = recovered_room;
  return recovered_room;
end;
$$;

revoke all on function private.reject_guest_student_identity(), private.set_guest_room_properties() from public, anon, authenticated;
revoke all on function public.is_guest_teacher(), public.enable_guest_teacher(),
  public.replace_guest_room(jsonb,jsonb,jsonb,uuid), public.set_guest_room_recovery_key(uuid,text), public.recover_guest_room(text) from public, anon;
grant execute on function public.is_guest_teacher(), public.enable_guest_teacher(),
  public.replace_guest_room(jsonb,jsonb,jsonb,uuid), public.set_guest_room_recovery_key(uuid,text), public.recover_guest_room(text) to authenticated;
