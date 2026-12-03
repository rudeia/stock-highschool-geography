-- claim_student_seat takes the same room row lock before assigning a seat.
create function private.guard_classroom_mode() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.game_started and not new.game_started then
    raise exception '진행한 수업을 준비 상태로 되돌릴 수 없습니다.' using errcode='55000';
  end if;
  if old.mode = new.mode then return new; end if;
  if old.game_started or new.game_started or old.phase <> 'setup'
    or exists(select 1 from public.players where room_id = old.id) then
    raise exception '학생 입장 또는 게임 시작 후에는 투자 방식을 변경할 수 없습니다.' using errcode='55000';
  end if;
  if new.mode = 'team' then
    insert into public.team_accounts(room_id,team_key,team_name,cash)
    select old.id, 'team-' || n, n || '모둠', 0 from generate_series(1,8) n
    on conflict (room_id,team_key) do nothing;
  else
    delete from public.team_accounts where room_id = old.id;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_classroom_mode() from public;
create trigger guard_classroom_mode before update of mode, game_started on public.rooms
for each row execute function private.guard_classroom_mode();

-- Create the room and its market atomically. An explicit same-PIN reset
-- replaces only the room specified by the signed-in owner.
create function public.create_teacher_room(p_room jsonb, p_assets jsonb, p_teams jsonb, p_reset_room_id uuid default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  requested_id uuid := (p_room->>'id')::uuid;
  room_mode text := p_room->>'mode';
begin
  if actor is null or not private.current_user_is_permanent() then
    raise exception '로그인한 교사 계정이 필요합니다.' using errcode='42501';
  end if;
  if exists(select 1 from public.rooms where id=requested_id and owner_user_id=actor) then return requested_id; end if;
  if requested_id is null or room_mode not in ('team','individual')
    or jsonb_typeof(p_assets) is distinct from 'array' or jsonb_typeof(p_teams) is distinct from 'array' then
    raise exception '수업 방 설정을 확인해주세요.' using errcode='22023';
  end if;
  if jsonb_array_length(p_assets) not between 1 and 64 or
    (room_mode='individual' and jsonb_array_length(p_teams) <> 0) or
    (room_mode='team' and jsonb_array_length(p_teams) not between 1 and 8) then
    raise exception '수업 종목 또는 모둠 구성을 확인해주세요.' using errcode='22023';
  end if;
  if p_reset_room_id is not null then
    delete from public.rooms where id=p_reset_room_id and owner_user_id=actor and pin=p_room->>'pin';
    if not found then raise exception '초기화할 방이 변경되었습니다.' using errcode='55000'; end if;
  end if;
  insert into public.rooms (id, owner_user_id, pin, host_id, mode, total_rounds,
    base_rate, property_index, exchange_rate, unemployment_rate, economic_seed)
  values (requested_id, actor, p_room->>'pin', coalesce(p_room->>'host_id','교사'), room_mode,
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


revoke all on function public.create_teacher_room(jsonb,jsonb,jsonb,uuid) from public, anon;
grant execute on function public.create_teacher_room(jsonb,jsonb,jsonb,uuid) to authenticated;

create function public.set_classroom_market_option(p_room_id uuid, p_key text, p_value jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_key is null or p_value is null or not (
    (p_key='corporateRiskEnabled' and jsonb_typeof(p_value)='boolean') or
    (p_key='volatilityMode' and p_value in ('"standard"'::jsonb,'"volatility"'::jsonb))
  ) then raise exception '시장 설정을 확인해주세요.' using errcode='22023'; end if;
  update public.rooms set economic_seed=economic_seed || jsonb_build_object(p_key,p_value)
  where id=p_room_id and owner_user_id=auth.uid() and not game_started and phase='setup' and expires_at>now();
  if not found then raise exception '게임 시작 전 교사만 시장 설정을 변경할 수 있습니다.' using errcode='55000'; end if;
end;
$$;
revoke all on function public.set_classroom_market_option(uuid,text,jsonb) from public, anon;
grant execute on function public.set_classroom_market_option(uuid,text,jsonb) to authenticated;
